import "server-only";
import { spans, type Span } from "./exam";
import { query, transaction } from "./db";
import { ASK_FROM, type Entry, type EntryValues, type LateNote } from "./rules";
import { checkPassword, hashPassword, hashToken, newToken } from "./secrets";
import { LAST_CAMP_DAY, type Season } from "./season";
import { INDIA, addDays, currentTime, nowIn } from "./time";

const ENTRY = `e.day::text AS day, e.sleep_min, e.wake_min, e.sandhya_min, e.late_category, e.late_text,
  e.target_sleep, e.target_wake, e.sandhya_required, e.goals_met, e.goals_total, e.slept_min, e.admin_id IS NOT NULL AS by_admin`;
// The date right now where member m lives; the moment itself is the parameter.
const TODAY = (param: string) => `(${param}::timestamptz AT TIME ZONE m.tz)::date`;
const moment = () => currentTime().toISOString();

// Member `id` has set day `day` aside for exams.
const EXAM = (id: string, day: string) => `EXISTS (SELECT 1 FROM exam_days x_ WHERE x_.member_id = ${id} AND x_.day = ${day})`;

export type BoardRow = { id: number; name: string; climbed: number; tz: string; exam: boolean; off: number; exams: Span | null; cheers: number; cheered: boolean; entry: Entry | null; note: LateNote | null };

/** Everyone who has joined, with their entry for `day`, full days so far in the season, their exam days, and word of a late night: the one before `day`, or the one now coming. */
export async function board(day: string, season: Season, viewer: number): Promise<BoardRow[]> {
  const rows = await query<Entry & Omit<BoardRow, "entry" | "note" | "exams"> & { notes: (LateNote & { day: string })[] | null; marked: string[] | null }>(
    `SELECT m.id, m.name, m.tz, ${ENTRY},
       (SELECT json_agg(json_build_object('day', n.day::text, 'category', n.category, 'words', n.words)) FROM late_notes n WHERE n.member_id = m.id AND n.day BETWEEN $1 AND $1::date + 1 AND NOT ${EXAM("m.id", "n.day")}) AS notes,
       (SELECT count(*)::int FROM entries x WHERE x.member_id = m.id AND x.goals_met = x.goals_total AND x.day BETWEEN $2 AND $3 AND NOT ${EXAM("m.id", "x.day")}) AS climbed,
       ${EXAM("m.id", "$1")} AS exam,
       (SELECT count(*)::int FROM exam_days o WHERE o.member_id = m.id AND o.day BETWEEN $2 AND $3) AS off,
       (SELECT json_agg(o.day::text ORDER BY o.day) FROM exam_days o WHERE o.member_id = m.id AND o.day BETWEEN $2 AND $3) AS marked,
       (SELECT count(*)::int FROM cheers c WHERE c.to_id = m.id AND c.day = $1) AS cheers,
       EXISTS (SELECT 1 FROM cheers c WHERE c.to_id = m.id AND c.day = $1 AND c.from_id = $4) AS cheered
     FROM members m LEFT JOIN entries e ON e.member_id = m.id AND e.day = $1
     WHERE m.active AND m.password_hash IS NOT NULL AND (m.joined_on <= $1 OR e.day IS NOT NULL) ORDER BY m.id`, [day, season.from, season.to, viewer]);
  const next = addDays(day, 1);
  return rows.map(({ id, name, tz, climbed, exam, off, cheers, cheered, notes, marked, ...e }) => {
    const { today, minutes } = nowIn(tz);
    const coming = today < next || (today === next && minutes < ASK_FROM); // that night is not over where they live
    const note = notes?.find((n) => (n.day === next ? coming : !e.day)) ?? null;
    const exams = spans(marked ?? []).find((s) => s.to >= day) ?? null; // under way on `day`, or the next one
    return { id, name, tz, climbed, exam, off, exams, cheers, cheered, entry: e.day ? e : null, note: note && { category: note.category, words: note.words } };
  });
}

export async function entriesOf(memberId: number, from: string, to: string): Promise<Entry[]> {
  return query<Entry>(`SELECT ${ENTRY} FROM entries e WHERE e.member_id = $1 AND e.day BETWEEN $2 AND $3 ORDER BY e.day`, [memberId, from, to]);
}

export async function noteOf(memberId: number, day: string): Promise<LateNote | null> {
  return (await query<LateNote>("SELECT category, words FROM late_notes WHERE member_id = $1 AND day = $2", [memberId, day]))[0] ?? null;
}
export const saveNote = (memberId: number, day: string, n: LateNote) => query(
  `INSERT INTO late_notes(member_id, day, category, words) VALUES ($1, $2, $3, $4)
   ON CONFLICT (member_id, day) DO UPDATE SET category = excluded.category, words = excluded.words`, [memberId, day, n.category, n.words]);
export const removeNote = (memberId: number, day: string) => query("DELETE FROM late_notes WHERE member_id = $1 AND day = $2", [memberId, day]);

export const examDays = async (memberId: number) =>
  (await query<{ day: string }>("SELECT day::text AS day FROM exam_days WHERE member_id = $1 ORDER BY exam_days.day", [memberId])).map((x) => x.day);
export const isExam = async (memberId: number, day: string) =>
  (await query("SELECT 1 FROM exam_days WHERE member_id = $1 AND day = $2", [memberId, day])).length > 0;
/** Both ends included. Days already marked stay as they are. */
export const addExam = (memberId: number, from: string, to: string) => query(
  `INSERT INTO exam_days(member_id, day) SELECT $1, d::date FROM generate_series($2::date, $3::date, interval '1 day') d
   ON CONFLICT DO NOTHING`, [memberId, from, to]);
export const removeExam = (memberId: number, from: string, to: string) =>
  query("DELETE FROM exam_days WHERE member_id = $1 AND day BETWEEN $2 AND $3", [memberId, from, to]);

/** Exam days left out of a period's numbers, up to each member's own today: one member's, or everyone's added up. */
export async function examsLeftOut(from: string, to: string, memberId: number | null = null): Promise<number> {
  return (await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM exam_days a JOIN members m ON m.id = a.member_id AND m.joined_on <= a.day
     WHERE a.day BETWEEN $1 AND $2 AND a.day <= ${TODAY("$3")} AND ($4::int IS NULL OR m.id = $4)`, [from, to, moment(), memberId]))[0]!.n;
}

/** Targets stay as they were on the first save of that day; the admin's Sandhya setting follows the latest save. */
export async function saveEntry(memberId: number, day: string, v: EntryValues, slept = v.wake_min - v.sleep_min): Promise<Entry> {
  const [row] = await query<Entry>(
    `INSERT INTO entries AS e (member_id, day, sleep_min, wake_min, sandhya_min, late_category, late_text, slept_min, target_sleep, target_wake, sandhya_required)
     SELECT id, $2, $3, $4, $5, $6, $7, $8, target_sleep, target_wake, sandhya_required FROM members WHERE id = $1
     ON CONFLICT (member_id, day) DO UPDATE SET sleep_min = excluded.sleep_min, wake_min = excluded.wake_min,
       sandhya_min = excluded.sandhya_min, late_category = excluded.late_category, late_text = excluded.late_text, slept_min = excluded.slept_min,
       sandhya_required = excluded.sandhya_required, admin_id = NULL, updated_at = now()
     RETURNING ${ENTRY}`,
    [memberId, day, v.sleep_min, v.wake_min, v.sandhya_min, v.late_category, v.late_text, slept]);
  return row!;
}

export type Goals = { sleep: number; wake: number; sandhya: boolean };

/**
 * The goals a day is judged by. An entry keeps its own. A day without one takes today's settings if it is today
 * or yesterday, as when the member fills it; an older day takes those of the closest entry before it, else after it.
 */
export async function goalsOn(memberId: number, day: string, today: string): Promise<Goals> {
  const [g] = await query<Goals>(
    `SELECT coalesce(e.target_sleep, m.target_sleep) AS sleep, coalesce(e.target_wake, m.target_wake) AS wake,
       coalesce(e.sandhya_required, m.sandhya_required) AS sandhya
     FROM members m LEFT JOIN LATERAL (SELECT x.target_sleep, x.target_wake, x.sandhya_required FROM entries x
       WHERE x.member_id = m.id AND (x.day = $2 OR $2::date < $3::date - 1) ORDER BY (x.day > $2), abs(x.day - $2::date) LIMIT 1) e ON true
     WHERE m.id = $1`, [memberId, day, today]);
  return g!;
}

/** An admin's filling or correcting of a member's day. Saving what is already there changes and marks nothing. */
export async function saveEntryAsAdmin(adminId: number, memberId: number, day: string, v: EntryValues, goals: Goals, slept: number): Promise<void> {
  await transaction(async (q) => {
    await q(
      `WITH old AS (SELECT to_jsonb(e) AS before FROM entries e WHERE e.member_id = $1 AND e.day = $2),
       saved AS (
         INSERT INTO entries AS e (member_id, day, sleep_min, wake_min, sandhya_min, late_category, late_text, slept_min, target_sleep, target_wake, sandhya_required, admin_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (member_id, day) DO UPDATE SET sleep_min = excluded.sleep_min, wake_min = excluded.wake_min, sandhya_min = excluded.sandhya_min,
           late_category = excluded.late_category, late_text = excluded.late_text, slept_min = excluded.slept_min, admin_id = excluded.admin_id, updated_at = now()
         WHERE (e.sleep_min, e.wake_min, e.sandhya_min, e.late_category, e.late_text)
           IS DISTINCT FROM (excluded.sleep_min, excluded.wake_min, excluded.sandhya_min, excluded.late_category, excluded.late_text)
         RETURNING 1)
       INSERT INTO entry_edits(member_id, day, admin_id, before) SELECT $1, $2, $12, (SELECT before FROM old) FROM saved`,
      [memberId, day, v.sleep_min, v.wake_min, v.sandhya_min, v.late_category, v.late_text, slept, goals.sleep, goals.wake, goals.sandhya, adminId]);
    // Filling a day from before they had joined puts them in the team from that day.
    await q("UPDATE members SET joined_on = $2 WHERE id = $1 AND joined_on > $2", [memberId, day]);
  });
}

export type Teammate = { id: number; name: string; tz: string; joined_on: string };

/** Someone who is in the team now: joined and not deactivated. */
export async function teammate(id: number): Promise<Teammate | null> {
  const [m] = await query<Teammate>("SELECT id, name, tz, joined_on::text FROM members WHERE id = $1 AND active AND password_hash IS NOT NULL", [id]);
  return m ?? null;
}

/** Everyone's exam days inside the year, whoever has the earliest first. */
export const teamExams = (from: string, to: string) => query<{ id: number; name: string; days: string[] }>(
  `SELECT m.id, m.name, json_agg(x.day::text ORDER BY x.day) AS days FROM exam_days x JOIN members m ON m.id = x.member_id
   WHERE m.active AND m.password_hash IS NOT NULL AND x.day BETWEEN $1 AND $2 GROUP BY m.id ORDER BY min(x.day), m.id`, [from, to]);

/** Returns the member id, "locked", or null. Ten wrong passwords lock the account for 15 minutes. */
export async function tryLogin(username: string, password: string): Promise<number | "locked" | null> {
  // Count the attempt before checking it, so parallel guesses cannot slip past the limit.
  const [m] = await query<{ id: number; password_hash: string | null; active: boolean }>(
    `UPDATE members SET
       failed_logins = CASE WHEN locked_until IS NULL THEN failed_logins + 1 ELSE 1 END,
       locked_until = CASE WHEN locked_until IS NULL AND failed_logins >= 9 THEN now() + interval '15 minutes' END
     WHERE username = $1 AND (locked_until IS NULL OR locked_until <= now())
     RETURNING id, password_hash, active`, [username]);
  if (!m && (await query("SELECT 1 FROM members WHERE username = $1", [username])).length) return "locked";
  const ok = await checkPassword(password, m?.active ? m.password_hash : null);
  if (!m || !ok) return null;
  await query("UPDATE members SET failed_logins = 0, locked_until = NULL WHERE id = $1", [m.id]);
  return m.id;
}

/** A new link cancels every earlier unused link of that member. */
export async function createInvite(memberId: number): Promise<string> {
  const token = newToken();
  await transaction(async (q) => {
    await q("DELETE FROM invites WHERE member_id = $1 AND used_at IS NULL", [memberId]);
    await q("INSERT INTO invites(token_hash, member_id, expires_at) VALUES ($1, $2, now() + interval '7 days')", [hashToken(token), memberId]);
  });
  return token;
}

export type Invited = { id: number; name: string; username: string; target_sleep: number; target_wake: number; joined: boolean };

export async function readInvite(token: string): Promise<Invited | null> {
  const [m] = await query<Invited>(
    `SELECT m.id, m.name, m.username, m.target_sleep, m.target_wake, m.password_hash IS NOT NULL AS joined
     FROM invites i JOIN members m ON m.id = i.member_id
     WHERE i.token_hash = $1 AND i.used_at IS NULL AND i.expires_at > now() AND m.active`, [hashToken(token)]);
  return m ?? null;
}

/** Whose used or expired link this is, once they have a password. It opens nothing; it only says who should sign in. */
export async function spentInvite(token: string): Promise<{ id: number; name: string; username: string } | null> {
  const [m] = await query<{ id: number; name: string; username: string }>(
    `SELECT m.id, m.name, m.username FROM invites i JOIN members m ON m.id = i.member_id
     WHERE i.token_hash = $1 AND m.active AND m.password_hash IS NOT NULL`, [hashToken(token)]);
  return m ?? null;
}

export async function acceptInvite(token: string, password: string, targets: { sleep: number; wake: number }): Promise<number | null> {
  const hash = await hashPassword(password);
  return transaction(async (q) => {
    const [i] = await q<{ member_id: number }>(
      `UPDATE invites i SET used_at = now() FROM members m
       WHERE i.token_hash = $1 AND i.used_at IS NULL AND i.expires_at > now() AND m.id = i.member_id AND m.active
       RETURNING i.member_id`, [hashToken(token)]);
    if (!i) return null;
    await q(`UPDATE members m SET password_hash = $2, target_sleep = $3, target_wake = $4, failed_logins = 0, locked_until = NULL,
         joined_on = coalesce(joined_on, ${TODAY("$5")}) WHERE id = $1`,
      [i.member_id, hash, targets.sleep, targets.wake, moment()]);
    await q("DELETE FROM sessions WHERE member_id = $1", [i.member_id]);
    return i.member_id;
  });
}

const CAME_BACK = `UPDATE member_away a SET to_day = ${TODAY("$2")} FROM members m WHERE m.id = a.member_id AND a.member_id = $1 AND a.to_day IS NULL`;

/** Creates the admin, or resets the password of the member with that username and makes them admin. */
export async function setupAdmin(name: string, username: string, password: string): Promise<number> {
  const hash = await hashPassword(password);
  return transaction(async (q) => {
    const [m] = await q<{ id: number }>(
      `INSERT INTO members(name, username, password_hash, role, joined_on) VALUES ($1, $2, $3, 'admin', $4)
       ON CONFLICT (username) DO UPDATE SET password_hash = excluded.password_hash, role = 'admin', active = true,
         joined_on = coalesce(members.joined_on, excluded.joined_on), failed_logins = 0, locked_until = NULL
       RETURNING id`, [name, username, hash, nowIn(INDIA).today]);
    await q("DELETE FROM sessions WHERE member_id = $1", [m!.id]);
    await q("DELETE FROM invites WHERE member_id = $1 AND used_at IS NULL", [m!.id]);
    await q(CAME_BACK, [m!.id, moment()]);
    return m!.id;
  });
}

export async function addMember(name: string, username: string, sandhyaRequired: boolean, tz: string = INDIA): Promise<number | null> {
  const [m] = await query<{ id: number }>(
    "INSERT INTO members(name, username, sandhya_required, tz) VALUES ($1, $2, $3, $4) ON CONFLICT (username) DO NOTHING RETURNING id",
    [name, username, sandhyaRequired, tz]);
  return m?.id ?? null;
}

export type AdminRow = { id: number; name: string; username: string; role: "member" | "admin"; active: boolean; sandhya_required: boolean; joined: boolean; tz: string };

export const allMembers = () => query<AdminRow>(
  "SELECT id, name, username, role, active, sandhya_required, password_hash IS NOT NULL AS joined, tz FROM members ORDER BY active DESC, id");

/** Takes effect from the member's own today: an entry already saved this morning follows the new setting. */
export const setSandhya = (id: number, required: boolean) => transaction(async (q) => {
  await q("UPDATE members SET sandhya_required = $2 WHERE id = $1", [id, required]);
  await q(`UPDATE entries e SET sandhya_required = m.sandhya_required, updated_at = now() FROM members m
    WHERE m.id = e.member_id AND m.id = $1 AND e.day = ${TODAY("$2")}`, [id, moment()]);
});

/** The name everyone sees. The username they sign in with stays. */
export const rename = (id: number, name: string) => query("UPDATE members SET name = $2 WHERE id = $1", [id, name]);

export const setZone = (id: number, tz: string) => query("UPDATE members SET tz = $2 WHERE id = $1", [id, tz]);

/** Today's date for the member furthest behind and the one furthest ahead. */
export async function groupToday(): Promise<{ earliest: string; latest: string }> {
  const zones = await query<{ tz: string }>("SELECT DISTINCT tz FROM members WHERE active AND password_hash IS NOT NULL");
  const days = zones.map((z) => nowIn(z.tz).today).sort();
  return { earliest: days[0]!, latest: days[days.length - 1]! };
}

const OTHER_ADMIN = "EXISTS (SELECT 1 FROM members o WHERE o.role = 'admin' AND o.active AND o.password_hash IS NOT NULL AND o.id <> $1)";
// One admin change at a time, or two admins could remove each other at the same moment.
const ADMIN_LOCK = "SELECT pg_advisory_xact_lock(727275)";

/** False when it would leave the group without a working admin. */
export async function setRole(id: number, admin: boolean): Promise<boolean> {
  return transaction(async (q) => {
    await q(ADMIN_LOCK);
    return (await q(`UPDATE members SET role = $2 WHERE id = $1 AND ($2 = 'admin' OR ${OTHER_ADMIN}) RETURNING id`, [id, admin ? "admin" : "member"])).length > 0;
  });
}

export async function setActive(id: number, active: boolean): Promise<boolean> {
  return transaction(async (q) => {
    await q(ADMIN_LOCK);
    const ok = (await q(`UPDATE members SET active = $2 WHERE id = $1 AND ($2 OR role = 'member' OR ${OTHER_ADMIN}) RETURNING id`, [id, active])).length > 0;
    if (ok && active) await q(CAME_BACK, [id, moment()]);
    if (ok && !active) {
      await q(`INSERT INTO member_away(member_id, from_day) SELECT m.id, ${TODAY("$2")} FROM members m WHERE m.id = $1 ON CONFLICT DO NOTHING`, [id, moment()]);
      await q("DELETE FROM sessions WHERE member_id = $1", [id]);
      await q("DELETE FROM invites WHERE member_id = $1 AND used_at IS NULL", [id]);
    }
    return ok;
  });
}

export const setTargets = (id: number, t: { sleep: number; wake: number }) =>
  query("UPDATE members SET target_sleep = $2, target_wake = $3 WHERE id = $1", [id, t.sleep, t.wake]);

export async function countBefore(day: string): Promise<number> {
  return (await query<{ n: number }>("SELECT count(*)::int AS n FROM entries WHERE day < $1", [day]))[0]!.n;
}
export async function deleteBefore(day: string) {
  await query("DELETE FROM exam_days WHERE day < $1", [day]);
  await query("DELETE FROM entry_edits WHERE day < $1", [day]);
  await query("DELETE FROM late_notes WHERE day < $1", [day]);
  await query("DELETE FROM entries WHERE day < $1", [day]);
}

export const exportRows = () => query<Entry & { name: string; username: string; told: boolean; exam: boolean }>(
  `SELECT m.name, m.username, ${ENTRY}, n.day IS NOT NULL AS told, ${EXAM("e.member_id", "e.day")} AS exam
   FROM entries e JOIN members m ON m.id = e.member_id LEFT JOIN late_notes n ON n.member_id = e.member_id AND n.day = e.day ORDER BY e.day, m.id`);

/** Adds the Sandhya time to an entry that has none yet. */
export async function addSandhya(memberId: number, day: string, minutes: number): Promise<boolean> {
  return (await query(
    `UPDATE entries e SET sandhya_min = $3, sandhya_required = m.sandhya_required, updated_at = now() FROM members m
     WHERE m.id = e.member_id AND e.member_id = $1 AND e.day = $2 AND e.sandhya_min IS NULL AND e.wake_min <= $3 RETURNING e.day`,
    [memberId, day, minutes])).length > 0;
}

export async function setCheer(from: number, to: number, day: string, on: boolean) {
  if (!on) await query("DELETE FROM cheers WHERE from_id = $1 AND to_id = $2 AND day = $3", [from, to, day]);
  else await query(
    `INSERT INTO cheers(from_id, to_id, day) SELECT $1, member_id, day FROM entries WHERE member_id = $2 AND day = $3
     ON CONFLICT DO NOTHING`, [from, to, day]);
}

// Day d exists for member m: they had joined, were not deactivated, and had not set it aside for exams.
// Every count over days goes through this, so an exam day is left out of all of them alike.
const ON_ROPE = `m.joined_on <= d AND NOT ${EXAM("m.id", "d::date")} AND NOT EXISTS (
     SELECT 1 FROM member_away a WHERE a.member_id = m.id AND d >= a.from_day AND (a.to_day IS NULL OR d < a.to_day))`;

export type GroupDay = { day: string; members: number; filled: number; full: number };

/** One row per day: how many were on the rope, how many filled it, how many had a full day. A day counts for someone once it has begun where they live. */
export const groupDays = (from: string, to: string) => query<GroupDay>(
  `SELECT d::date::text AS day, count(*)::int AS members, count(e.day)::int AS filled,
     (count(*) FILTER (WHERE e.goals_met = e.goals_total))::int AS full
   FROM generate_series($1::date, $2::date, interval '1 day') d
   JOIN members m ON ${ON_ROPE}
   LEFT JOIN entries e ON e.member_id = m.id AND e.day = d
   WHERE e.day IS NOT NULL OR d <= ${TODAY("$3")}
   GROUP BY d ORDER BY d`, [from, to, moment()]);

// A day without an entry counts only when it is over where the member lives.
const SETTLED = `(e.day IS NOT NULL OR d < ${TODAY("$3")})`;

// This morning's Sandhya can still be added, so it is neither met nor missed yet.
const PENDING = `coalesce(e.day = ${TODAY("$3")} AND e.sandhya_required AND e.sandhya_min IS NULL, false)`;

export type MonthShare = { month: string; member_id: number; met: number; possible: number };

/** Goals met out of goals possible, per member and month. A finished day with no entry counts as nothing met. */
export const monthShares = (from: string, to: string) => query<MonthShare>(
  `SELECT to_char(LEAST(d::date, $4::date), 'YYYY-MM') AS month, m.id AS member_id, coalesce(sum(e.goals_met), 0)::int AS met,
     sum(coalesce(e.goals_total, CASE WHEN m.sandhya_required THEN 3 ELSE 2 END) - ${PENDING}::int)::int AS possible
   FROM generate_series($1::date, $2::date, interval '1 day') d
   JOIN members m ON ${ON_ROPE}
   LEFT JOIN entries e ON e.member_id = m.id AND e.day = d
   WHERE ${SETTLED}
   GROUP BY 1, 2`, [from, to, moment(), LAST_CAMP_DAY]);

export type ReportRow = { member_id: number; date: string; possible: number; pending: boolean; early: boolean; entry: Entry | null }; // early: it is not yet 9:00 on that very morning

/** Every settled member-day of a period, for the reports. */
export async function reportRows(from: string, to: string, memberId: number | null = null): Promise<ReportRow[]> {
  const rows = await query<Entry & Omit<ReportRow, "entry">>(
    `SELECT m.id AS member_id, d::date::text AS date, ${ENTRY},
       coalesce(e.goals_total, CASE WHEN m.sandhya_required THEN 3 ELSE 2 END) - ${PENDING}::int AS possible, ${PENDING} AS pending,
       d = ${TODAY("$3")} AND ($3::timestamptz AT TIME ZONE m.tz)::time <= '09:00' AS early
     FROM generate_series($1::date, $2::date, interval '1 day') d
     JOIN members m ON ${ON_ROPE} AND ($4::int IS NULL OR m.id = $4)
     LEFT JOIN entries e ON e.member_id = m.id AND e.day = d
     WHERE ${SETTLED} ORDER BY d, m.id`, [from, to, moment(), memberId]);
  return rows.map(({ member_id, date, possible, pending, early, ...e }) => ({ member_id, date, possible, pending, early, entry: e.day ? e : null }));
}
