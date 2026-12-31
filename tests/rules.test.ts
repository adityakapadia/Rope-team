import { describe, expect, it } from "vitest";
import { checkExam, daysBetween, examWindow, spans } from "@/lib/exam";
import { camps, streaks } from "@/lib/insights";
import { change, goalsShort, parts, periodOf, report } from "@/lib/report";
import { checkEntry, checkTargets, noteDay, sandhyaTimes, type Entry } from "@/lib/rules";
import { SEASON_END, SEASON_START, campEnd, campMonth, dayNumber, editableDays, lastShown, latestDay, monthsOf, seasonFor } from "@/lib/season";
import { addDays, minutesBetween, nowIn, parseBedtime, toClock } from "@/lib/time";
import { dict } from "@/lib/i18n";

const hi = dict("hi"), en = dict("en");

const now = { today: "2027-01-10", minutes: 8 * 60 };
const good = { sleep: "22:30", wake: "06:10", sandhyaDone: "yes", sandhya: "06:40", reason: "", reasonText: "" };
const check = (over: object, day = "2027-01-10") => checkEntry({ ...good, ...over }, day, now, hi.errors);
const values = (r: ReturnType<typeof check>) => { if (!("values" in r)) throw new Error(JSON.stringify(r)); return r.values; };
const errors = (r: ReturnType<typeof check>) => ("errors" in r ? Object.keys(r.errors) : []);

const entry = (day: string, over: Partial<Entry> = {}): Entry => ({
  day, sleep_min: -90, wake_min: 370, sandhya_min: 400, late_category: null, late_text: null,
  target_sleep: -90, target_wake: 390, sandhya_required: true, goals_met: 3, goals_total: 3, slept_min: 460, ...over,
});
const days = (from: string, n: number, f: (i: number) => Partial<Entry> = () => ({})) =>
  Array.from({ length: n }, (_, i) => entry(addDays(from, i), f(i)));

describe("time", () => {
  it("uses India's date across UTC midnight", () => {
    expect(nowIn("Asia/Kolkata", new Date("2026-12-31T18:29:00Z"))).toEqual({ today: "2026-12-31", minutes: 1439 });
    expect(nowIn("Asia/Kolkata", new Date("2026-12-31T18:30:00Z"))).toEqual({ today: "2027-01-01", minutes: 0 });
  });
  it("uses each place's own date, with daylight saving", () => {
    const at = (tz: string, utc: string) => nowIn(tz, new Date(utc));
    expect(at("America/New_York", "2027-01-01T01:00:00Z")).toEqual({ today: "2026-12-31", minutes: 1200 });
    expect(at("America/New_York", "2027-07-01T01:00:00Z")).toEqual({ today: "2027-06-30", minutes: 1260 });
    expect(at("America/Los_Angeles", "2027-01-01T08:00:00Z")).toEqual({ today: "2027-01-01", minutes: 0 });
  });
  it("measures the real length of a night when the clocks change", () => {
    const night = (day: string, tz: string) => minutesBetween(day, -30, 390, tz);
    expect(night("2027-03-13", "America/New_York")).toBe(420);
    expect(night("2027-03-14", "America/New_York")).toBe(360);
    expect(night("2027-11-07", "America/New_York")).toBe(480);
    expect(night("2027-03-14", "America/Phoenix")).toBe(420);
    expect(night("2027-03-14", "Asia/Kolkata")).toBe(420);
  });
  it("puts evening before midnight and night after it", () => {
    expect(parseBedtime("23:30")).toBe(-30);
    expect(parseBedtime("00:40")).toBe(40);
    expect(parseBedtime("18:00")).toBe(-360);
    expect(parseBedtime("14:00")).toBeNull();
    expect(parseBedtime("25:00")).toBeNull();
    expect(toClock(-30)).toBe("23:30");
  });
  it("speaks times in Hindi", () => {
    expect(hi.time(-30)).toBe("रात 11:30");
    expect(hi.time(0)).toBe("रात 12:00");
    expect(hi.time(375)).toBe("सुबह 6:15");
    expect(hi.duration(479.6)).toBe("8 घंटे");
  });
});

describe("languages", () => {
  // Every text that takes arguments must work in both, and none may leak the other script.
  it("has complete English without Hindi letters", () => {
    const walk = (v: unknown, path: string): void => {
      if (path === "language") return;
      if (typeof v === "string") expect(v, path).not.toMatch(/[\u0900-\u097F]/);
      else if (typeof v === "object" && v) for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
    };
    walk(en, "");
    expect(en.time(-30)).toBe("11:30 PM");
    expect(en.time(0)).toBe("12:00 AM");
    expect(en.time(720)).toBe("12:00 PM");
    expect(en.duration(60)).toBe("1 hour");
    expect(en.board.share("2027-03-04", 12, 12, 1)).toBe("Rope Team, 4 March: 12 of 12 filled in, 1 with a full day. The whole team is in!");
  });
});

describe("season", () => {
  it("lasts 365 days, from the morning of 2 January", () => {
    expect([SEASON_START, SEASON_END]).toEqual(["2027-01-02", "2028-01-01"]);
    expect([dayNumber("2027-01-02"), dayNumber("2028-01-01")]).toEqual([1, 365]);
  });
  it("lets nothing be written before the first morning or after the year", () => {
    expect(editableDays("2026-12-31")).toEqual([]);
    expect(editableDays("2027-01-01")).toEqual([]); // the morning of 1 January is not part of the year
    expect(editableDays("2027-01-02")).toEqual(["2027-01-02"]);
    expect(editableDays("2027-01-03")).toEqual(["2027-01-03", "2027-01-02"]);
    expect(editableDays("2028-01-02")).toEqual(["2028-01-01"]);
    expect(editableDays("2028-01-03")).toEqual([]);
  });
  it("waits until the first day, and holds the board inside the year", () => {
    expect(seasonFor("2027-01-01")).toEqual({ waiting: true, from: "2027-01-02", to: "2028-01-01" });
    expect(seasonFor("2027-01-02").waiting).toBe(false);
    expect([latestDay("2026-12-31"), latestDay("2027-05-05"), latestDay("2028-03-01")]).toEqual(["2027-01-02", "2027-05-05", "2028-01-01"]);
    const s = seasonFor("2027-01-01");
    expect([lastShown(s, "2027-01-01"), lastShown(s, "2027-02-01"), lastShown(s, "2028-02-01")]).toEqual(["2027-01-02", "2027-02-01", "2028-01-01"]);
  });
  it("counts 1 January 2028 in December's camp", () => {
    expect([campMonth("2027-12-05"), campMonth("2028-01-01"), campMonth("2027-01-09")]).toEqual(["2027-12", "2027-12", "2027-01"]);
    expect([campEnd("2027-11"), campEnd("2027-12")]).toEqual(["2027-11-30", "2028-01-01"]);
    expect(monthsOf(seasonFor("2027-05-05")).filter((m) => campMonth(`${m}-01`) === m)).toHaveLength(12);
    expect(monthsOf(seasonFor("2027-05-05"))).toHaveLength(13); // the day grid still shows 1 January 2028
  });
});

describe("entry", () => {
  it("accepts a normal night", () => expect(values(check({}))).toMatchObject({ sleep_min: -90, wake_min: 370, sandhya_min: 400, late_category: null }));
  it("asks for a reason only after midnight", () => {
    expect(errors(check({ sleep: "23:31" }))).toEqual([]);
    expect(errors(check({ sleep: "00:00" }))).toEqual([]);
    expect(errors(check({ sleep: "00:01" }))).toEqual(["reason"]);
    expect(errors(check({ sleep: "00:40" }))).toEqual(["reason"]);
    expect(values(check({ sleep: "22:00", reason: "work" })).late_category).toBeNull();
  });
  it("drops text for a private reason and needs it for 'other'", () => {
    expect(values(check({ sleep: "00:40", reason: "private", reasonText: "secret" })).late_text).toBeNull();
    expect(errors(check({ sleep: "00:40", reason: "other", reasonText: "  " }))).toEqual(["reason"]);
    expect(values(check({ sleep: "00:40", reason: "other", reasonText: "शादी" })).late_text).toBe("शादी");
    expect(errors(check({ sleep: "00:40", reason: "toString" }))).toEqual(["reason"]);
  });
  it("rejects impossible or future times", () => {
    expect(errors(check({ sleep: "07:00" }))).toContain("wake");
    expect(errors(check({ wake: "09:00", sandhyaDone: "no" }))).toEqual(["wake"]);
    expect(errors(check({ wake: "09:00", sandhya: "09:30" }, "2027-01-09"))).toEqual([]);
    expect(errors(check({ sandhya: "06:00" }))).toEqual(["sandhya"]);
    expect(errors(check({ sandhyaDone: "" }))).toEqual(["sandhya"]);
    expect(errors(check({ sleep: "18:00", wake: "11:00" }, "2027-01-09"))).toContain("wake");
  });
  it("accepts now from a phone whose clock runs a little fast", () => {
    const at = (m: string) => check({ sandhya: m });
    expect(values(at(toClock(now.minutes + 3))).sandhya_min).toBe(now.minutes);
    expect(errors(at(toClock(now.minutes + 6)))).toEqual(["sandhya"]);
  });
  it("lets a late night be announced from three hours before the goal until 3 AM", () => {
    const at = (h: number, m: number, target = -30) => noteDay({ today: "2027-01-10", minutes: h * 60 + m }, target);
    expect([at(20, 29), at(20, 30), at(23, 59)]).toEqual([null, "2027-01-11", "2027-01-11"]);
    expect([at(0, 5), at(2, 59), at(3, 0)]).toEqual(["2027-01-10", "2027-01-10", null]);
    expect([at(18, 59, -120), at(19, 0, -120), at(22, 59, 120), at(23, 0, 120)]).toEqual([null, "2027-01-11", null, "2027-01-11"]);
  });
  it("limits targets", () => {
    expect(checkTargets("22:30", "06:30", hi.errors)).toEqual({ sleep: -90, wake: 390 });
    expect(checkTargets("03:00", "06:30", hi.errors)).toHaveProperty("error");
    expect(checkTargets("22:30", "11:00", hi.errors)).toHaveProperty("error");
  });
});

describe("insights", () => {
  it("counts runs of full days and breaks them on gaps", () => {
    const miss = { goals_met: 2 };
    expect(streaks(days("2027-01-01", 5), "2027-01-06")).toEqual({ current: 5, best: 5 });
    expect(streaks(days("2027-01-01", 5), "2027-01-07")).toEqual({ current: 0, best: 5 });
    expect(streaks([...days("2027-01-01", 3), ...days("2027-01-05", 2)], "2027-01-06")).toEqual({ current: 2, best: 3 });
    expect(streaks(days("2027-01-01", 5, (i) => (i === 4 ? miss : {})), "2027-01-05")).toEqual({ current: 0, best: 4 });
    const pending = { sandhya_min: null, goals_met: 2 };
    expect(streaks(days("2027-01-01", 5, (i) => (i === 4 ? pending : {})), "2027-01-05")).toEqual({ current: 4, best: 4 });
    expect(streaks(days("2027-01-01", 5, (i) => (i === 4 ? pending : {})), "2027-01-06")).toEqual({ current: 0, best: 4 });
    const failed = { sandhya_min: null, sandhya_required: false, goals_met: 1, goals_total: 2 };
    expect(streaks(days("2027-01-01", 5, (i) => (i === 4 ? failed : {})), "2027-01-05").current).toBe(0);
    expect(streaks([], "2027-01-05")).toEqual({ current: 0, best: 0 });
  });
  it("offers Sandhya times after waking", () => {
    expect(sandhyaTimes(390)).toEqual([405, 420, 435, 450]);
    expect(sandhyaTimes(371)).toEqual([375, 390, 405, 420]);
  });
  it("needs both the group share and every member for a camp", () => {
    const row = (member_id: number, met: number) => ({ month: "2027-01", member_id, met, possible: 100 });
    expect(camps([row(1, 95), row(2, 95)]).get("2027-01")!.reached).toBe(true);
    expect(camps([...Array.from({ length: 9 }, (_, i) => row(i, 100)), row(9, 59)]).get("2027-01")!.reached).toBe(false);
    expect(camps([row(1, 94), row(2, 95)]).get("2027-01")!.reached).toBe(false);
  });
});

describe("report", () => {
  const rows = (es: (Entry | null)[], from = "2027-01-01") => es.map((entry, i) => ({ member_id: 1, date: addDays(from, i), possible: 3, pending: false, early: false, entry }));
  const late = { sleep_min: 30, late_category: "phone" as const, goals_met: 2 };
  it("shows nothing it cannot support", () => {
    const r = report(rows(days("2027-01-01", 2)));
    expect(r).toMatchObject({ bed: null, sleep: null, bedSpread: null, weekendShift: null, after: null, nights: [], hardest: null });
    expect(report([])).toMatchObject({ filled: 0, goals: { met: 0, of: 0 } });
    expect(change(report(rows(days("2027-01-01", 4))), report(rows(days("2027-01-01", 9))))).toBeNull();
  });
  it("averages bedtimes across midnight", () => {
    expect(report(rows(days("2027-01-01", 4, (i) => ({ sleep_min: i % 2 ? 30 : -30 })))).bed).toBe(0);
  });
  it("finds where goals were missed, empty days included", () => {
    const r = report(rows([...days("2027-01-01", 4, () => late), entry("2027-01-05", { sandhya_min: null, goals_met: 2 }), null, null]));
    expect(r.misses).toEqual([{ kind: "empty", count: 6 }, { kind: "sleep", count: 4 }, { kind: "sandhya", count: 1 }]);
    expect(r.goals).toEqual({ met: 10, of: 21 });
    expect(r.misses.reduce((n, m) => n + m.count, 0)).toBe(r.goals.of - r.goals.met);
    expect(goalsShort(r.goals, 95)).toBe(10);
  });
  it("does not count a Sandhya that can still come this morning", () => {
    const today = { member_id: 1, date: "2027-01-01", possible: 2, pending: true, early: true, entry: entry("2027-01-01", { sandhya_min: null, goals_met: 2 }) };
    expect(report([today])).toMatchObject({ misses: [], goals: { met: 2, of: 2 }, sandhyaGoal: { met: 0, of: 0 }, full: { met: 0, of: 0 } });
  });
  it("marks a Sandhya that was not done by 9:00", () => {
    const at = (sandhya_min: number | null) => entry("2027-01-01", { sandhya_min });
    expect(report(rows([at(400), at(540), at(541), at(null), null]))).toMatchObject({ sandhyaBy: { met: 2, of: 4 }, sandhyas: [0, 1, 0, 1, 1, 1] });
    const [open] = rows([at(null)]);
    expect(report([{ ...open!, pending: true, early: true }]).sandhyaBy).toEqual({ met: 0, of: 0 });
    expect(report([{ ...open!, pending: true }]).sandhyaBy).toEqual({ met: 0, of: 1 });
  });
  it("names the night by its evening, and only when it stands out", () => {
    // 2027-01-02 is a Saturday, so it closes a Friday night.
    const r = report(rows(days("2027-01-01", 28, (i) => (i % 7 === 1 ? late : {}))));
    expect(r.hardest).toMatchObject({ night: 5, nights: 4, onTime: 0, bed: 30 });
    expect(report(rows(days("2027-01-01", 28))).hardest).toBeNull();
  });
  it("puts midnight exactly with the nights in time", () => {
    const at = (m: number) => report(rows([entry("2027-01-01", { sleep_min: m })])).bedtimes.indexOf(1);
    expect([-91, -90, -60, -30, 0, 1, 30, 31, 60, 61].map(at)).toEqual([0, 1, 2, 3, 3, 4, 4, 5, 5, 6]);
  });
  it("compares late and other nights only with five of each", () => {
    expect(report(rows(days("2027-01-01", 10, (i) => (i < 5 ? late : {})))).after).toMatchObject({ late: { n: 5 }, other: { n: 5 } });
    expect(report(rows(days("2027-01-01", 9, (i) => (i < 4 ? late : {})))).after).toBeNull();
  });
  it("takes Sandhya numbers only from those who were asked", () => {
    const none = { sandhya_required: false, sandhya_min: null, goals_met: 2, goals_total: 2 };
    const r = report(rows(days("2027-01-01", 20, (i) => ({ ...(i % 10 < 5 ? late : {}), ...(i % 2 ? none : {}) }))));
    expect(r.after!.late).toMatchObject({ n: 10, asked: 6, sandhya: 6 }); // the even days among the late ones
    expect(r.sandhyaGoal).toEqual({ met: 10, of: 10 });
    expect(report(rows(days("2027-01-01", 10, () => none)))).toMatchObject({ sandhya: null, sandhyaAfter: null, sandhyaBy: { met: 0, of: 0 } });
  });
  it("keeps periods inside the season", () => {
    const real = seasonFor("2027-03-04"), of = (q: object) => periodOf(q, "2027-03-04", real);
    expect(of({}).kind).toBe("week");
    expect(periodOf({}, "2027-03-07", real).kind).toBe("month");
    expect(of({ p: "month" })).toMatchObject({ kind: "month", from: "2027-03-01", to: "2027-03-04", before: ["2027-02-01", "2027-02-28"], older: true });
    expect(of({ p: "month", back: "2" })).toMatchObject({ from: "2027-01-02", to: "2027-01-31", before: null });
    expect(of({ p: "month", back: "3" })).toMatchObject({ back: 0, from: "2027-03-01" });
    expect(of({ p: "week" })).toMatchObject({ from: "2027-02-26", to: "2027-03-04", before: ["2027-02-19", "2027-02-25"] });
    expect(of({ p: "year" })).toMatchObject({ from: "2027-01-02", to: "2027-03-04", before: null, older: false });
    expect(of({ p: "x", back: "-1" })).toMatchObject({ kind: "week", back: 0 });
  });
  it("cuts a month into weeks from Monday", () => {
    expect(parts(rows(days("2027-01-01", 12)), "week").map((p) => [p.from, p.goals.of])).toEqual([["2026-12-28", 9], ["2027-01-04", 21], ["2027-01-11", 6]]);
  });
});

describe("exam days", () => {
  const t = dict("en").errors;
  const pick = (from: unknown, to: unknown, today = "2027-03-10") => checkExam(from, to, today, t);
  it("can be set from yesterday to the end of the year, never before the first day", () => {
    expect(examWindow("2027-03-10")).toEqual({ min: "2027-03-09", max: "2028-01-01" });
    expect(examWindow("2026-12-31")).toEqual({ min: "2027-01-02", max: "2028-01-01" }); // ahead of the year
    expect(examWindow("2027-01-02")).toEqual({ min: "2027-01-02", max: "2028-01-01" });
    expect(examWindow("2028-01-02")).toEqual({ min: "2028-01-01", max: "2028-01-01" });
    expect(examWindow("2028-01-03")).toBeNull();
  });
  it("accepts one day or a stretch inside that window, and nothing else", () => {
    expect(pick("2027-03-09", "2027-03-09")).toEqual({ from: "2027-03-09", to: "2027-03-09" });
    expect(pick("2027-03-10", "2028-01-01")).toEqual({ from: "2027-03-10", to: "2028-01-01" });
    expect(pick("2027-03-08", "2027-03-12")).toEqual({ error: t.examPast });
    expect(pick("2027-03-12", "2027-03-11")).toEqual({ error: t.examOrder });
    expect(pick("2027-03-12", "2028-01-02")).toEqual({ error: t.examLate });
    for (const bad of ["", null, undefined, "2027-02-30", "12/03/2027", "2027-3-1", {}]) {
      expect(pick(bad, "2027-03-12")).toEqual({ error: t.examDates });
      expect(pick("2027-03-12", bad)).toEqual({ error: t.examDates });
    }
    expect(pick("2028-01-01", "2028-01-01", "2028-01-03")).toEqual({ error: t.examClosed });
  });
  it("reads days back as unbroken stretches, across months", () => {
    expect(spans([])).toEqual([]);
    expect(spans(["2027-01-30", "2027-01-31", "2027-02-01", "2027-02-03"])).toEqual([
      { from: "2027-01-30", to: "2027-02-01", days: 3 }, { from: "2027-02-03", to: "2027-02-03", days: 1 }]);
    expect(daysBetween("2027-01-30", "2027-02-01")).toBe(3);
    expect(daysBetween("2027-03-13", "2027-03-15")).toBe(3); // over a clock change in the USA
  });
  it("are stepped over by a run of full days", () => {
    const off = (...d: number[]) => new Set(d.map((n) => `2027-01-0${n}`));
    const all = days("2027-01-01", 6);
    const without = (...d: number[]) => all.filter((e) => !off(...d).has(e.day));
    expect(streaks(without(3, 4), "2027-01-06")).toEqual({ current: 2, best: 2 }); // missed days end a run
    expect(streaks(without(3, 4), "2027-01-06", off(3, 4))).toEqual({ current: 4, best: 4 }); // exam days do not
    expect(streaks(all, "2027-01-06", off(3, 4))).toEqual({ current: 4, best: 4 }); // and a full entry on one adds nothing
    expect(streaks(days("2027-01-01", 2), "2027-01-06", off(3, 4, 5, 6))).toEqual({ current: 2, best: 2 }); // still alive during exams
    expect(streaks(days("2027-01-01", 2), "2027-01-07", off(3, 4, 5, 6))).toEqual({ current: 2, best: 2 }); // and the morning after
    expect(streaks(days("2027-01-01", 2), "2027-01-08", off(3, 4, 5, 6))).toEqual({ current: 0, best: 2 }); // until a real day is missed
    // A bad night on an exam day does not break the run either.
    expect(streaks(days("2027-01-01", 5, (i) => (i === 2 ? { goals_met: 0 } : {})), "2027-01-05", off(3))).toEqual({ current: 4, best: 4 });
    expect(streaks(days("2027-01-01", 3), "2027-01-03", off(1, 2, 3))).toEqual({ current: 0, best: 0 });
  });
});
