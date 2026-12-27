// How long a night was, as a word and as a colour. The group's rule: 7 hours is best, 6 to 8 is fine.
export const SLEEP_LOW = 360, SLEEP_IDEAL = 420, SLEEP_HIGH = 480;
export type Zone = "short" | "good" | "long";
export const sleepZone = (min: number): Zone => (min < SLEEP_LOW ? "short" : min > SLEEP_HIGH ? "long" : "good");

// The colour moves away from green on both sides of 7 hours, to red for short nights and violet for long ones.
export const SLEEP_COLORS: [minutes: number, color: string][] = [[300, "#e4574a"], [SLEEP_LOW, "#ecb950"], [SLEEP_IDEAL, "#3fae78"], [SLEEP_HIGH, "#62bdf0"], [540, "#7d72e2"]];
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function sleepColor(min: number): string {
  const at = Math.min(540, Math.max(300, min));
  const i = Math.max(1, SLEEP_COLORS.findIndex(([m]) => at <= m));
  const [from, a] = SLEEP_COLORS[i - 1]!, [to, b] = SLEEP_COLORS[i]!, part = (at - from) / (to - from), end = rgb(b);
  return `rgb(${rgb(a).map((v, k) => Math.round(v + (end[k]! - v) * part)).join(" ")})`;
}

// The scale under the average runs from 4 to 10 hours.
const FROM = 240, TO = 600;
export const onScale = (min: number) => (100 * (Math.min(TO, Math.max(FROM, min)) - FROM)) / (TO - FROM);
export const SCALE = `linear-gradient(90deg, ${SLEEP_COLORS.map(([m, c]) => `${c} ${onScale(m).toFixed(1)}%`).join(", ")})`;
