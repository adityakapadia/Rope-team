// Exam days: which dates can be picked, and how they read back. Pure functions.
import type { Dict } from "./i18n";
import { SEASON_END, SEASON_START } from "./season";
import { addDays, isDay } from "./time";

/**
 * The days a member can add or take back on `today`: from yesterday to the end of the year.
 * Anything earlier is final, so a bad week cannot be turned into an exam week afterwards.
 */
export function examWindow(today: string): { min: string; max: string } | null {
  const yesterday = addDays(today, -1);
  const min = yesterday < SEASON_START ? SEASON_START : yesterday;
  return min <= SEASON_END ? { min, max: SEASON_END } : null;
}

export function checkExam(from: unknown, to: unknown, today: string, t: Dict["errors"]): { from: string; to: string } | { error: string } {
  const open = examWindow(today);
  if (!open) return { error: t.examClosed };
  if (!isDay(from) || !isDay(to)) return { error: t.examDates };
  if (to < from) return { error: t.examOrder };
  if (from < open.min) return { error: t.examPast };
  if (to > open.max) return { error: t.examLate };
  return { from, to };
}

export type Span = { from: string; to: string; days: number };

/** Sorted days as unbroken stretches. */
export function spans(days: string[]): Span[] {
  const out: Span[] = [];
  for (const d of days) {
    const last = out[out.length - 1];
    if (last && addDays(last.to, 1) === d) { last.to = d; last.days++; }
    else out.push({ from: d, to: d, days: 1 });
  }
  return out;
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
