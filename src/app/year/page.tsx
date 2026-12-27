import { CampBar } from "@/components/CampBar";
import { DayGrid } from "@/components/DayGrid";
import { Shell } from "@/components/Shell";
import { CAMP_EACH, CAMP_GROUP, camps } from "@/lib/insights";
import { getT } from "@/lib/lang";
import { requireFilled } from "@/lib/morning";
import { lastShown, monthEnd, monthsOf, openFrom, seasonFor } from "@/lib/season";
import { groupDays, groupToday, monthShares } from "@/lib/store";
import { nowIn } from "@/lib/time";

export default async function Year() {
  const me = await requireFilled();
  const t = await getT();
  const { today } = nowIn(me.tz);
  const season = seasonFor(today);
  const { earliest, latest } = await groupToday();
  const until = lastShown(season, latest);
  const [days, shares] = await Promise.all([groupDays(season.from, until), monthShares(season.from, until)]);
  const byMonth = camps(shares);
  const months = monthsOf(season);
  return (
    <Shell me={me}>
      <h1 className="title">{season.trial ? t.year.trialTitle : t.year.title}</h1>
      <DayGrid links months={months} cells={days.map((d) => ({ day: d.day, share: d.filled ? d.full / d.members : null, text: t.year.day(d.day, d.members, d.filled, d.full) }))} />
      <p className="legend">{t.year.legend}</p>
      <h2 className="sub">{season.trial ? t.year.trial : t.year.camps}</h2>
      <p className="note">{t.year.rule(CAMP_GROUP, CAMP_EACH)}</p>
      <ol className="camps">
        {months.map((m) => {
          const camp = byMonth.get(m);
          // Still open while anyone, in any place, can edit one of its days.
          const running = openFrom(earliest) <= monthEnd(m);
          return (
            <li key={m} className={camp?.reached && !running ? "won" : camp ? undefined : "ahead"}>
              <h3>{t.month(m)}<span>{!camp ? "" : running ? t.year.running : camp.reached ? t.year.reached : t.year.missed}</span></h3>
              {camp && <CampBar camp={camp} />}
            </li>
          );
        })}
      </ol>
    </Shell>
  );
}
