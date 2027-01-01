import Link from "next/link";
import { redirect } from "next/navigation";
import { EntryForm } from "@/app/entry/EntryForm";
import { Field } from "@/components/fields";
import { Shell } from "@/components/Shell";
import { requireAdmin } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { SEASON_START, inSeason, latestDay } from "@/lib/season";
import { entriesOf, goalsOn, isExam, teammate } from "@/lib/store";
import { isDay, nowIn } from "@/lib/time";

/** An admin fills or corrects one member's day. Dates and times are the member's own. */
export default async function MemberEntry({ searchParams }: { searchParams: Promise<{ member?: string; day?: string }> }) {
  const me = await requireAdmin();
  const t = await getT();
  const asked = await searchParams;
  const id = Number(asked.member);
  const who = Number.isInteger(id) && id > 0 && id < 2 ** 31 ? await teammate(id) : null;
  if (!who) redirect("/admin");
  const { today, minutes } = nowIn(who.tz);
  const started = today >= SEASON_START;
  const day = isDay(asked.day) && inSeason(asked.day) && asked.day <= today ? asked.day : latestDay(today);
  const [entry, goals, exam] = started
    ? await Promise.all([entriesOf(who.id, day, day).then((x) => x[0] ?? null), goalsOn(who.id, day, today), isExam(who.id, day)])
    : [null, null, false];
  return (
    <Shell me={me}>
      <h1 className="title">{t.fill.title(who.name)}</h1>
      {!goals ? <p className="note">{t.fill.soon(SEASON_START)}</p> : (
        <>
          <form className="card" action="/admin/entry">
            <input type="hidden" name="member" value={who.id} />
            <Field label={t.fill.day} hint={t.exam.morning}><input type="date" key={day} name="day" min={SEASON_START} max={latestDay(today)} defaultValue={day} required /></Field>
            <button className="btn quiet wide">{t.fill.show}</button>
          </form>
          <h2 className="sub">{t.weekday(day)}, {t.day(day)}</h2>
          <p className="note">{entry ? (entry.by_admin ? t.fill.already : t.fill.own) : t.fill.none} {t.fill.marked}</p>
          {who.tz !== me.tz && <p className="note">{t.fill.clock(who.name, t.zones[who.tz]!)}</p>}
          {who.joined_on > day && <p className="note">{t.fill.before(who.name)}</p>}
          {exam && <p className="exam-today">{t.fill.exam}</p>}
          <EntryForm key={`${who.id} ${day}`} day={day} today={today} nowMinutes={minutes} renderedAt={Date.now()} entry={entry} sandhyaRequired={goals.sandhya} goals={goals} other={{ id: who.id, name: who.name }} />
        </>
      )}
      <Link className="btn quiet wide" href="/admin">{t.fill.back}</Link>
    </Shell>
  );
}
