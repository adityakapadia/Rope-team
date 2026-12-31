import { addDays } from "./time";

// The first entry of the year: the night of 1 January and the morning of 2 January. Nothing earlier is read or written.
export const SEASON_START = "2027-01-02";
export const SEASON_DAYS = 365;
export const SEASON_END = addDays(SEASON_START, SEASON_DAYS - 1);
// The year ends on 1 January 2028. One day is no month of its own, so it counts in December's camp.
const LAST_CAMP = "2027-12";
export const LAST_CAMP_DAY = `${LAST_CAMP}-31`;

/** `waiting`: the year has not begun where this member is, so there is nothing to fill in yet. */
export type Season = { waiting: boolean; from: string; to: string };

export function seasonFor(today: string): Season {
  return { waiting: today < SEASON_START, from: SEASON_START, to: SEASON_END };
}

export const inSeason = (day: string) => day >= SEASON_START && day <= SEASON_END;

/** Today and yesterday can be written, inside the year. */
export const editableDays = (today: string): string[] => [today, addDays(today, -1)].filter(inSeason);

/** The latest day that has a board: today, held inside the year. */
export const latestDay = (today: string): string => (today < SEASON_START ? SEASON_START : today > SEASON_END ? SEASON_END : today);

/** The last day to show when the member furthest ahead is at `latest`. */
export const lastShown = (s: Season, latest: string) => (latest < s.from ? s.from : latest > s.to ? s.to : latest);
export const monthEnd = (month: string) => addDays(`${addDays(`${month.slice(0, 7)}-01`, 32).slice(0, 7)}-01`, -1);

/** The camp a day belongs to, and the day that camp closes. */
export const campMonth = (day: string) => (day.slice(0, 7) > LAST_CAMP ? LAST_CAMP : day.slice(0, 7));
export const campEnd = (month: string) => (month.slice(0, 7) === LAST_CAMP ? SEASON_END : monthEnd(month));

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
