import { PeriodPick } from "@/components/Period";
import { Averages, Everyone, HeatMap, Jump, Scope, SleepBars } from "@/components/Analysis";
import { Clocks, Goals, Late, NextStep, REMIND, Sandhya, Trend, Weekdays, five, percent } from "@/components/ReportParts";
import { Shell } from "@/components/Shell";
import { CAMP_GROUP } from "@/lib/insights";
import { getT } from "@/lib/lang";
import { requireFilled } from "@/lib/morning";
import { averageSleep, change, parts, periodOf, report, slots } from "@/lib/report";
import { LATE_AFTER } from "@/lib/rules";
import { lastShown, seasonFor } from "@/lib/season";
import { board, examsLeftOut, groupToday, reportRows } from "@/lib/store";
import { nowIn } from "@/lib/time";

export default async function GroupReport({ searchParams }: { searchParams: Promise<{ p?: string; back?: string }> }) {
  const me = await requireFilled();
  const t = await getT();
  const { today } = nowIn(me.tz);
  const season = seasonFor(today), last = lastShown(season, (await groupToday()).latest);
  const period = periodOf(await searchParams, last, season);
  const start = period.before?.[0] ?? period.from;
  const [all, people, left] = await Promise.all([reportRows(start, period.to), board(last, season, me.id), examsLeftOut(period.from, period.to)]);
  const rows = all.filter((r) => r.date >= period.from);
  const r = report(rows);
  const delta = period.before && change(r, report(all.filter((x) => x.date <= period.before![1])));
  const members = people.map((p) => ({ ...p, r: report(rows.filter((x) => x.member_id === p.id)) })).sort((a, b) => a.name.localeCompare(b.name, "hi"));
  const byMonth = period.kind === "year", cuts = slots(rows, period.kind);
  const label = (key: string) => (byMonth ? t.monthShort(key) : String(Number(key.slice(8))));
  const bar = (key: string, min: number | null) => ({ key, label: label(key), min, text: `${byMonth ? t.month(key) : t.day(key)}: ${min === null ? t.analysis.none : t.duration(Math.round(min))}` });
  const span = t.report.span(period.from, period.to), top = r.misses[0];

  return (
    <Shell me={me}>
      <h1 className="title">{t.nav.report}</h1>
      <Scope me={me.id} on="team" period={period} />
      <PeriodPick path="/report" period={period} />
      {left > 0 && <p className="note">{t.exam.left(left, true)}</p>}
      {!r.filled ? <p className="note">{t.report.empty}</p> : (
        <>
          <Jump people sandhya={r.sandhyaBy.of > 0} />
          <Averages r={r} delta={delta} before={t.report.before(period.kind, period.before?.[0] ?? "")} />
          <NextStep r={r} group goal={CAMP_GROUP} remind={LATE_AFTER - REMIND} />
          <SleepBars r={r} note={byMonth ? t.analysis.teamMonths : t.analysis.teamNights} bars={cuts.map(({ key, rows: xs }) => bar(key, averageSleep(xs, 3)))} />
          <Everyone people={members} team={r} me={me.id} period={period} />
          <HeatMap labels={cuts.map((c) => label(c.key))} rows={members.map((m) => ({ id: m.id, name: m.name, cells: cuts.map(({ key, rows: xs }) => bar(key, averageSleep(xs.filter((x) => x.member_id === m.id), byMonth ? 3 : 1))) }))} />
          <Goals r={r} />
          <Sandhya r={r} />
          <div id="patterns">
            <Clocks r={r} />
            <Weekdays nights={r.nights} hardest={r.hardest} shift={r.weekendShift} />
            <Late r={r} />
            {period.kind !== "week" && <Trend parts={parts(rows, byMonth ? "month" : "week")} by={byMonth ? "month" : "week"} />}
          </div>
          <a className="btn quiet wide" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(t.report.shareText(span, percent(r.goals), r.sleep === null ? "" : t.duration(five(r.sleep)), top ? t.report.plan[top.kind](LATE_AFTER - REMIND) : t.report.none))}`}>{t.report.share}</a>
        </>
      )}
      <details><summary>{t.report.how}</summary><p className="note">{t.report.howText}</p></details>
    </Shell>
  );
}
