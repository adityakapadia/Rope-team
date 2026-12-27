import Link from "next/link";
import type { ReactNode } from "react";
import { shortTime } from "@/lib/i18n";
import { CAMP_EACH, CAMP_GROUP } from "@/lib/insights";
import { getT } from "@/lib/lang";
import { steadiness, toneOf, type Period, type Report } from "@/lib/report";
import { SCALE, SLEEP_HIGH, SLEEP_IDEAL, SLEEP_LOW, onScale, sleepColor } from "@/lib/sleep";
import { five, percent } from "./ReportParts";

const ask = (p: Period) => `?p=${p.kind}${p.back ? `&back=${p.back}` : ""}`;

/** One window, two views: my own numbers or the whole team's, for the same period. */
export async function Scope({ me, on, period }: { me: number; on: "me" | "team" | "other"; period: Period }) {
  const t = await getT();
  return (
    <div className="seg scope" role="group" aria-label={t.analysis.scope}>
      <Link href={`/member/${me}${ask(period)}`} aria-current={on === "me" ? "true" : undefined}>{t.nav.me}</Link>
      <Link href={`/report${ask(period)}`} aria-current={on === "team" ? "true" : undefined}>{t.report.team}</Link>
    </div>
  );
}

/** The page is long, so each part is one tap away. */
export async function Jump({ people, sandhya }: { people?: boolean; sandhya: boolean }) {
  const t = await getT();
  const items = [["sleep", t.report.sleepTitle], ...(people ? [["people", t.report.members]] : []), ["goals", t.me.goals], ...(sandhya ? [["sandhya", t.board.sandhya]] : []), ["patterns", t.analysis.patterns]];
  return <nav className="jump" aria-label={t.analysis.jump}>{items.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>;
}

type Delta = { goals: number; sleep: number } | null;

/** Every average at the top. `team` puts the team's number under a member's own. */
export async function Averages({ r, delta, before, team }: { r: Report; delta: Delta; before: string; team?: Report }) {
  const t = await getT();
  const steady = (m: number | null) => (m === null ? null : `${t.report.steady[steadiness(m)]} (±${five(m)} ${t.report.min})`);
  const beside = (value: string | null) => (value === null ? null : `${t.report.team} ${value}`);
  const tiles: [string, string, ...(string | null | false | undefined)[]][] = [
    [t.analysis.goals, `${percent(r.goals)}%`, t.report.count(r.goals.met, r.goals.of), delta && t.report.delta(delta.goals, before), beside(team ? `${percent(team.goals)}%` : null)],
  ];
  if (r.bed !== null) tiles.push(
    [t.report.range68, t.report.of(r.ranges.good, r.filled), t.analysis.outside(r.ranges.short, r.ranges.long)],
    [t.me.avgBed, t.time(five(r.bed)), team && steady(r.bedSpread), beside(team?.bed != null ? t.time(five(team.bed)) : null)],
    [t.me.avgWake, t.time(five(r.wake!)), team && steady(r.wakeSpread), beside(team?.wake != null ? t.time(five(team.wake)) : null)]);
  if (r.sandhya !== null) tiles.push([t.analysis.sandhya, t.time(five(r.sandhya)), t.analysis.afterWaking(t.duration(five(r.sandhyaAfter!))), beside(team?.sandhya != null ? t.time(five(team.sandhya)) : null)]);
  tiles.push([t.report.before1130, t.report.of(r.before1130.met, r.before1130.of)]);
  return (
    <section className="averages">
      {r.sleep === null ? <p className="note">{t.report.few(r.filled, 3)}</p> : (
        <div className="panel">
          <p className="big"><b style={{ color: sleepColor(r.sleep) }}>{t.duration(five(r.sleep))}</b> {t.analysis.avgSleep}
            <small>{[t.analysis.verdict(five(r.sleep)), delta && t.report.sleepDelta(five(delta.sleep)), beside(team?.sleep != null ? t.duration(five(team.sleep)) : null)].filter(Boolean).join(" · ")}</small></p>
          <div className="scale" aria-hidden="true"><div style={{ background: SCALE }} /><i style={{ left: `${onScale(r.sleep)}%` }} />{[300, SLEEP_LOW, SLEEP_IDEAL, SLEEP_HIGH, 540].map((m) => <span key={m} style={{ left: `${onScale(m)}%` }}>{t.analysis.hours(m / 60)}</span>)}</div>
        </div>
      )}
      <dl className="tiles">{tiles.map(([k, v, ...notes]) => <div key={k}><dt>{k}</dt><dd>{v}</dd>{notes.filter((n): n is string => !!n).map((n) => <small key={n}>{n}</small>)}</div>)}</dl>
    </section>
  );
}

/** How many columns share one label, so labels never touch on a small phone. */
const every = (columns: number) => (columns <= 7 ? 1 : columns <= 12 ? 2 : 7);

export type SleepBar = { key: string; label: string; min: number | null; text: string };

/** One column per night or month. Height is the length of sleep, colour is how far it is from 7 hours. */
export async function SleepBars({ bars, r, note }: { bars: SleepBar[]; r: Report; note: string }) {
  const t = await getT();
  const top = Math.max(600, ...bars.map((b) => b.min ?? 0)), high = (m: number) => `${(100 * m) / top}%`;
  const few = bars.length <= 12;
  const share = (n: number) => `${(100 * n) / Math.max(1, r.filled)}%`;
  return (
    <section id="sleep">
      <h2 className="sub">{t.analysis.sleepTitle}</h2>
      <p className="note">{note}</p>
      <div className={bars.length <= 7 ? "hours few" : few ? "hours twelve" : "hours"}>
        <div className="plot">
          <div className="band" style={{ bottom: high(SLEEP_LOW), height: high(SLEEP_HIGH - SLEEP_LOW) }} aria-hidden="true" />
          <i className="seven" style={{ bottom: high(SLEEP_IDEAL) }} aria-hidden="true" />
          {[SLEEP_LOW, SLEEP_IDEAL, SLEEP_HIGH].map((m) => <span key={m} className="mark" style={{ bottom: high(m) }} aria-hidden="true">{t.analysis.hours(m / 60)}</span>)}
          <ol>{bars.map((b) => <li key={b.key} title={b.text} aria-label={b.text}>{b.min !== null && <>{few && <b>{t.analysis.clock(b.min)}</b>}<i style={{ height: high(b.min), background: sleepColor(b.min) }} /></>}</li>)}</ol>
        </div>
        <ol className="days" aria-hidden="true">{bars.map((b, i) => <li key={b.key}>{i % every(bars.length) === 0 ? b.label : ""}</li>)}</ol>
      </div>
      <div className="split" aria-hidden="true"><i style={{ width: share(r.ranges.short), background: sleepColor(300) }} /><i style={{ width: share(r.ranges.good), background: sleepColor(SLEEP_IDEAL) }} /><i style={{ width: share(r.ranges.long), background: sleepColor(540) }} /></div>
      <p className="legend">{t.analysis.split(r.ranges.short, r.ranges.good, r.ranges.long)}</p>
    </section>
  );
}

export type Person = { id: number; name: string; r: Report };

/** Everyone's averages side by side, the team's own first. */
export async function Everyone({ people, team, me, period }: { people: Person[]; team: Report; me: number; period: Period }) {
  const t = await getT();
  const time = (m: number | null) => (m === null ? "–" : shortTime(five(m)));
  const line = (key: number, name: ReactNode, r: Report, className?: string) => (
    <tr key={key} className={className}>
      <th scope="row">{name}</th>
      <td>{r.sleep === null ? "–" : <span className="pill" style={{ background: sleepColor(r.sleep) }}>{t.analysis.clock(five(r.sleep))}</span>}</td>
      <td>{time(r.bed)}</td><td>{time(r.wake)}</td>
      <td>{time(r.sandhya)}{r.sandhyaBy.met < r.sandhyaBy.of && <small className="bad">{r.sandhyaBy.of - r.sandhyaBy.met}×</small>}</td>
      <td className={r.goals.of ? toneOf(r.goals) : undefined}>{r.goals.of ? `${percent(r.goals)}%` : "–"}</td>
    </tr>
  );
  return (
    <section id="people">
      <h2 className="sub">{t.report.members}</h2>
      <p className="note">{t.analysis.peopleNote}</p>
      <div className="wide-table"><table className="everyone">
        <thead><tr><th>{t.gate.name}</th><th>{t.report.sleepTitle}</th><th>{t.board.slept}</th><th>{t.board.woke}</th><th>{t.board.sandhya}</th><th>{t.me.goals}</th></tr></thead>
        <tbody>
          {line(0, t.analysis.teamAverage, team, "all")}
          {people.map((p) => line(p.id, <Link href={`/member/${p.id}${ask(period)}`}>{p.name}</Link>, p.r, p.id === me ? "own" : undefined))}
        </tbody>
      </table></div>
      <p className="legend">{t.analysis.peopleLegend} {t.report.tones(CAMP_GROUP, CAMP_EACH)}</p>
    </section>
  );
}

/** Members by days (or months), coloured by sleep: one look shows who sleeps too little, and when. */
export async function HeatMap({ rows, labels }: { rows: { id: number; name: string; cells: { key: string; min: number | null; text: string }[] }[]; labels: string[] }) {
  const t = await getT();
  const few = labels.length <= 12, columns = { gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` };
  return (
    <section>
      <h2 className="sub">{t.analysis.map}</h2>
      <p className="note">{t.analysis.mapNote}</p>
      <div className={few ? "heat few" : "heat"}>
        {rows.map((p) => (
          <div key={p.id}><span>{p.name}</span><ol style={columns}>{p.cells.map((c) => <li key={c.key} title={c.text} aria-label={c.text} style={c.min === null ? undefined : { background: sleepColor(c.min) }}>{labels.length <= 7 && c.min !== null ? t.analysis.clock(c.min) : ""}</li>)}</ol></div>
        ))}
        <div className="days" aria-hidden="true"><span /><ol style={columns}>{labels.map((l, i) => <li key={i}>{i % every(labels.length) === 0 ? l : ""}</li>)}</ol></div>
      </div>
      <div className="scale" aria-hidden="true"><div style={{ background: SCALE }} />{[300, SLEEP_LOW, SLEEP_IDEAL, SLEEP_HIGH, 540].map((m) => <span key={m} style={{ left: `${onScale(m)}%` }}>{t.analysis.hours(m / 60)}</span>)}</div>
    </section>
  );
}
