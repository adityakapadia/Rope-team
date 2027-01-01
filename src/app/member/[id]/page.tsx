import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { DayGrid } from "@/components/DayGrid";
import { PeriodPick } from "@/components/Period";
import { Averages, Jump, Scope, SleepBars } from "@/components/Analysis";
import { Clocks, Goals, Late, NextStep, REMIND, Sandhya, Trend, Weekdays } from "@/components/ReportParts";
import { SleepChart } from "@/components/SleepChart";
import { query } from "@/lib/db";
import { CAMP_GROUP, streaks } from "@/lib/insights";
import { shortTime } from "@/lib/i18n";
import { getT } from "@/lib/lang";
import { requireFilled } from "@/lib/morning";
import { averageSleep, byNine, change, parts, periodOf, report, sandhyaDue, slots } from "@/lib/report";
import { isFull } from "@/lib/rules";
import { latestDay, monthsOf, seasonFor } from "@/lib/season";
import { entriesOf, examDays, examsLeftOut, reportRows } from "@/lib/store";
import { sleepColor } from "@/lib/sleep";
import { nowIn } from "@/lib/time";

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string; back?: string }> }) {
  const me = await requireFilled();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id >= 2 ** 31) notFound();
  const [who] = await query<{ name: string; tz: string; target_sleep: number }>("SELECT name, tz, target_sleep FROM members WHERE id = $1 AND active AND password_hash IS NOT NULL", [id]);
  if (!who) notFound();

  const t = await getT();
  const { today } = nowIn(who.tz); // their own calendar
  const season = seasonFor(today), last = latestDay(today);
  const period = periodOf(await searchParams, last, season);
  const [all, saved, team, exams, left] = await Promise.all([reportRows(season.from, season.to, id), entriesOf(id, season.from, season.to), reportRows(period.from, period.to), examDays(id), examsLeftOut(period.from, period.to, id)]);
  const off = new Set(exams), filled = saved.filter((e) => !off.has(e.day));
  const within = (from: string, to: string) => all.filter((r) => r.date >= from && r.date <= to);
  const rows = within(period.from, period.to);
  const r = report(rows), delta = period.before && change(r, report(within(...period.before)));
  const entries = rows.flatMap((x) => (x.entry ? [x.entry] : []));
  const due = new Set(sandhyaDue(rows).map((e) => e.day));
  const run = streaks(filled, last, off);
  const prays = entries.some((e) => e.sandhya_required); // no Sandhya column for someone never asked
  const byMonth = period.kind === "year";
  const days = Math.round((Date.parse(period.to) - Date.parse(period.from)) / 86_400_000) + 1;
  const at = (day: string) => Math.round((Date.parse(day) - Date.parse(period.from)) / 86_400_000) + 1;

  return (
    <Shell me={me}>
      <h1 className="title">{id === me.id ? t.nav.report : who.name}</h1>
      <Scope me={me.id} on={id === me.id ? "me" : "other"} period={period} />
      <PeriodPick path={`/member/${id}`} period={period} />
      <p className="run"><b>{run.current}</b> {t.me.run(run.current)} <small>{t.me.best(run.best)}{who.tz !== me.tz && ` · ${t.zones[who.tz]}`}</small></p>
      {left > 0 && <p className="note">{t.exam.left(left)}</p>}
      {!r.filled ? <p className="note">{t.report.empty}</p> : (
        <>
          <Jump sandhya={r.sandhyaBy.of > 0} />
          <Averages r={r} delta={delta} before={t.report.before(period.kind, period.before?.[0] ?? "")} team={report(team)} />
          <NextStep r={r} group={false} goal={CAMP_GROUP} remind={who.target_sleep - REMIND} />
          <SleepBars r={r} note={byMonth ? t.analysis.myMonths : t.analysis.myNights} bars={slots(rows, period.kind).map(({ key, rows: xs }) => {
            const min = averageSleep(xs, byMonth ? 3 : 1);
            return { key, label: byMonth ? t.monthShort(key) : String(Number(key.slice(8))), min, text: `${byMonth ? t.month(key) : t.day(key)}: ${min === null ? t.analysis.none : t.duration(Math.round(min))}` };
          })} />
          {!byMonth && <SleepChart from={period.from} days={days} entries={entries.map((e) => ({ day: at(e.day), label: t.day(e.day), sleep: e.sleep_min, wake: e.wake_min, slept: e.slept_min }))} />}
          <Goals r={r} />
          <Sandhya r={r} marks={byMonth ? undefined : rows.map((x) => ({ day: x.date, ok: due.has(x.date) ? byNine(x.entry!) : null, text: `${t.day(x.date)}: ${x.entry ? (x.entry.sandhya_min === null ? t.no : t.time(x.entry.sandhya_min)) : t.board.notFilled}` }))} />
          <div id="patterns">
            <Clocks r={r} />
            <Weekdays nights={r.nights} hardest={r.hardest} shift={r.weekendShift} />
            <Late r={r} />
            {period.kind !== "week" && <Trend parts={parts(rows, byMonth ? "month" : "week")} by={byMonth ? "month" : "week"} />}
          </div>
          {!byMonth && (
            <details>
              <summary>{t.me.table}</summary>
              <table>
                <thead><tr><th>{t.me.day}</th><th>{t.board.slept}</th><th>{t.board.woke}</th><th>{t.report.sleepTitle}</th>{prays && <th>{t.board.sandhya}</th>}<th>{t.me.goals}</th></tr></thead>
                <tbody>
                  {[...entries].reverse().map((e) => (
                    <tr key={e.day} className={isFull(e) ? "full" : undefined}>
                      <th scope="row">{t.day(e.day)}{e.by_admin && <small className="by-admin">{t.board.byAdmin}</small>}{e.late_category && <small>{t.reasons[e.late_category]}{e.late_text && `, ${e.late_text}`}</small>}</th>
                      <td>{shortTime(e.sleep_min)}</td><td>{shortTime(e.wake_min)}</td><td><span className="pill" style={{ background: sleepColor(e.slept_min) }}>{t.analysis.clock(e.slept_min)}</span></td>{prays && <td className={due.has(e.day) && !byNine(e) ? "bad" : undefined}>{!e.sandhya_required ? "–" : e.sandhya_min === null ? t.no : shortTime(e.sandhya_min)}</td>}
                      <td>{e.goals_met}/{e.goals_total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          )}
        </>
      )}
      {filled.length > 0 && <><h2 className="sub">{t.me.year}</h2>
        <DayGrid months={monthsOf(season)} cells={filled.map((e) => ({ day: e.day, share: e.goals_met / e.goals_total, text: t.me.dayText(e.day, e.goals_met, e.goals_total) }))} /></>}
      <details><summary>{t.report.how}</summary><p className="note">{t.report.howText}</p></details>
    </Shell>
  );
}
