// The numbers behind the personal and the group report. Pure functions; the texts are in i18n.ts.
// Limits follow published sleep research (see README): too few nights means the number is not shown at all.
import { CAMP_EACH, CAMP_GROUP } from "./insights";
import { LATE_AFTER, SANDHYA_BY, isFull, type Entry, type Reason } from "./rules";
import { sleepZone, type Zone } from "./sleep";
import { addDays } from "./time";
import { monthEnd } from "./season";
import type { ReportRow } from "./store";

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const spread = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

const MIN_MEAN = 3, MIN_COMPARE = 5, MIN_SPREAD = 11, MIN_PATTERN = 14, MIN_FREE = 4, MIN_WORK = 8;

export type Share = { met: number; of: number };
export type Miss = "sleep" | "wake" | "sandhya" | "empty";
export type Steady = "steady" | "fair" | "varies";
/** `night` is the weekday of the evening: 5 is the night from Friday to Saturday. */
export type Night = { night: number; nights: number; onTime: number; bed: number };
export type Part = { from: string; goals: Share; sleep: number | null };

/** `asked` of the `n` mornings had Sandhya as a goal; `sandhya` of those did it. */
export type Morning = { n: number; wake: number; asked: number; sandhya: number };

export type Report = {
  days: number; filled: number; full: Share;
  goals: Share; sleepGoal: Share; wakeGoal: Share; sandhyaGoal: Share;
  misses: { kind: Miss; count: number }[]; // biggest first, in goals missed
  bed: number | null; wake: number | null; sleep: number | null; sandhya: number | null; ranges: Record<Zone, number>; before1130: Share;
  bedSpread: number | null; wakeSpread: number | null;
  nights: Night[]; hardest: Night | null; weekendShift: number | null;
  reasons: { reason: Reason; count: number }[]; late: number;
  after: { late: Morning; other: Morning } | null;
  bedtimes: number[]; wakeups: number[]; sandhyaBy: Share; sandhyas: number[]; sandhyaAfter: number | null; // minutes from waking to Sandhya
};

// Where each column of the bedtime chart ends: before 10:00, from 10:00, from 10:30, 11:00 to 11:30, after 11:30, after 12:00, after 12:30.
export const BED_STEPS = [-120, -90, -60, LATE_AFTER + 1, 1, 31];
// The same for waking up: before 5:00, then half hours, 7:00 to 7:30, after 7:30.
const WAKE_STEPS = [300, 330, 360, 390, 420, 451];
// Sandhya: before 6:00, 6 to 7, 7 to 8, 8 to 9, after 9:00. A sixth column counts the mornings without one.
const SANDHYA_STEPS = [360, 420, 480, SANDHYA_BY + 1];
export const byNine = (e: Entry) => e.sandhya_min !== null && e.sandhya_min <= SANDHYA_BY;
/** Mornings whose Sandhya can be judged against 9:00: it is a goal, and it is done or 9:00 has passed. */
export const sandhyaDue = (rows: ReportRow[]) => rows.flatMap((r) => (r.entry?.sandhya_required && (r.entry.sandhya_min !== null || !r.early) ? [r.entry] : []));
const columns = (xs: number[], steps: number[]) => [...steps, Infinity].map((end, i) => xs.filter((x) => x < end && x >= (steps[i - 1] ?? -Infinity)).length);

const goalShare = (rows: ReportRow[]): Share => ({ met: rows.reduce((n, r) => n + (r.entry?.goals_met ?? 0), 0), of: rows.reduce((n, r) => n + r.possible, 0) });
const count = <T,>(xs: T[], f: (x: T) => boolean): Share => ({ met: xs.filter(f).length, of: xs.length });

export function report(rows: ReportRow[]): Report {
  const e = rows.flatMap((r) => (r.entry ? [r.entry] : []));
  const closed = rows.flatMap((r) => (r.entry && !r.pending ? [r.entry] : [])); // Sandhya is settled too
  const slept = (x: Entry) => x.sleep_min <= x.target_sleep, woke = (x: Entry) => x.wake_min <= x.target_wake, prayed = (x: Entry) => x.sandhya_min !== null;
  const asked = closed.filter((x) => x.sandhya_required);
  const due = sandhyaDue(rows);
  const sleepGoal = count(e, slept), wakeGoal = count(e, woke), sandhyaGoal = count(asked, prayed);
  const misses = ([
    ["sleep", sleepGoal.of - sleepGoal.met], ["wake", wakeGoal.of - wakeGoal.met], ["sandhya", sandhyaGoal.of - sandhyaGoal.met],
    ["empty", rows.reduce((n, r) => n + (r.entry ? 0 : r.possible), 0)],
  ] as [Miss, number][]).map(([kind, n]) => ({ kind, count: n })).filter((m) => m.count > 0).sort((a, b) => b.count - a.count);

  const nightsIn = (z: Zone) => e.filter((x) => sleepZone(x.slept_min) === z).length;
  const beds = e.map((x) => x.sleep_min), enoughFor = (n: number, f: () => number) => (e.length >= n ? f() : null);
  const nights = Array.from({ length: 7 }, (_, night) => {
    const mine = e.filter((x) => weekday(addDays(x.day, -1)) === night);
    return { night, nights: mine.length, onTime: mine.filter(slept).length, bed: mine.length ? mean(mine.map((x) => x.sleep_min)) : 0 };
  });
  const pattern = e.length >= MIN_PATTERN && nights.every((n) => n.nights > 1) ? [1, 2, 3, 4, 5, 6, 0].map((n) => nights[n]!) : [];
  const worst = [...pattern].sort((a, b) => a.onTime / a.nights - b.onTime / b.nights)[0];
  const usual = sleepGoal.met / Math.max(1, sleepGoal.of);

  const middle = (x: Entry) => x.sleep_min + x.slept_min / 2;
  const isFree = (x: Entry) => [0, 6].includes(weekday(x.day));
  const free = e.filter(isFree), work = e.filter((x) => !isFree(x));

  const isLate = (x: Entry) => x.sleep_min > LATE_AFTER;
  const late = e.filter(isLate), lateDone = closed.filter(isLate), earlyDone = closed.filter((x) => !isLate(x));
  // Sandhya numbers come only from days on which it was asked.
  const prayers = e.flatMap((x) => (x.sandhya_required && x.sandhya_min !== null ? [{ at: x.sandhya_min, gap: x.sandhya_min - x.wake_min }] : []));
  const morning = (xs: Entry[]): Morning => {
    const asked = xs.filter((x) => x.sandhya_required);
    return { n: xs.length, wake: xs.filter(woke).length, asked: asked.length, sandhya: asked.filter(prayed).length };
  };
  const reasons = new Map<Reason, number>();
  for (const x of late) if (x.late_category) reasons.set(x.late_category, (reasons.get(x.late_category) ?? 0) + 1);

  return {
    days: rows.length, filled: e.length, full: count(closed, isFull),
    goals: goalShare(rows), sleepGoal, wakeGoal, sandhyaGoal, misses,
    bed: enoughFor(MIN_MEAN, () => mean(beds)), wake: enoughFor(MIN_MEAN, () => mean(e.map((x) => x.wake_min))), sleep: enoughFor(MIN_MEAN, () => mean(e.map((x) => x.slept_min))),
    sandhya: prayers.length >= MIN_MEAN ? mean(prayers.map((p) => p.at)) : null,
    ranges: { short: nightsIn("short"), good: nightsIn("good"), long: nightsIn("long") }, before1130: count(e, (x) => x.sleep_min <= LATE_AFTER),
    bedSpread: enoughFor(MIN_SPREAD, () => spread(beds)), wakeSpread: enoughFor(MIN_SPREAD, () => spread(e.map((x) => x.wake_min))),
    nights: pattern,
    // Named only when it is clearly harder than usual, not for the smallest difference.
    hardest: worst && worst.nights >= 3 && usual - worst.onTime / worst.nights >= 0.15 ? worst : null,
    weekendShift: free.length >= MIN_FREE && work.length >= MIN_WORK ? mean(free.map(middle)) - mean(work.map(middle)) : null,
    reasons: [...reasons].map(([reason, n]) => ({ reason, count: n })).sort((a, b) => b.count - a.count), late: late.length,
    after: lateDone.length >= MIN_COMPARE && earlyDone.length >= MIN_COMPARE ? { late: morning(lateDone), other: morning(earlyDone) } : null,
    bedtimes: columns(beds, BED_STEPS), wakeups: columns(e.map((x) => x.wake_min), WAKE_STEPS),
    sandhyaBy: count(due, byNine),
    sandhyas: [...columns(due.flatMap((x) => (x.sandhya_min === null ? [] : [x.sandhya_min])), SANDHYA_STEPS), due.filter((x) => x.sandhya_min === null).length],
    sandhyaAfter: prayers.length >= MIN_MEAN ? mean(prayers.map((p) => p.gap)) : null,
  };
}

/** How a share of goals is coloured: gold at the group's mark, red below what every member needs, blue in between. */
export const toneOf = (s: Share): "good" | "calm" | "miss" => (100 * s.met >= CAMP_GROUP * s.of ? "good" : 100 * s.met < CAMP_EACH * s.of ? "miss" : "calm");

export const steadiness = (minutes: number): Steady => (minutes <= 30 ? "steady" : minutes <= 60 ? "fair" : "varies");

/** Change against the period before, or null when either has too little data. */
export function change(now: Report, before: Report): { goals: number; sleep: number } | null {
  if (now.filled < MIN_COMPARE || before.filled < MIN_COMPARE) return null;
  return { goals: Math.round((100 * now.goals.met) / now.goals.of - (100 * before.goals.met) / before.goals.of), sleep: now.sleep! - before.sleep! };
}

/** The period cut into weeks (from Monday) or months. */
export function parts(rows: ReportRow[], by: "week" | "month"): Part[] {
  const cut = new Map<string, ReportRow[]>();
  for (const r of rows) {
    const from = by === "month" ? `${r.date.slice(0, 7)}-01` : addDays(r.date, -((weekday(r.date) + 6) % 7));
    cut.set(from, [...(cut.get(from) ?? []), r]);
  }
  return [...cut].sort(([a], [b]) => a.localeCompare(b)).map(([from, xs]) => {
    const e = xs.flatMap((r) => (r.entry ? [r.entry.slept_min] : []));
    return { from, goals: goalShare(xs), sleep: e.length >= MIN_MEAN ? mean(e) : null };
  });
}

/** The columns of a sleep chart: every day of the period, or every month of a year. */
export function slots(rows: ReportRow[], kind: Kind): { key: string; rows: ReportRow[] }[] {
  const cut = new Map<string, ReportRow[]>();
  for (const r of rows) { const key = kind === "year" ? `${r.date.slice(0, 7)}-01` : r.date; cut.set(key, [...(cut.get(key) ?? []), r]); }
  return [...cut].sort(([a], [b]) => a.localeCompare(b)).map(([key, xs]) => ({ key, rows: xs }));
}

/** Average sleep of a set of entries, or null when too few of them were filled in. */
export const averageSleep = (rows: ReportRow[], least = 1) => { const e = rows.flatMap((r) => (r.entry ? [r.entry.slept_min] : [])); return e.length >= least ? mean(e) : null; };

/** Goals still needed to reach `percent`, at the number of goals counted so far. */
export const goalsShort = (s: Share, percent: number) => Math.max(0, Math.ceil((percent * s.of) / 100) - s.met);

export type Kind = "week" | "month" | "year";
export type Period = { kind: Kind; back: number; from: string; to: string; before: [string, string] | null; older: boolean };

/** Reads ?p=week|month|year and ?back=n, and keeps the result inside the season. */
export function periodOf(q: { p?: string; back?: string }, last: string, season: { from: string; to: string }): Period {
  // In the first days of a month the last 7 days say more than the month does.
  const kind: Kind = q.p === "week" || q.p === "month" || q.p === "year" ? q.p : Number(last.slice(8)) < 7 ? "week" : "month";
  const wanted = /^\d{1,2}$/.test(q.back ?? "") ? Number(q.back) : 0;
  const clip = (from: string, to: string): [string, string] | null => (to < season.from || from > last ? null : [from < season.from ? season.from : from, to > last ? last : to]);
  const at = (back: number): [string, string] | null => {
    if (kind === "year") return back ? null : [season.from, last];
    if (kind === "week") return clip(addDays(last, -6 - 7 * back), addDays(last, -7 * back));
    let first = `${last.slice(0, 7)}-01`;
    for (let i = 0; i < back; i++) first = `${addDays(first, -1).slice(0, 7)}-01`;
    return clip(first, monthEnd(first));
  };
  const back = at(wanted) ? wanted : 0;
  const [from, to] = at(back)!, before = at(back + 1);
  return { kind, back, from, to, before, older: before !== null };
}
