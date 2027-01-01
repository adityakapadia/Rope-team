import Link from "next/link";
import { CheckIn } from "@/components/CheckIn";
import { Shell } from "@/components/Shell";
import { requireMember } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { SEASON_START, editableDays, seasonFor } from "@/lib/season";
import { entriesOf, examDays, noteOf } from "@/lib/store";
import { addDays, nowIn } from "@/lib/time";
import { EntryForm } from "./EntryForm";

/** Yesterday's missing entry, or a change to one already saved. Today's first entry is asked on the board itself. */
export default async function EntryPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const me = await requireMember();
  const t = await getT();
  const { today, minutes } = nowIn(me.tz);
  const days = editableDays(today);
  if (seasonFor(today).waiting) return <Shell me={me}><h1 className="title">{t.entry.soonTitle}</h1><p className="note">{t.board.startNote(addDays(SEASON_START, -1), SEASON_START)}</p></Shell>;
  if (!days.length) return <Shell me={me}><h1 className="title">{t.entry.overTitle}</h1><p className="note">{t.entry.over}</p></Shell>;
  const asked = (await searchParams).day;
  const day = asked && days.includes(asked) ? asked : days[0]!;
  const [past, note, exams] = await Promise.all([entriesOf(me.id, days[days.length - 1]!, today), noteOf(me.id, day), examDays(me.id)]);
  const entry = past.find((e) => e.day === day) ?? null;
  const missed = days.find((d) => d !== day && !exams.includes(d) && !past.some((e) => e.day === d));
  const common = { day, today, nowMinutes: minutes, renderedAt: Date.now(), sandhyaRequired: me.sandhya_required, goals: { sleep: entry?.target_sleep ?? me.target_sleep, wake: entry?.target_wake ?? me.target_wake } };
  return (
    <Shell me={me}>
      <h1 className="title">{entry ? t.entry.edit : t.entry.tie}</h1>
      <div className="seg" role="group" aria-label={t.entry.dayGroup}>
        {days.map((d) => <Link key={d} href={`/entry?day=${d}`} replace aria-current={d === day ? "true" : undefined}>{d === today ? t.today : t.yesterday} <small>{t.entry.morning(d)}{d === missed && t.entry.missing}</small></Link>)}
      </div>
      {exams.includes(day) && <p className="exam-today">{t.exam.notCounted}</p>}
      {entry?.by_admin && <p className="note">{t.board.byAdmin}</p>}
      <CheckIn key={day} {...common} saved={!!entry} note={note} then="/" />
      {entry && <EntryForm key={`${day} form`} {...common} entry={entry} />}
    </Shell>
  );
}
