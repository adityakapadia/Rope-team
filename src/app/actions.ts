"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { endSession, requireAdmin, requireMember, startSession } from "@/lib/auth";
import { checkExam, daysBetween, examWindow } from "@/lib/exam";
import { checkEntry, checkReason, checkTargets, isFull, noteDay, type Errors } from "@/lib/rules";
import { LANG_COOKIE, asLang, type Dict, type Lang } from "@/lib/i18n";
import { getT } from "@/lib/lang";
import { SEASON_START, editableDays, inSeason, seasonFor } from "@/lib/season";
import { sameSecret } from "@/lib/secrets";
import * as store from "@/lib/store";
import { asZone, isDay, minutesBetween, nowIn } from "@/lib/time";

export type FormState = { error?: string; done?: string } | null;
export type EntryState = { errors: Errors } | { saved: { full: boolean; met: number; total: number; exam: boolean; at: number } } | null;
export type LinkState = { error?: string; done?: string; link?: string; name?: string } | null;

const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v.trim() : ""; };
const secret = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const memberId = (f: FormData) => { const n = Number(text(f, "id")); return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : 0; };

function passwordProblem(f: FormData, t: Dict["errors"]): string | null {
  const p = secret(f, "password");
  if (p.length < 8) return t.pwShort;
  if (p.length > 200) return t.pwLong;
  if (p !== secret(f, "password2")) return t.pwDiffer;
  return null;
}

const nameProblem = (name: string, t: Dict["errors"]) => (!name || name.length > 60 ? t.name : null);

function identityProblem(name: string, username: string, t: Dict["errors"]): string | null {
  const problem = nameProblem(name, t);
  if (problem) return problem;
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return t.username;
  return null;
}

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const t = (await getT()).errors;
  const password = secret(f, "password");
  if (password.length > 200) return { error: t.login };
  const id = await store.tryLogin(text(f, "username").toLowerCase(), password);
  if (id === "locked") return { error: t.locked };
  if (!id) return { error: t.login };
  await startSession(id);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function setup(_: FormState, f: FormData): Promise<FormState> {
  const t = (await getT()).errors;
  const token = process.env.SETUP_TOKEN ?? "";
  if (token.length < 24 || !sameSecret(text(f, "token"), token)) return { error: t.setupToken };
  const name = text(f, "name"), username = text(f, "username").toLowerCase();
  const problem = identityProblem(name, username, t) ?? passwordProblem(f, t);
  if (problem) return { error: problem };
  await startSession(await store.setupAdmin(name, username, secret(f, "password")));
  redirect("/admin");
}

export async function acceptInvite(_: FormState, f: FormData): Promise<FormState> {
  const t = (await getT()).errors;
  const token = text(f, "token");
  const invited = await store.readInvite(token);
  const expired = { error: t.inviteExpired };
  if (!invited) return expired;
  const problem = passwordProblem(f, t);
  if (problem) return { error: problem };
  // A password reset leaves the targets alone.
  const targets = invited.joined
    ? { sleep: invited.target_sleep, wake: invited.target_wake }
    : checkTargets(f.get("sleep"), f.get("wake"), t);
  if ("error" in targets) return targets;
  const id = await store.acceptInvite(token, secret(f, "password"), targets);
  if (!id) return expired;
  await startSession(id);
  redirect("/");
}

export async function saveEntry(_: EntryState, f: FormData): Promise<EntryState> {
  const me = await requireMember();
  const t = (await getT()).errors;
  const now = nowIn(me.tz);
  const day = text(f, "day");
  // A form left open past midnight still says "today" for what is now yesterday.
  if (text(f, "today") !== now.today) return { errors: { day: t.dayChanged } };
  if (!editableDays(now.today).includes(day)) return { errors: { day: t.dayClosed } };
  const checked = checkEntry({
    sleep: f.get("sleep"), wake: f.get("wake"), sandhyaDone: me.sandhya_required ? f.get("sandhyaDone") : "no", // never stored for someone without Sandhya, even from an old page
    sandhya: f.get("sandhya"), reason: f.get("reason"), reasonText: f.get("reasonText"),
  }, day, now, t);
  if ("errors" in checked) return checked;
  const saved = await store.saveEntry(me.id, day, checked.values, minutesBetween(day, checked.values.sleep_min, checked.values.wake_min, me.tz));
  revalidatePath("/", "layout");
  return { saved: { full: isFull(saved), met: saved.goals_met, total: saved.goals_total, exam: await store.isExam(me.id, day), at: Date.now() } };
}

/** An admin fills or corrects a member's day: any day of the year up to the member's own today. */
export async function saveMemberEntry(_: EntryState, f: FormData): Promise<EntryState> {
  const admin = await requireAdmin();
  const t = await getT();
  const who = await store.teammate(memberId(f));
  const day = text(f, "day");
  const now = who && nowIn(who.tz);
  if (!who || !now || !isDay(day) || !inSeason(day) || day > now.today) return { errors: { day: t.errors.dayClosed } };
  const goals = await store.goalsOn(who.id, day, now.today);
  const checked = checkEntry({
    sleep: f.get("sleep"), wake: f.get("wake"), sandhyaDone: goals.sandhya ? f.get("sandhyaDone") : "no",
    sandhya: f.get("sandhya"), reason: f.get("reason"), reasonText: f.get("reasonText"),
  }, day, now, { ...t.errors, future: t.fill.future });
  if ("errors" in checked) return checked;
  await store.saveEntryAsAdmin(admin.id, who.id, day, checked.values, goals, minutesBetween(day, checked.values.sleep_min, checked.values.wake_min, who.tz));
  revalidatePath("/", "layout");
  return { saved: { full: false, met: 0, total: 0, exam: await store.isExam(who.id, day), at: Date.now() } };
}

export async function saveExam(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireMember();
  const t = await getT();
  const picked = checkExam(f.get("from"), f.get("to"), nowIn(me.tz).today, t.errors);
  if ("error" in picked) return picked;
  await store.addExam(me.id, picked.from, picked.to);
  revalidatePath("/", "layout");
  return { done: t.exam.saved(daysBetween(picked.from, picked.to)) };
}

/** Takes back a stretch of exam days, as far back as is still open. */
export async function removeExam(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireMember();
  const t = await getT();
  const open = examWindow(nowIn(me.tz).today), from = text(f, "from"), to = text(f, "to");
  if (!open || !isDay(from) || !isDay(to) || to < open.min) return { error: t.errors.examPast };
  await store.removeExam(me.id, from < open.min ? open.min : from, to);
  revalidatePath("/", "layout");
  return null;
}

/** Word to the team that tonight will be late. No reason takes it back. */
export async function saveLateNote(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireMember();
  const t = await getT();
  const now = nowIn(me.tz), day = noteDay(now, me.target_sleep);
  if (!day || !inSeason(day) || day !== text(f, "day")) return { error: t.errors.noteClosed };
  if (!text(f, "reason")) await store.removeNote(me.id, day);
  else {
    const note = checkReason(text(f, "reason"), text(f, "reasonText"), t.errors);
    if ("error" in note) return note;
    await store.saveNote(me.id, day, note);
  }
  revalidatePath("/", "layout");
  return { done: t.note.sent };
}

/** The one-tap button on the board: Sandhya is done right now. */
export async function sandhyaNow(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireMember();
  const { today, minutes } = nowIn(me.tz);
  // On a board from an earlier day this saves nothing and only brings up the new day.
  if (me.sandhya_required && text(f, "day") === today && editableDays(today).includes(today)) await store.addSandhya(me.id, today, minutes);
  revalidatePath("/", "layout");
  return null;
}

export async function cheer(to: number, day: string, on: boolean) {
  const me = await requireMember();
  // Someone further east may already have filled in a day that has not begun here.
  const { latest } = await store.groupToday();
  if (!Number.isInteger(to) || to === me.id || !isDay(day) || day < seasonFor(nowIn(me.tz).today).from || day > latest) return;
  await store.setCheer(me.id, to, day, on === true);
  revalidatePath("/");
}

export async function saveTargets(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireMember();
  const t = await getT();
  const targets = checkTargets(f.get("sleep"), f.get("wake"), t.errors);
  if ("error" in targets) return targets;
  await store.setTargets(me.id, targets);
  revalidatePath("/", "layout");
  return { done: t.targets.saved };
}

export async function saveZone(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireMember();
  const t = await getT();
  const zone = asZone(f.get("tz"));
  if (!zone) return { error: t.errors.zone };
  await store.setZone(me.id, zone);
  revalidatePath("/", "layout");
  return { done: t.profile.zoneSaved };
}

async function inviteLink(id: number): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/invite/${await store.createInvite(id)}`;
}

export async function addMember(_: LinkState, f: FormData): Promise<LinkState> {
  await requireAdmin();
  const t = (await getT()).errors;
  const name = text(f, "name"), username = text(f, "username").toLowerCase();
  const problem = identityProblem(name, username, t);
  if (problem) return { error: problem };
  const zone = asZone(f.get("tz"));
  if (!zone) return { error: t.zone };
  const id = await store.addMember(name, username, f.get("sandhya") !== "optional", zone);
  if (!id) return { error: t.usernameTaken };
  revalidatePath("/admin");
  return { link: await inviteLink(id), name };
}

/** Changes the name the team sees, for one typed wrong. */
export async function renameMember(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const t = await getT();
  const name = text(f, "name"), problem = nameProblem(name, t.errors);
  if (problem) return { error: problem };
  await store.rename(memberId(f), name);
  revalidatePath("/", "layout");
  return { done: t.admin.renamed(name) };
}

/** All per-member admin buttons; the pressed button's value says which one. */
export async function memberAction(_: LinkState, f: FormData): Promise<LinkState> {
  await requireAdmin();
  const t = (await getT()).errors;
  const id = memberId(f);
  const last = { error: t.lastAdmin };
  switch (text(f, "do")) {
    case "link": return { link: await inviteLink(id), name: text(f, "name") };
    case "sandhya-on": await store.setSandhya(id, true); break;
    case "sandhya-off": await store.setSandhya(id, false); break;
    case "zone": { const zone = asZone(f.get("tz")); if (!zone) return { error: t.zone }; await store.setZone(id, zone); break; }
    case "admin-on": await store.setRole(id, true); break;
    case "admin-off": if (!(await store.setRole(id, false))) return last; break;
    case "activate": await store.setActive(id, true); break;
    case "deactivate": if (!(await store.setActive(id, false))) return last; break;
    default: return { error: t.unknown };
  }
  revalidatePath("/", "layout");
  return null;
}

export async function deleteTrial(_: FormState, f: FormData): Promise<FormState> {
  await requireAdmin();
  const t = await getT();
  if (f.get("sure") !== "on") return { error: t.errors.confirmFirst };
  await store.deleteBefore(SEASON_START);
  revalidatePath("/admin");
  return { done: t.admin.trialDeleted };
}

export async function setLang(lang: Lang) {
  (await cookies()).set(LANG_COOKIE, asLang(lang), { sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 390 * 86_400 });
  revalidatePath("/", "layout");
}
