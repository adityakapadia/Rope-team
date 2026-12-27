import type { ReactNode } from "react";
import { getT } from "@/lib/lang";
import { shortTime } from "@/lib/i18n";
import { CAMP_EACH, CAMP_GROUP } from "@/lib/insights";
import { BED_STEPS, goalsShort, toneOf, type Night, type Part, type Report, type Share } from "@/lib/report";
import { LATE_AFTER } from "@/lib/rules";

// Rounded down, so 94.6% never reads as the 95% it has not reached.
export const percent = (s: Share) => (s.of ? Math.floor((100 * s.met) / s.of) : 0);
export const five = (m: number) => Math.round(m / 5) * 5;

/** One labelled bar: the words carry the number, the bar only helps the eye. */
export function Bar({ label, note, value, share, tone }: { label: ReactNode; note?: string; value: string; share: number; tone: "good" | "calm" | "miss" }) {
  return (
    <li>
      <span>{label}{note && <small>{note}</small>}</span><b>{value}</b>
      <div className={`bar-track ${tone}`} aria-hidden="true"><span style={{ width: `${Math.min(100, share * 100)}%` }} /></div>
    </li>
  );
}

/** Half an hour before the bedtime: when the plan for the evening starts. */
export const REMIND = 30;

/** One thing to do next, taken from where most goals were missed. */
export async function NextStep({ r, group, goal, remind }: { r: Report; group: boolean; goal: number; remind: number }) {
  const t = await getT();
  const top = r.misses[0];
  return (
    <section className="plan">
      <h3>{t.report.next}</h3>
      {group && <p>{goalsShort(r.goals, goal) ? t.report.short(goalsShort(r.goals, goal), goal) : t.report.reached(goal)}</p>}
      <p>{top ? t.report.top(top.kind, top.count, r.misses.reduce((n, m) => n + m.count, 0), group) : t.report.none}</p>
      {top && <p><b>{t.report.plan[top.kind](remind)}</b></p>}
    </section>
  );
}

export async function Goals({ r }: { r: Report }) {
  const t = await getT();
  const rows: [string, Share][] = [[t.report.sleepGoal, r.sleepGoal], [t.report.wakeGoal, r.wakeGoal], [t.board.sandhya, r.sandhyaGoal], [t.me.fullDays, r.full]];
  return (
    <section id="goals">
      <h2 className="sub">{t.report.goals}</h2>
      <ul className="bars">{rows.filter(([, s]) => s.of > 0).map(([label, s]) => <Bar key={label} label={label} note={t.report.missed(s.met, s.of)} value={`${percent(s)}%`} share={s.met / s.of} tone={toneOf(s)} />)}</ul>
      {r.days > r.filled && <p className="note">{t.report.unfilled(r.days - r.filled, r.days)}</p>}
      <p className="legend">{t.report.tones(CAMP_GROUP, CAMP_EACH)}{r.sandhyaGoal.of > 0 && r.sandhyaGoal.of < r.filled && ` ${t.report.sandhyaNote}`}</p>
    </section>
  );
}

function Columns({ counts, labels, over }: { counts: number[]; labels: string[]; over: (i: number) => boolean }) {
  const most = Math.max(...counts);
  return (
    <ol className="columns" style={{ gridTemplateColumns: `repeat(${counts.length}, 1fr)` }}>
      {counts.map((n, i) => <li key={i} className={over(i) ? "over" : undefined}><b>{n || ""}</b><i style={{ height: `${most ? (n / most) * 110 : 0}px` }} /><span>{labels[i]}</span></li>)}
    </ol>
  );
}

/** When Sandhya was done. Red: after 9:00, or not at all by then. `marks` shows each day of a member's period. */
export async function Sandhya({ r, marks }: { r: Report; marks?: { day: string; ok: boolean | null; text: string }[] }) {
  const t = await getT();
  const { met, of } = r.sandhyaBy;
  if (!of) return null;
  return (
    <section id="sandhya">
      <h2 className="sub">{t.report.sandhyaTitle}</h2>
      <p className="note">{t.report.sandhyaBy(met, of)}{met < of && <> <b className="bad">{t.report.sandhyaRed(of - met)}</b></>}</p>
      {marks && <ol className="marks">{marks.map((m) => <li key={m.day} className={m.ok === null ? undefined : m.ok ? "ok" : "bad"} aria-label={m.text} title={m.text}>{Number(m.day.slice(8))}</li>)}</ol>}
      <Columns counts={r.sandhyas} labels={t.report.sandhyas} over={(i) => i > 3} />
      <p className="legend">{t.report.sandhyaLegend}</p>
    </section>
  );
}

/** How many nights began, and how many mornings, in each half hour. */
export async function Clocks({ r }: { r: Report }) {
  const t = await getT();
  if (r.filled < 10) return null;
  return (
    <section>
      <h2 className="sub">{t.report.bedtimes}</h2>
      <Columns counts={r.bedtimes} labels={t.report.beds} over={(i) => (BED_STEPS[i - 1] ?? -Infinity) > LATE_AFTER} />
      <p className="legend">{t.report.bedtimesNote}</p>
      <h2 className="sub">{t.report.wakeups}</h2>
      <Columns counts={r.wakeups} labels={t.report.wakes} over={() => false} />
      <p className="legend">{t.report.wakeupsNote}</p>
    </section>
  );
}

export async function Weekdays({ nights, hardest, shift }: { nights: Night[]; hardest: Night | null; shift: number | null }) {
  const t = await getT();
  if (!nights.length) return null;
  return (
    <section>
      <h2 className="sub">{t.report.weekdays}</h2>
      {hardest && <p className="note">{t.report.hardest(hardest.night, hardest.onTime, hardest.nights)}</p>}
      <ul className="bars">{nights.map((n) => <Bar key={n.night} label={t.nights[n.night]} note={t.report.weekdayLine(n.onTime, n.nights, shortTime(five(n.bed)))} value={`${percent({ met: n.onTime, of: n.nights })}%`} share={n.onTime / n.nights} tone={n === hardest ? "miss" : "calm"} />)}</ul>
      <p className="legend">{t.report.weekdaysNote}</p>
      {shift !== null && <p className="note">{t.report.weekend}: <b>{Math.abs(shift) < 15 ? t.report.same : t.report.shift(five(shift))}</b>{Math.abs(shift) >= 60 && `. ${t.report.weekendBig}`}</p>}
    </section>
  );
}

export async function Late({ r }: { r: Report }) {
  const t = await getT();
  if (!r.late) return null;
  const line = (n: number, of: number) => t.report.of(n, of);
  return (
    <section>
      <h2 className="sub">{t.report.lateTitle}</h2>
      <p className="note">{t.report.lateCount(r.late, r.filled)}</p>
      <ul className="bars">{r.reasons.map((x) => <Bar key={x.reason} label={t.reasons[x.reason]} value={String(x.count)} share={x.count / r.late} tone="calm" />)}</ul>
      {r.after && (
        <table>
          <caption>{t.report.after}</caption>
          <thead><tr><th /><th>{t.report.afterLate}</th><th>{t.report.afterOther}</th></tr></thead>
          <tbody>
            <tr><th scope="row">{t.report.wakeGoal}</th><td>{line(r.after.late.wake, r.after.late.n)}</td><td>{line(r.after.other.wake, r.after.other.n)}</td></tr>
            {r.after.late.asked + r.after.other.asked > 0 && <tr><th scope="row">{t.board.sandhya}</th>{[r.after.late, r.after.other].map((m, i) => <td key={i}>{m.asked ? line(m.sandhya, m.asked) : "–"}</td>)}</tr>}
          </tbody>
        </table>
      )}
    </section>
  );
}

export async function Trend({ parts, by }: { parts: Part[]; by: "week" | "month" }) {
  const t = await getT();
  if (parts.length < 2) return null;
  return (
    <section>
      <h2 className="sub">{by === "month" ? t.report.byMonth : t.report.byWeek}</h2>
      <ul className="bars">{parts.map((p) => <Bar key={p.from} label={by === "month" ? t.month(p.from) : t.report.weekOf(p.from)} note={p.sleep !== null ? t.report.sleepLine(t.duration(five(p.sleep))) : undefined} value={`${percent(p.goals)}%`} share={p.goals.met / p.goals.of} tone={toneOf(p.goals)} />)}</ul>
    </section>
  );
}
