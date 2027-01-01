import Link from "next/link";
import { removeExam, saveExam } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { ExamDates } from "@/components/ExamDates";
import { Shell } from "@/components/Shell";
import { requireMember } from "@/lib/auth";
import { examWindow, spans } from "@/lib/exam";
import { getT } from "@/lib/lang";
import { mustFill } from "@/lib/morning";
import { SEASON_DAYS, seasonFor } from "@/lib/season";
import { examDays, teamExams } from "@/lib/store";
import { nowIn } from "@/lib/time";

/** Open even before the morning's questions, because an exam day is the reason not to answer them. */
export default async function Exam() {
  const me = await requireMember();
  const t = await getT();
  const { today } = nowIn(me.tz);
  const season = seasonFor(today), open = examWindow(today);
  const [days, asking, team] = await Promise.all([examDays(me.id), mustFill(me), teamExams(season.from, season.to)]);
  const off = days.filter((d) => d >= season.from && d <= season.to).length;
  return (
    <Shell me={me} bare={asking}>
      <h1 className="title">{t.exam.open}</h1>
      <p className="note">{t.exam.intro}</p>
      {open ? (
        <ActionForm action={saveExam} submit={t.exam.save}>
          <ExamDates min={open.min} max={open.max} today={today < open.min ? open.min : today} />
          <small>{t.exam.closed}</small>
        </ActionForm>
      ) : <p className="note">{t.exam.over}</p>}
      <h2 className="sub">{t.exam.mine}</h2>
      {off > 0 && <p className="note">{t.exam.total(off, SEASON_DAYS)}</p>}
      {!days.length && <p className="note">{t.exam.none}</p>}
      {spans(days).map((s) => {
        const label = <p><b>{s.from === s.to ? t.day(s.from) : `${t.day(s.from)} – ${t.day(s.to)}`}</b> <small>{t.exam.count(s.days)}</small></p>;
        return open && s.to >= open.min ? (
          <ActionForm key={`${s.from} ${s.to}`} action={removeExam} quiet submit={s.from < open.min ? t.exam.removeRest : t.exam.remove}>
            {label}
            <input type="hidden" name="from" value={s.from} />
            <input type="hidden" name="to" value={s.to} />
          </ActionForm>
        ) : <div key={s.from} className="card">{label}</div>;
      })}
      {/* The team comes after the morning's own entry, here as everywhere. */}
      {!asking && (
        <>
          <h2 className="sub">{t.exam.team}</h2>
          {!team.length ? <p className="note">{t.exam.teamNone}</p> : (
            <ul className="team-exams">
              {team.map((m) => <li key={m.id}><strong>{m.name}</strong>{spans(m.days).map((s) => <span key={s.from}>{t.exam.dates(s.from, s.to)}</span>)}</li>)}
            </ul>
          )}
        </>
      )}
      <Link className="btn quiet wide" href="/">{t.page.back}</Link>
    </Shell>
  );
}
