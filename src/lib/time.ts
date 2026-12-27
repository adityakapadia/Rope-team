// All times are the member's own local time, so 11:30 PM means the same thing in Surat and in New York.
// A "day" is the date someone woke up on. Minutes count from that day's midnight,
// so 11:30 PM the evening before is -30 and 12:40 AM is 40.

export const INDIA = "Asia/Kolkata";
/** Where a member can live. Names are in i18n.ts. To add one, use its IANA name here and there. */
export const ZONES = [
  INDIA, "America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu",
  "America/Toronto", "Europe/London", "Europe/Berlin", "Asia/Dubai", "Asia/Singapore", "Australia/Sydney",
] as const;
export type Zone = (typeof ZONES)[number];
export const asZone = (v: unknown): Zone | null => ZONES.find((z) => z === v) ?? null;

export function currentTime(): Date {
  // Lets local tests pick a date. Ignored on Vercel.
  if (process.env.APP_NOW && !process.env.VERCEL) return new Date(process.env.APP_NOW);
  return new Date();
}

const clocks = new Map<string, Intl.DateTimeFormat>();
/** How far a zone is ahead of UTC at one moment, in milliseconds. Knows daylight saving. */
function ahead(tz: string, at: number): number {
  let clock = clocks.get(tz);
  if (!clock) clocks.set(tz, clock = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }));
  const p = Object.fromEntries(clock.formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute) - Math.floor(at / 60_000) * 60_000;
}

export type Now = { today: string; minutes: number };

/** The date and time of day where the member lives. */
export function nowIn(tz: string, now = currentTime()): Now {
  const d = new Date(now.getTime() + ahead(tz, now.getTime()));
  return { today: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/** Real minutes between two clock times of `day`. An hour off from plain subtraction on a night when the clocks change. */
export function minutesBetween(day: string, from: number, to: number, tz: string): number {
  const real = (m: number) => { const wall = Date.parse(`${day}T00:00:00Z`) + m * 60_000; return wall - ahead(tz, wall - ahead(tz, wall)); };
  const length = Math.round((real(to) - real(from)) / 60_000);
  return length > 0 ? length : to - from; // someone typed a time that the spring change skipped
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isDay(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** "HH:MM" to minutes from midnight, or null. */
export function parseClock(s: unknown): number | null {
  const m = typeof s === "string" ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Bedtime: 6 PM onward belongs to the evening before the wake-up day; noon to 6 PM is invalid. */
export function parseBedtime(s: unknown): number | null {
  const m = parseClock(s);
  if (m === null || (m >= 720 && m < 1080)) return null;
  return m >= 1080 ? m - 1440 : m;
}

export function toClock(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
