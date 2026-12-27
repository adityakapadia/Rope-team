import { addDays } from "./time";

export const SEASON_START = "2027-01-01";
export const SEASON_DAYS = 365;
export const SEASON_END = addDays(SEASON_START, SEASON_DAYS - 1);
const TRIAL_START = "2026-12-26";

export type Season = { trial: boolean; from: string; to: string };

/** Before 1 January everything is trial data; from 1 January only the real year is ever read. */
export function seasonFor(today: string): Season {
  return today < SEASON_START
    ? { trial: true, from: TRIAL_START, to: addDays(SEASON_START, -1) }
    : { trial: false, from: SEASON_START, to: SEASON_END };
}

/** Today and yesterday can be written, but never across the trial/season boundary. */
export function editableDays(today: string): string[] {
  const s = seasonFor(today);
  return [today, addDays(today, -1)].filter((d) => d >= s.from && d <= s.to);
}

/** The latest day that has a board: today, or the last day once the year is over. */
export function latestDay(today: string): string {
  const s = seasonFor(today);
  return today > s.to ? s.to : today;
}

/** The last day to show in a season when the member furthest ahead is at `latest`. */
export const lastShown = (s: Season, latest: string) => (latest > s.to ? s.to : latest);
export const monthEnd = (month: string) => addDays(`${addDays(`${month.slice(0, 7)}-01`, 32).slice(0, 7)}-01`, -1);

/** The first day still open for the member whose clock is furthest behind. Everything before it is final. */
export const openFrom = (earliestToday: string) => addDays(earliestToday, -1);

export function dayNumber(day: string): number {
  return Math.round((Date.parse(day) - Date.parse(SEASON_START)) / 86_400_000) + 1;
}

export function monthsOf(s: Season): string[] {
  const months: string[] = [];
  for (let d = `${s.from.slice(0, 7)}-01`; d <= s.to; d = `${addDays(d, 32).slice(0, 7)}-01`) months.push(d.slice(0, 7));
  return months;
}
