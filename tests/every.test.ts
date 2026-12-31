// Every possible input, not chosen examples. The expected result is worked out here a second time, in plain words.
import { describe, expect, it } from "vitest";
import { dict } from "@/lib/i18n";
import { averageSleep, change, parts, periodOf, report, slots, toneOf, type Kind } from "@/lib/report";
import { LATE_AFTER, MORE_SLEEP, MORE_WAKE, REASONS, SLEEP_TIMES, WAKE_TIMES, checkEntry, checkTargets, noteDay, sandhyaTimes, type Entry } from "@/lib/rules";
import { SEASON_START, dayNumber, editableDays, lastShown, monthEnd, monthsOf, seasonFor } from "@/lib/season";
import { SLEEP_COLORS, onScale, sleepColor, sleepZone } from "@/lib/sleep";
import type { ReportRow } from "@/lib/store";
import { ZONES, addDays, minutesBetween, nowIn, parseBedtime, parseClock, toClock } from "@/lib/time";

const langs = [dict("en"), dict("hi")];
const e = langs[0]!.errors, DAY = "2027-03-04";
const minutes = Array.from({ length: 1440 }, (_, m) => m), clock = minutes.map(toClock);
const ask = (sleep: string, wake: string, sandhya: string | null, now: number, day = DAY, reason = "work") =>
  checkEntry({ sleep, wake, sandhyaDone: sandhya === null ? "no" : "yes", sandhya: sandhya ?? "", reason, reasonText: "" }, day, { today: DAY, minutes: now }, e);
// Collects differences, so millions of cases do not mean millions of assertions.
const none = (bad: unknown[]) => expect(bad.slice(0, 5)).toEqual([]);

describe("every time of day", () => {
  it("reads and writes every minute", () => {
    none(minutes.filter((m) => parseClock(clock[m]) !== m || parseBedtime(clock[m]) !== (m >= 1080 ? m - 1440 : m < 720 ? m : null)));
    for (const bad of ["", "24:00", "7:05", "12:60", "ab:cd", " 07:00", null, undefined, 420, {}]) expect(parseClock(bad)).toBeNull();
  });

  it("judges every bedtime with every wake-up", () => {
    const bad: unknown[] = [];
    for (const s of minutes) for (const w of minutes) {
      const r = ask(clock[s]!, clock[w]!, null, 1439), asleep = s >= 1080 ? s - 1440 : s, length = w - asleep;
      const fine = !(s >= 720 && s < 1080) && w < 1080 && length > 0 && length <= 960;
      if (fine !== "values" in r || ("values" in r && (r.values.sleep_min !== asleep || r.values.wake_min !== w || (r.values.late_category !== null) !== asleep > LATE_AFTER))) bad.push([clock[s], clock[w], r]);
    }
    none(bad);
  });

  it("judges every Sandhya against waking and the clock on the wall", () => {
    const grid = minutes.filter((m) => m % 30 < 2), bad: unknown[] = [];
    for (const day of [DAY, addDays(DAY, -1)]) for (const now of grid) for (const w of grid) for (const p of grid) {
      const today = day === DAY, seen = (m: number) => (today && m > now && m <= now + 5 ? now : m);
      const wake = seen(w), done = seen(p), passed = (m: number) => !today || m <= now;
      const fine = wake < 1080 && wake > -30 && wake + 30 <= 960 && passed(wake) && passed(done) && done >= wake;
      const r = ask("23:30", clock[w]!, clock[p]!, now, day);
      if (fine !== "values" in r) bad.push([day, clock[now], clock[w], clock[p], r]);
    }
    none(bad);
  });

  it("accepts every button that is not still ahead", () => {
    const bad: unknown[] = [];
    for (const s of [...SLEEP_TIMES, ...MORE_SLEEP]) for (const w of [...WAKE_TIMES, ...MORE_WAKE]) for (const p of [null, ...sandhyaTimes(w)]) {
      if (!("values" in ask(toClock(s), toClock(w), p === null ? null : toClock(p), Math.max(w, p ?? 0)))) bad.push([s, w, p]);
      if (p !== null && p > w + 5 && "values" in ask(toClock(s), toClock(w), toClock(p), w)) bad.push(["ahead", s, w, p]);
    }
    none(bad);
  });

  it("says what time it is when an answer is still ahead", () => {
    const r = ask("23:30", "06:00", "08:14", 410);
    expect(r).toEqual({ errors: { sandhya: "This time has not come yet. It is 6:50 AM where you are." } });
    expect("values" in ask("23:30", "06:00", "08:14", 495)).toBe(true);
  });

  it("accepts any mix of reasons and strange input without breaking", () => {
    for (const reason of [...REASONS, "", "hack", null, 7]) for (const words of ["", "  ", "x".repeat(200), "x".repeat(201), null, 5]) {
      const r = checkEntry({ sleep: "00:30", wake: "07:00", sandhyaDone: "no", sandhya: "", reason, reasonText: words }, DAY, { today: DAY, minutes: 600 }, e);
      const written = typeof words === "string" && words.trim() !== "";
      const fine = REASONS.includes(reason as never) && (reason === "private" || !(reason === "other" && !written)) && !(reason !== "private" && written && (words as string).length > 200);
      expect("values" in r, `${reason} ${words}`).toBe(fine);
      if ("values" in r && reason === "private") expect(r.values.late_text).toBeNull();
    }
  });

  it("limits every goal", () => {
    none(minutes.filter((m) => { const s = m >= 1080 ? m - 1440 : m; return ("sleep" in checkTargets(clock[m], "06:00", e)) !== (s >= -300 && s <= 120); }));
    none(minutes.filter((m) => ("wake" in checkTargets("23:00", clock[m], e)) !== (m >= 180 && m <= 600)));
  });

  it("opens the late-night note exactly three hours before every goal", () => {
    const bad: unknown[] = [];
    for (let goal = -300; goal <= 120; goal++) for (const m of minutes) {
      const want = m < 180 ? DAY : m >= 1440 + goal - 180 ? addDays(DAY, 1) : null;
      if (noteDay({ today: DAY, minutes: m }, goal) !== want) bad.push([goal, m]);
    }
    none(bad);
  });

  it("has words for every time and length, in both languages", () => {
    const odd = /NaN|undefined|null|Infinity|\[object/;
    for (const t of langs) none(minutes.flatMap((m) => [t.time(m), t.time(m - 360), t.duration(m), t.analysis.verdict(m), t.analysis.clock(m), t.errors.future(m)]).filter((s) => !s || odd.test(s)));
  });
});

describe("every length of sleep", () => {
  it("moves the colour away from green on both sides of 7 hours, without a jump", () => {
    const parse = (m: number) => sleepColor(m).match(/\d+/g)!.map(Number);
    const step = (a: number, b: number) => Math.max(...parse(a).map((v, i) => Math.abs(v - parse(b)[i]!)));
    for (const [m, hex] of SLEEP_COLORS) expect(parse(m)).toEqual([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
    none(minutes.filter((m) => m && step(m, m - 1) > 4));
    const far = (m: number) => { const g = parse(420); return parse(m).reduce((n, v, i) => n + Math.abs(v - g[i]!), 0); };
    for (let m = 421; m <= 480; m++) expect(far(m)).toBeGreaterThanOrEqual(far(m - 1));
    for (let m = 419; m >= 360; m--) expect(far(m)).toBeGreaterThanOrEqual(far(m + 1));
    none(minutes.filter((m) => sleepZone(m) !== (m < 360 ? "short" : m > 480 ? "long" : "good")));
    none(minutes.filter((m) => !(onScale(m) >= 0 && onScale(m) <= 100)));
  });

  it("is never negative or absurd, on any night, in any place", () => {
    const bad: unknown[] = [];
    for (const tz of ZONES) for (let d = "2026-12-25"; d < "2028-01-01"; d = addDays(d, 1)) {
      const usual = minutesBetween(d, -30, 390, tz);
      if (![360, 420, 480].includes(usual)) bad.push([tz, d, usual]);
      if (usual === 420) continue;
      for (let s = -360; s < 400; s += 10) for (let w = s + 10; w < 700; w += 10) {
        const m = minutesBetween(d, s, w, tz);
        if (Math.abs(m - (w - s)) > 60 || m <= 0) bad.push([tz, d, s, w, m]);
      }
    }
    none(bad);
  });
});

describe("every day of the year", () => {
  const all = Array.from({ length: 400 }, (_, i) => addDays("2026-12-26", i));
  it("keeps the season, the editable days and the months in order", () => {
    for (const d of all) {
      const season = seasonFor(d), days = editableDays(d);
      expect(days.every((x) => x === d || x === addDays(d, -1))).toBe(true);
      expect(new Set(days.map((x) => x >= SEASON_START)).size).toBeLessThan(2);
      const months = monthsOf(season);
      expect(months.length).toBeGreaterThan(0);
      for (const m of months) expect(monthEnd(m) >= m).toBe(true);
      expect(lastShown(season, d) >= season.from && lastShown(season, d) <= season.to).toBe(true);
      if (d >= SEASON_START && d <= "2028-01-01") expect(dayNumber(d)).toBe(Math.round((Date.parse(d) - Date.parse(SEASON_START)) / 864e5) + 1);
    }
  });

  it("gives a sound period for every day, kind and step back", () => {
    for (const d of all) {
      const season = seasonFor(d), last = lastShown(season, d);
      for (const p of ["week", "month", "year", undefined, "junk"]) for (const back of ["0", "1", "5", "11", "99", "-1", "x", undefined]) {
        let x; try { x = periodOf({ p, back }, last, season); } catch { throw new Error(`${d} last ${last} ${JSON.stringify(season)}`); }
        expect(x.from <= x.to && x.to <= last && x.from >= season.from, `${d} ${p} ${back} ${JSON.stringify(x)}`).toBe(true);
        if (x.before) expect(x.before[1] < x.from && x.before[0] <= x.before[1]).toBe(true);
      }
    }
  });

  it("knows the date everywhere at every hour", () => {
    for (const tz of ZONES) for (let at = Date.parse("2026-12-30T00:00:00Z"); at < Date.parse("2028-01-02T00:00:00Z"); at += 3_600_000 * 5) {
      const n = nowIn(tz, new Date(at));
      const shown = new Intl.DateTimeFormat("sv-SE", { timeZone: tz, dateStyle: "short", timeStyle: "short" }).format(at);
      expect(`${n.today} ${toClock(n.minutes)}`).toBe(shown);
    }
  });
});

describe("any report", () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const make = (n: number, fill: number): ReportRow[] => Array.from({ length: n }, (_, i) => {
    const date = addDays("2027-01-01", i), last = i === n - 1, required = rnd() < 0.8, possible = required ? 3 : 2;
    if (rnd() > fill) return { member_id: 1, date, entry: null, possible, pending: false, early: false };
    const sleep = int(-360, 300), wake = int(Math.max(0, sleep + 1), Math.min(1079, sleep + 960)), sandhya = rnd() < 0.7 ? int(wake, 1439) : null, goal = int(-300, 120), up = int(180, 600);
    const met = Number(sleep <= goal) + Number(wake <= up) + Number(required && sandhya !== null), pending = last && required && sandhya === null;
    const entry: Entry = { day: date, sleep_min: sleep, wake_min: wake, sandhya_min: sandhya, late_category: sleep > 0 ? REASONS[int(0, 6)]! : null, late_text: null, target_sleep: goal, target_wake: up, sandhya_required: required, goals_met: met, goals_total: possible, slept_min: wake - sleep };
    return { member_id: 1, date, entry, possible: pending ? possible - 1 : possible, pending, early: pending && rnd() < 0.5 };
  });

  it("adds up, for 3000 random months from empty to full", () => {
    const finite = (x: unknown): boolean => (typeof x === "number" ? Number.isFinite(x) : x && typeof x === "object" ? Object.values(x).every(finite) : true);
    for (let k = 0; k < 3000; k++) {
      const rows = make(int(1, 62), rnd() < 0.1 ? 0 : rnd()), r = report(rows), sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
      const filled = rows.filter((x) => x.entry);
      expect(finite(r)).toBe(true);
      expect(r.filled).toBe(filled.length);
      expect(sum(Object.values(r.ranges))).toBe(r.filled);
      expect(sum(r.bedtimes)).toBe(r.filled); expect(sum(r.wakeups)).toBe(r.filled);
      expect(sum(r.sandhyas)).toBe(r.sandhyaBy.of);
      expect(sum(r.reasons.map((x) => x.count))).toBe(r.late);
      expect(r.inTime.met + r.late).toBe(r.filled);
      expect(sum(r.misses.map((x) => x.count))).toBe(r.goals.of - r.goals.met);
      if (r.sleep !== null) expect(r.sleep).toBeCloseTo(averageSleep(rows)!, 6); else expect(r.filled).toBeLessThan(3);
      for (const kind of ["week", "month", "year"] as Kind[]) expect(slots(rows, kind).flatMap((s) => s.rows)).toHaveLength(rows.length);
      for (const by of ["week", "month"] as const) expect(sum(parts(rows, by).map((p) => p.goals.of))).toBe(r.goals.of);
      expect(finite(change(r, report(make(30, 0.9))))).toBe(true);
      if (r.goals.of) expect(toneOf(r.goals)).toBe(r.goals.met / r.goals.of >= 0.95 ? "good" : r.goals.met / r.goals.of < 0.6 ? "miss" : "calm");
    }
  });
});
