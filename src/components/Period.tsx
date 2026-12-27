import Link from "next/link";
import { getT } from "@/lib/lang";
import type { Kind, Period } from "@/lib/report";

/** 7 days, month or year, with arrows to look further back. */
export async function PeriodPick({ path, period }: { path: string; period: Period }) {
  const t = await getT();
  const { kind, back, from, to } = period;
  const href = (p: Kind, b = 0) => `${path}?p=${p}${b ? `&back=${b}` : ""}`;
  return (
    <>
      <div className="seg" role="group" aria-label={t.report.period}>
        {(["week", "month", "year"] as const).map((k) => <Link key={k} href={href(k)} replace scroll={false} aria-current={k === kind ? "true" : undefined}>{t.report.kinds[k]}</Link>)}
      </div>
      <div className="daybar">
        {period.older ? <Link href={href(kind, back + 1)} replace scroll={false} aria-label={t.report.older}>‹</Link> : <i />}
        <h2>{kind === "month" ? `${t.month(from)} ${from.slice(0, 4)}` : from === to ? t.day(from) : t.report.span(from, to)}</h2>
        {back > 0 ? <Link href={href(kind, back - 1)} replace scroll={false} aria-label={t.report.newer}>›</Link> : <i />}
      </div>
    </>
  );
}
