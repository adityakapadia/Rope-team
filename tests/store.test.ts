// Runs against a real, disposable Postgres: DATABASE_URL must point at a database whose name contains "test".
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { query } from "@/lib/db";
import { seasonFor } from "@/lib/season";
import { checkEntry } from "@/lib/rules";
import { dict } from "@/lib/i18n";
import * as store from "@/lib/store";
import { addDays, toClock } from "@/lib/time";

const isTest = new URL(process.env.DATABASE_URL ?? "postgres://x/none").pathname.includes("test");
const night = { sleep_min: -90, wake_min: 370, sandhya_min: 400 as number | null, late_category: null, late_text: null };
const season = seasonFor("2027-01-10");

async function join(name: string, required = true) {
  const id = (await store.addMember(name, `user-${name}`, required))!;
  await store.acceptInvite(await store.createInvite(id), "password1", { sleep: -90, wake: 390 });
  await query("UPDATE members SET joined_on = '2027-01-01' WHERE id = $1", [id]);
  return id;
}

describe.skipIf(!isTest)("store", () => {
  const clock = (utc: string) => { process.env.APP_NOW = utc; };
  afterEach(() => { delete process.env.APP_NOW; });
  beforeEach(async () => { await query("TRUNCATE members, member_away, sessions, invites, entries, cheers, late_notes, exam_days, entry_edits RESTART IDENTITY"); clock("2027-01-05T03:00:00Z"); });

  it("uses an invite once, and a newer one cancels it", async () => {
    const id = (await store.addMember("ram", "ram", true))!;
    const old = await store.createInvite(id), fresh = await store.createInvite(id);
    expect(await store.readInvite(old)).toBeNull();
    expect(await store.acceptInvite(fresh, "password1", { sleep: -60, wake: 400 })).toBe(id);
    expect(await store.acceptInvite(fresh, "password2", { sleep: -60, wake: 400 })).toBeNull();
    expect(await store.tryLogin("ram", "password1")).toBe(id);
    expect(await store.addMember("other", "ram", true)).toBeNull();
  });

  it("renames one member and leaves the sign-in name and entries alone", async () => {
    const id = (await store.addMember("rma", "ram", true))!, other = (await store.addMember("sita", "sita", true))!;
    await store.acceptInvite(await store.createInvite(id), "password1", { sleep: -60, wake: 400 });
    await store.rename(id, "राम O'Neil");
    const names = (await store.allMembers()).map((m) => [m.id, m.name, m.username]);
    expect(names.sort()).toEqual([[id, "राम O'Neil", "ram"], [other, "sita", "sita"]]);
    expect(await store.tryLogin("ram", "password1")).toBe(id);
  });

  it("knows whose used or expired link it is, only once they have a password", async () => {
    const id = (await store.addMember("ram", "ram", true))!;
    const first = await store.createInvite(id);
    expect(await store.spentInvite(first)).toBeNull(); // not joined yet
    await store.acceptInvite(first, "password1", { sleep: -60, wake: 400 });
    expect(await store.spentInvite(first)).toEqual({ id, name: "ram", username: "ram" });
    const reset = await store.createInvite(id);
    await query("UPDATE invites SET expires_at = now() - interval '1 day' WHERE used_at IS NULL");
    expect(await store.readInvite(reset)).toBeNull();
    expect((await store.spentInvite(reset))?.id).toBe(id);
    expect(await store.spentInvite("unknown")).toBeNull();
    await store.setActive(id, false);
    expect(await store.spentInvite(first)).toBeNull();
  });

  it("applies a Sandhya change from today, not to earlier days", async () => {
    const id = await join("ram");
    for (const day of ["2027-01-04", "2027-01-05"]) await store.saveEntry(id, day, { ...night, sandhya_min: null });
    await store.setSandhya(id, false);
    expect((await store.entriesOf(id, "2027-01-04", "2027-01-05")).map((e) => [e.day, e.sandhya_required, e.goals_total]).sort())
      .toEqual([["2027-01-04", true, 3], ["2027-01-05", false, 2]]);
  });

  it("locks after ten wrong passwords", async () => {
    await join("ram");
    for (let i = 0; i < 10; i++) expect(await store.tryLogin("user-ram", "nope")).toBeNull();
    expect(await store.tryLogin("user-ram", "password1")).toBe("locked");
    await query("UPDATE members SET locked_until = now() - interval '1 second'");
    expect(await store.tryLogin("user-ram", "password1")).toBeTypeOf("number");
    const flood = await Promise.all(Array.from({ length: 14 }, () => store.tryLogin("user-ram", "nope")));
    expect(flood.filter((r) => r === "locked")).toHaveLength(4);
    expect(await store.tryLogin("nobody", "password1")).toBeNull();
  });

  it("scores by required Sandhya and keeps the first target of the day", async () => {
    const a = await join("a"), b = await join("b", false);
    expect(await store.saveEntry(a, "2027-01-05", { ...night, sandhya_min: null })).toMatchObject({ goals_met: 2, goals_total: 3 });
    expect(await store.saveEntry(b, "2027-01-05", { ...night, sandhya_min: null })).toMatchObject({ goals_met: 2, goals_total: 2 });
    await store.setTargets(a, { sleep: 60, wake: 600 });
    expect(await store.saveEntry(a, "2027-01-05", night)).toMatchObject({ target_sleep: -90, goals_met: 3 });
    expect(await store.addSandhya(b, "2027-01-05", 300)).toBe(false);
    expect(await store.addSandhya(b, "2027-01-05", 380)).toBe(true);
    expect(await store.addSandhya(b, "2027-01-05", 390)).toBe(false);
  });

  it("judges an admin's entry by the goals of that day", async () => {
    const id = await join("a"), today = "2027-01-10";
    clock("2027-01-10T03:00:00Z");
    expect(await store.goalsOn(id, "2027-01-03", today)).toEqual({ sleep: -90, wake: 390, sandhya: true }); // nothing to go by
    await store.saveEntry(id, "2027-01-04", night);
    await store.setTargets(id, { sleep: 0, wake: 420 });
    await store.setSandhya(id, false);
    await store.saveEntry(id, "2027-01-08", night);
    const old = { sleep: -90, wake: 390, sandhya: true }, now = { sleep: 0, wake: 420, sandhya: false };
    expect(await store.goalsOn(id, "2027-01-06", today)).toEqual(old);  // an older day: the closest entry before it
    expect(await store.goalsOn(id, "2027-01-03", today)).toEqual(old);  // or else after it
    expect(await store.goalsOn(id, "2027-01-04", today)).toEqual(old);  // its own
    expect(await store.goalsOn(id, "2027-01-09", today)).toEqual(now);  // yesterday, as the member would fill it
    expect(await store.goalsOn(id, "2027-01-10", today)).toEqual(now);
  });

  it("marks what an admin filled or changed, keeps what was there, and counts it", async () => {
    const boss = await join("boss"), id = await join("a");
    clock("2027-01-10T03:00:00Z");
    await query("UPDATE members SET joined_on = '2027-01-09' WHERE id = $1", [id]);
    const goals = { sleep: -90, wake: 390, sandhya: true };
    const row = async () => (await store.entriesOf(id, "2027-01-05", "2027-01-05"))[0]!;
    const edits = () => query<{ before: { sleep_min: number } | null }>("SELECT before FROM entry_edits ORDER BY at");
    await store.saveEntryAsAdmin(boss, id, "2027-01-05", night, goals, 480);
    expect(await row()).toMatchObject({ by_admin: true, goals_met: 3, target_sleep: -90 });
    expect((await edits()).map((e) => e.before)).toEqual([null]);
    expect((await query("SELECT joined_on::text FROM members WHERE id = $1", [id]))).toEqual([{ joined_on: "2027-01-05" }]);
    expect((await store.board("2027-01-05", season, boss)).find((r) => r.id === id)).toMatchObject({ climbed: 1, entry: { by_admin: true } });
    // The member's own save takes the mark away; an admin saving the same thing again changes nothing.
    await store.saveEntry(id, "2027-01-05", night);
    expect((await row()).by_admin).toBe(false);
    await store.saveEntryAsAdmin(boss, id, "2027-01-05", night, goals, 480);
    expect((await row()).by_admin).toBe(false);
    expect(await edits()).toHaveLength(1);
    // A change is marked, the goals of the day stay, and the old values can be read back.
    await store.saveEntryAsAdmin(boss, id, "2027-01-05", { ...night, sleep_min: -30 }, { sleep: 60, wake: 600, sandhya: false }, 420);
    expect(await row()).toMatchObject({ by_admin: true, target_sleep: -90, sandhya_required: true, goals_met: 2 });
    expect((await edits())[1]!.before).toMatchObject({ sleep_min: night.sleep_min });
  });

  it("lists everyone's exam days and the stretch each is in or coming to", async () => {
    const a = await join("a"), b = await join("b"), c = await join("c");
    await store.addExam(a, "2027-01-20", "2027-01-22");
    await store.addExam(b, "2027-01-03", "2027-01-06");
    await store.addExam(b, "2027-02-01", "2027-02-01");
    expect((await store.teamExams(season.from, season.to)).map((m) => [m.id, m.days.length])).toEqual([[b, 5], [a, 3]]);
    const next = async (day: string) => Object.fromEntries((await store.board(day, season, a)).map((r) => [r.id, r.exams && [r.exams.from, r.exams.to]]));
    expect(await next("2027-01-05")).toEqual({ [a]: ["2027-01-20", "2027-01-22"], [b]: ["2027-01-03", "2027-01-06"], [c]: null });
    expect((await next("2027-01-07"))[b]).toEqual(["2027-02-01", "2027-02-01"]);
  });

  it("shows nothing from before 2 January, and can remove it for good", async () => {
    const a = await join("a"), b = await join("b");
    await store.saveEntry(a, "2027-01-01", night);
    await store.saveEntry(a, "2027-01-02", night);
    await store.setCheer(b, a, "2027-01-02", true);
    await store.setCheer(b, a, "2027-01-02", true);
    const rows = await store.board("2027-01-02", season, b);
    expect(rows).toMatchObject([{ climbed: 1, cheers: 1, cheered: true }, { climbed: 0, entry: null }]);
    expect((await store.entriesOf(a, season.from, season.to)).map((e) => e.day)).toEqual(["2027-01-02"]);
    expect((await store.reportRows(season.from, "2027-01-04", a)).map((r) => [r.date, !!r.entry])).toEqual([["2027-01-02", true], ["2027-01-03", false], ["2027-01-04", false]]);
    expect(await store.countBefore(season.from)).toBe(1);
    await store.deleteBefore(season.from);
    expect(await store.countBefore(season.from)).toBe(0);
    expect((await store.entriesOf(a, "2026-01-01", "2028-12-31")).map((e) => e.day)).toEqual(["2027-01-02"]);
  });

  it("counts 1 January 2028 in December's camp", async () => {
    const a = await join("a");
    clock("2028-01-03T03:00:00Z");
    await store.saveEntry(a, "2027-12-31", night);
    await store.saveEntry(a, "2028-01-01", night);
    expect(await store.monthShares("2027-12-01", "2028-01-01")).toEqual([{ month: "2027-12", member_id: a, met: 6, possible: 96 }]);
  });

  it("counts missing days, and stops counting after someone leaves", async () => {
    const a = await join("a"), b = await join("b");
    for (const d of ["2027-01-01", "2027-01-02"]) await store.saveEntry(a, d, night);
    await query("INSERT INTO member_away VALUES ($1, '2027-01-02', '2027-01-04')", [b]);
    const shares = await store.monthShares("2027-01-01", "2027-01-04");
    expect(shares.find((s) => s.member_id === a)).toMatchObject({ met: 6, possible: 12 });
    expect(shares.find((s) => s.member_id === b)).toMatchObject({ met: 0, possible: 6 });
    expect((await store.groupDays("2027-01-01", "2027-01-02"))).toEqual([
      { day: "2027-01-01", members: 2, filled: 1, full: 1 }, { day: "2027-01-02", members: 1, filled: 1, full: 1 }]);
  });

  it("waits for a member whose day is not over", async () => {
    const india = await join("a"), usa = await join("b");
    await store.setZone(usa, "America/New_York");
    clock("2027-01-04T01:30:00Z"); // 7:00 on the 4th in India, 20:30 on the 3rd in New York
    expect(await store.groupToday()).toEqual({ earliest: "2027-01-03", latest: "2027-01-04" });
    await store.saveEntry(india, "2027-01-04", night);
    const share = async (id: number) => (await store.monthShares("2027-01-01", "2027-01-04")).find((s) => s.member_id === id);
    expect(await share(india)).toMatchObject({ met: 3, possible: 12 });
    expect(await share(usa)).toMatchObject({ met: 0, possible: 6 });
    expect((await store.reportRows("2027-01-01", "2027-01-04", usa)).map((r) => r.date)).toEqual(["2027-01-01", "2027-01-02"]);
    expect((await store.groupDays("2027-01-03", "2027-01-04")).map((d) => d.members)).toEqual([2, 1]);
  });
  it("leaves this morning's Sandhya open until the day is over", async () => {
    const id = await join("a");
    clock("2027-01-01T03:00:00Z");
    await store.saveEntry(id, "2027-01-01", { ...night, sandhya_min: null });
    expect((await store.reportRows("2027-01-01", "2027-01-01", id))[0]).toMatchObject({ possible: 2, pending: true });
    clock("2027-01-02T03:00:00Z");
    expect((await store.reportRows("2027-01-01", "2027-01-01", id))[0]).toMatchObject({ possible: 3, pending: false });
    expect(await store.monthShares("2027-01-01", "2027-01-01")).toMatchObject([{ met: 2, possible: 3 }]);
  });
  it("shows word of a late night until the entry is in", async () => {
    const a = await join("a"), usa = await join("b"), note = { category: "work" as const, words: "Release" };
    await store.setZone(usa, "America/New_York");
    const seen = async (day: string, id: number) => (await store.board(day, season, a)).find((r) => r.id === id)!.note;
    clock("2027-01-04T16:00:00Z"); // 21:30 on the 4th in India
    await store.saveNote(a, "2027-01-05", note);
    expect(await seen("2027-01-04", a)).toEqual(note);
    expect(await seen("2027-01-03", a)).toBeNull();
    clock("2027-01-05T01:30:00Z"); // 7:00 on the 5th in India, 20:30 on the 4th in New York
    expect(await seen("2027-01-04", a)).toBeNull();
    expect(await seen("2027-01-05", a)).toEqual(note);
    await store.saveNote(usa, "2027-01-05", { category: "private", words: null });
    expect(await seen("2027-01-04", usa)).toEqual({ category: "private", words: null });
    expect(await seen("2027-01-05", usa)).toEqual({ category: "private", words: null });
    await store.saveEntry(a, "2027-01-05", night);
    expect(await seen("2027-01-05", a)).toBeNull();
    await store.removeNote(usa, "2027-01-05");
    expect(await store.noteOf(usa, "2027-01-05")).toBeNull();
  });
  it("starts a new member on their own date", async () => {
    clock("2027-01-04T01:30:00Z");
    const id = (await store.addMember("c", "ccc", true, "America/Los_Angeles"))!;
    await store.acceptInvite(await store.createInvite(id), "password1", { sleep: -30, wake: 390 });
    expect((await query<{ d: string }>("SELECT joined_on::text AS d FROM members WHERE id = $1", [id]))[0]!.d).toBe("2027-01-03");
  });

  it("always keeps one working admin", async () => {
    const boss = await store.setupAdmin("Boss", "boss", "password1");
    expect(await store.setActive(boss, false)).toBe(false);
    expect(await store.setRole(boss, false)).toBe(false);
    const a = await join("a");
    await store.setRole(a, true);
    expect(await store.setActive(boss, false)).toBe(true);
    expect(await store.setRole(a, false)).toBe(false);
    await store.setActive(boss, true);
    const both = await Promise.all([store.setRole(a, false), store.setRole(boss, false)]);
    expect(both.filter(Boolean)).toHaveLength(1);
  });

  it("brings everything back from a backup, and never writes over data", async () => {
    const a = await join("a"), b = await join("b", false);
    await store.saveEntry(a, "2027-01-04", { ...night, sleep_min: 20, late_category: "other", late_text: "it's \"शादी\" \n 🎉" });
    await store.saveEntry(b, "2027-01-05", { ...night, sandhya_min: null });
    await store.setCheer(b, a, "2027-01-04", true);
    await store.saveNote(a, "2027-01-06", { category: "work", words: "रिलीज़" });
    await query("INSERT INTO member_away VALUES ($1, '2027-01-02', NULL)", [b]);
    await store.addExam(a, "2027-01-10", "2027-01-12");
    const all = async () => Object.fromEntries(await Promise.all(["members", "member_away", "entries", "late_notes", "cheers", "exam_days", "entry_edits"].map(async (t) => [t, (await query<{ r: unknown }>(`SELECT to_jsonb(x) AS r FROM ${t} x ORDER BY to_jsonb(x)::text`)).map((x) => x.r)])));
    const before = await all(), file = `${tmpdir()}/backup-rope-${process.pid}.json`;
    const run = (what: string) => execFileSync("node", ["scripts/backup.mjs", what, file], { env: { ...process.env, DATABASE_URL_UNPOOLED: "" }, stdio: "pipe" }).toString();
    try {
      expect(run("backup")).toContain("entries 2");
      expect(() => run("restore")).toThrow(/खाली नहीं/);
      expect(await all()).toEqual(before);
      await query("TRUNCATE members, member_away, sessions, invites, entries, cheers, late_notes, exam_days, entry_edits RESTART IDENTITY");
      run("restore");
      expect(await all()).toEqual(before);
      expect(await store.tryLogin("user-a", "password1")).toBe(a);
      expect(await store.addMember("c", "ccc", true)).toBeGreaterThan(b);
    } finally { rmSync(file, { force: true }); }
  });

  it("can store every answer the questions accept", async () => {
    const id = await join("a"), rows: [string, number, number, number | null, string | null][] = [];
    const steps = [0, 1, 29, 30, 31, 59]; // around each full and half hour
    const clocks = Array.from({ length: 24 }, (_, h) => steps.map((m) => h * 60 + m)).flat();
    for (const sleep of clocks) for (const wake of clocks) for (const sandhya of [null, wake, 1439]) {
      const r = checkEntry({ sleep: toClock(sleep), wake: toClock(wake), sandhyaDone: sandhya === null ? "no" : "yes", sandhya: sandhya === null ? "" : toClock(sandhya), reason: "work", reasonText: "" }, "2027-01-04", { today: "2027-01-05", minutes: 0 }, dict("en").errors);
      if ("values" in r) rows.push([addDays("2027-01-01", rows.length), r.values.sleep_min, r.values.wake_min, r.values.sandhya_min, r.values.late_category]);
    }
    expect(rows.length).toBeGreaterThan(20_000);
    await query(`INSERT INTO entries(member_id, day, sleep_min, wake_min, sandhya_min, late_category, target_sleep, target_wake, sandhya_required, slept_min)
      SELECT $1, d, s, w, p, c, -30, 390, true, w - s FROM unnest($2::date[], $3::int[], $4::int[], $5::int[], $6::text[]) AS x(d, s, w, p, c)`, [id, ...[0, 1, 2, 3, 4].map((i) => rows.map((r) => r[i]))]);
    expect((await query<{ n: number }>("SELECT count(*)::int AS n FROM entries"))[0]!.n).toBe(rows.length);
  });

  it("adds and takes back exam days, overlaps included", async () => {
    const a = await join("a"), b = await join("b");
    await store.addExam(a, "2027-01-06", "2027-01-10");
    await store.addExam(a, "2027-01-09", "2027-01-12");
    await store.addExam(b, "2027-01-06", "2027-01-06");
    expect(await store.examDays(a)).toEqual([6, 7, 8, 9, 10, 11, 12].map((d) => `2027-01-${String(d).padStart(2, "0")}`));
    await store.removeExam(a, "2027-01-08", "2027-01-10");
    expect(await store.examDays(a)).toEqual(["2027-01-06", "2027-01-07", "2027-01-11", "2027-01-12"]);
    expect([await store.isExam(a, "2027-01-07"), await store.isExam(a, "2027-01-08")]).toEqual([true, false]);
    expect(await store.examDays(b)).toEqual(["2027-01-06"]);
    await store.deleteBefore("2027-01-07");
    expect(await store.examDays(a)).toEqual(["2027-01-07", "2027-01-11", "2027-01-12"]);
    expect(await store.examDays(b)).toEqual([]);
  });

  it("leaves an exam day out of every count, whether it was filled or not", async () => {
    clock("2027-01-06T03:00:00Z"); // the 5th is over
    const a = await join("a"), b = await join("b");
    for (const d of ["2027-01-02", "2027-01-03", "2027-01-04"]) { await store.saveEntry(a, d, night); await store.saveEntry(b, d, night); }
    await store.addExam(a, "2027-01-03", "2027-01-05"); // two filled days and one empty one
    const shares = await store.monthShares("2027-01-02", "2027-01-05");
    expect(shares.find((s) => s.member_id === a)).toMatchObject({ met: 3, possible: 3 });
    expect(shares.find((s) => s.member_id === b)).toMatchObject({ met: 9, possible: 12 });
    expect((await store.reportRows("2027-01-02", "2027-01-05", a)).map((r) => r.date)).toEqual(["2027-01-02"]);
    expect((await store.groupDays("2027-01-02", "2027-01-05")).map((d) => [d.members, d.filled, d.full])).toEqual([[2, 2, 2], [1, 1, 1], [1, 1, 1], [1, 0, 0]]);
    const row = (await store.board("2027-01-04", season, b)).find((r) => r.id === a)!;
    expect(row).toMatchObject({ climbed: 1, exam: true, off: 3 });
    expect(row.entry).not.toBeNull(); // still there to read
    expect((await store.board("2027-01-04", season, b)).find((r) => r.id === b)).toMatchObject({ climbed: 3, exam: false, off: 0 });
    expect((await store.exportRows()).filter((e) => e.exam).map((e) => [e.username, e.day])).toEqual([["user-a", "2027-01-03"], ["user-a", "2027-01-04"]]);
    expect([await store.examsLeftOut(season.from, "2027-01-31", a), await store.examsLeftOut(season.from, "2027-01-31")]).toEqual([3, 3]);
    await store.removeExam(a, "2027-01-03", "2027-01-05"); // taking the days back brings everything back
    expect((await store.monthShares("2027-01-02", "2027-01-05")).find((s) => s.member_id === a)).toMatchObject({ met: 9, possible: 12 });
  });

  it("does not count exam days still ahead as left out, and hides a late-night word for one", async () => {
    const a = await join("a");
    clock("2027-01-04T16:00:00Z"); // the evening of the 4th
    await store.saveNote(a, "2027-01-05", { category: "work", words: null });
    expect((await store.board("2027-01-04", season, a))[0]!.note).not.toBeNull();
    await store.addExam(a, "2027-01-05", "2027-01-20");
    expect((await store.board("2027-01-04", season, a))[0]!.note).toBeNull();
    expect(await store.examsLeftOut("2027-01-01", "2027-01-31", a)).toBe(0);
    expect((await store.board("2027-01-04", season, a))[0]).toMatchObject({ off: 16, exam: false });
  });

  // Random histories: with exam days, every number must be what it would be if those days had never happened.
  it("agrees with a world where the exam days never existed, over random histories", async () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const int = (from: number, to: number) => from + Math.floor(rnd() * (to - from + 1));
    const dates = Array.from({ length: 70 }, (_, i) => addDays(season.from, i)), last = dates[dates.length - 1]!;
    for (let round = 0; round < 25; round++) {
      await query("TRUNCATE members, member_away, sessions, invites, entries, cheers, late_notes, exam_days, entry_edits RESTART IDENTITY");
      clock(`${addDays(last, int(-3, 2))}T${String(int(0, 23)).padStart(2, "0")}:30:00Z`);
      const ids: number[] = [];
      for (let m = 0; m < 4; m++) {
        const id = (await query<{ id: number }>("INSERT INTO members(name, username, password_hash, joined_on, sandhya_required, tz) VALUES ($1, $1, 'x', $2, $3, $4) RETURNING id",
          [`m${round}-${m}`, dates[int(0, 20)], rnd() < 0.7, rnd() < 0.3 ? "America/New_York" : "Asia/Kolkata"]))[0]!.id;
        ids.push(id);
        const share = rnd(); // some fill nearly always, some hardly ever
        for (const day of dates) if (rnd() < share) { const sleep = int(-120, 90); await store.saveEntry(id, day, { sleep_min: sleep, wake_min: int(300, 500), sandhya_min: rnd() < 0.6 ? int(520, 700) : null, late_category: sleep > 0 ? "work" : null, late_text: null }); }
        if (rnd() < 0.3) await query("INSERT INTO member_away VALUES ($1, $2, $3)", [id, dates[int(20, 30)], dates[int(31, 45)]]);
      }
      const rows = () => store.reportRows(dates[0]!, last), shares = () => store.monthShares(dates[0]!, last), group = () => store.groupDays(dates[0]!, last);
      const [before, sharesBefore] = [await rows(), await shares()];
      for (const id of ids) for (let k = int(0, 3); k > 0; k--) { const at = int(0, 69); await store.addExam(id, dates[at]!, addDays(dates[at]!, k === 3 ? 0 : int(0, 25))); }
      const off = new Set((await query<{ k: string }>("SELECT member_id || ' ' || day AS k FROM exam_days")).map((x) => x.k));
      const after = await rows();
      expect(after).toEqual(before.filter((r) => !off.has(`${r.member_id} ${r.date}`)));
      // The camp and the year grid are computed separately in SQL, so they are checked against the rows.
      const sum = new Map<string, { met: number; possible: number }>();
      for (const r of after) { const k = `${r.date.slice(0, 7)} ${r.member_id}`, s = sum.get(k) ?? { met: 0, possible: 0 }; sum.set(k, { met: s.met + (r.entry?.goals_met ?? 0), possible: s.possible + r.possible }); }
      const got = await shares();
      expect(new Map(got.map((s) => [`${s.month} ${s.member_id}`, { met: s.met, possible: s.possible }]))).toEqual(sum);
      expect(got.every((s) => s.possible > 0)).toBe(true);
      expect(got.length).toBeLessThanOrEqual(sharesBefore.length);
      const filled = new Map<string, number>(), full = new Map<string, number>();
      for (const r of after) if (r.entry) { filled.set(r.date, (filled.get(r.date) ?? 0) + 1); if (r.entry.goals_met === r.entry.goals_total) full.set(r.date, (full.get(r.date) ?? 0) + 1); }
      for (const d of await group()) expect([d.day, d.filled, d.full]).toEqual([d.day, filled.get(d.day) ?? 0, full.get(d.day) ?? 0]);
      for (const row of await store.board(dates[int(0, 69)]!, seasonFor(dates[0]!), ids[0]!)) {
        const mine = (await store.entriesOf(row.id, dates[0]!, last)).filter((e) => !off.has(`${row.id} ${e.day}`));
        expect(row.climbed).toBe(mine.filter((e) => e.goals_met === e.goals_total).length);
        expect(row.off).toBe([...off].filter((k) => k.startsWith(`${row.id} `)).length);
      }
    }
  }, 120_000);
});
