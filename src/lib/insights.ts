import { isFull, type Entry } from "./rules";
import { addDays } from "./time";
import type { MonthShare } from "./store";

/**
 * Full days in a row. A run that ended yesterday is still alive, because today may not be filled yet.
 * `off` are exam days: they are stepped over, as if the calendar did not have them.
 */
export function streaks(entries: Entry[], today: string, off: ReadonlySet<string> = new Set()): { current: number; best: number } {
  const after = (day: string) => { let d = addDays(day, 1); while (off.has(d)) d = addDays(d, 1); return d; };
  let run = 0, best = 0, prev = "";
  for (const e of entries) {
    if (off.has(e.day)) continue;
    // This morning's Sandhya may still be coming, so it does not end the run yet.
    if (e.day === today && e.sandhya_required && e.sandhya_min === null && e.goals_met === e.goals_total - 1) continue;
    run = isFull(e) ? (prev && after(prev) === e.day ? run + 1 : 1) : 0;
    prev = e.day;
    best = Math.max(best, run);
  }
  return { current: prev && after(prev) >= today ? run : 0, best };
}

// The group's monthly camp, in percent. Change the rule here; every page and text follows.
export const CAMP_GROUP = 95;
export const CAMP_EACH = 60;

export type Camp = { month: string; group: number; everyone: boolean; reached: boolean };

export function camps(shares: MonthShare[]): Map<string, Camp> {
  const months = new Map<string, MonthShare[]>();
  for (const s of shares) months.set(s.month, [...(months.get(s.month) ?? []), s]);
  return new Map([...months].map(([month, rows]) => {
    const group = (100 * rows.reduce((n, r) => n + r.met, 0)) / rows.reduce((n, r) => n + r.possible, 0);
    const everyone = rows.every((r) => 100 * r.met >= CAMP_EACH * r.possible);
    return [month, { month, group, everyone, reached: group >= CAMP_GROUP && everyone }];
  }));
}
