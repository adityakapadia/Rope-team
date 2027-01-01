import type { Dict } from "./i18n";
import { addDays, parseBedtime, parseClock } from "./time";

export const LATE_AFTER = 0; // Midnight. Asleep at exactly 12:00 is not late.
// One-tap times. The group decided to be asleep by 12:00 AM and up between 6:00 and 7:30 AM.
export const SLEEP_TIMES = [0, -15, -30, -45];
export const MORE_SLEEP = [-150, -120, -105, -90, -75, -60, 15, 30, 45, 60, 90, 120];
export const WAKE_TIMES = [360, 375, 390, 405, 420, 435, 450];
export const MORE_WAKE = [240, 270, 300, 315, 330, 345, 465, 480, 495, 510, 540, 570];
/** The next four quarter hours after waking. */
export const sandhyaTimes = (wake: number) => { const first = Math.floor(wake / 15) * 15 + 15; return [0, 15, 30, 45].map((m) => first + m); };
// Before this hour the night is not over, so nobody is asked about it yet.
export const ASK_FROM = 180;
// From this long before their own bedtime goal, members can tell the team the night will be late.
export const NOTE_AHEAD = 180;
// In the reports, a Sandhya after 9:00 AM, or none by then, is red. It still counts as done.
export const SANDHYA_BY = 540;

const MAX_SLEEP = 16 * 60;

export const REASONS = ["work", "travel", "family", "health", "phone", "other", "private"] as const;
export type Reason = (typeof REASONS)[number];

export type Entry = {
  day: string;
  sleep_min: number;
  wake_min: number;
  sandhya_min: number | null;
  late_category: Reason | null;
  late_text: string | null;
  target_sleep: number;
  target_wake: number;
  sandhya_required: boolean;
  goals_met: number;
  goals_total: number;
  slept_min: number;
  by_admin?: boolean; // filled or changed by an admin, and the team is told
};
export type LateNote = { category: Reason; words: string | null };
export type EntryValues = Pick<Entry, "sleep_min" | "wake_min" | "sandhya_min" | "late_category" | "late_text">;
export type Errors = Record<string, string>;

/** A reason and its words. "private" means nothing more is stored, even if text was typed before switching. */
export function checkReason(reason: unknown, words: unknown, t: Dict["errors"]): LateNote | { error: string } {
  const category = REASONS.find((r) => r === reason);
  if (!category) return { error: t.reasonPick };
  const text = category !== "private" && typeof words === "string" && words.trim() ? words.trim() : null;
  if (category === "other" && !text) return { error: t.reasonWrite };
  if (text && text.length > 200) return { error: t.reasonLong };
  return { category, words: text };
}

/** The morning after the night that can be announced right now, or null when it is too early. */
export function noteDay(now: { today: string; minutes: number }, targetSleep: number): string | null {
  if (now.minutes < ASK_FROM) return now.today;
  return now.minutes - 1440 >= targetSleep - NOTE_AHEAD ? addDays(now.today, 1) : null;
}

export function checkEntry(
  raw: { sleep: unknown; wake: unknown; sandhyaDone: unknown; sandhya: unknown; reason: unknown; reasonText: unknown },
  day: string,
  now: { today: string; minutes: number },
  t: Dict["errors"],
): { values: EntryValues } | { errors: Errors } {
  const errors: Errors = {};
  const sleep = parseBedtime(raw.sleep);
  // A phone's clock can run a few minutes ahead of the server's, so "now" is not refused for that.
  const settle = (m: number | null) => (m !== null && day === now.today && m > now.minutes && m <= now.minutes + 5 ? now.minutes : m);
  const wake = settle(parseClock(raw.wake));
  // A clock time on `day` that has not happened yet.
  const future = (m: number) => day === now.today && m > now.minutes;

  if (sleep === null) errors.sleep = raw.sleep ? t.sleepRange : t.sleepEmpty;
  if (wake === null) errors.wake = t.wakeEmpty;
  else if (wake >= 1080) errors.wake = t.wakeRange;
  else if (future(wake)) errors.wake = t.future(now.minutes);
  else if (sleep !== null && sleep >= wake) errors.wake = t.wakeBeforeSleep;
  else if (sleep !== null && wake - sleep > MAX_SLEEP) errors.wake = t.tooLong;

  let sandhya: number | null = null;
  if (raw.sandhyaDone === "yes") {
    sandhya = settle(parseClock(raw.sandhya));
    if (sandhya === null) errors.sandhya = t.sandhyaEmpty;
    else if (future(sandhya)) errors.sandhya = t.future(now.minutes);
    else if (wake !== null && sandhya < wake) errors.sandhya = t.sandhyaBeforeWake(wake);
  } else if (raw.sandhyaDone !== "no") errors.sandhya = t.sandhyaPick;

  let category: Reason | null = null;
  let text: string | null = null;
  if (sleep !== null && sleep > LATE_AFTER) {
    const why = checkReason(raw.reason, raw.reasonText, t);
    if ("error" in why) errors.reason = why.error;
    else { category = why.category; text = why.words; }
  }

  if (Object.keys(errors).length) return { errors };
  return { values: { sleep_min: sleep!, wake_min: wake!, sandhya_min: sandhya, late_category: category, late_text: text } };
}

export function checkTargets(sleepRaw: unknown, wakeRaw: unknown, t: Dict["errors"]): { sleep: number; wake: number } | { error: string } {
  const sleep = parseBedtime(sleepRaw);
  const wake = parseClock(wakeRaw);
  if (sleep === null || sleep < -300 || sleep > 120) return { error: t.targetSleep };
  if (wake === null || wake < 180 || wake > 600) return { error: t.targetWake };
  return { sleep, wake };
}

export const isFull = (e: Entry) => e.goals_met === e.goals_total;
