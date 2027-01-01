import Link from "next/link";
import { CampBar } from "@/components/CampBar";
import { CheckIn } from "@/components/CheckIn";
import { Cheer } from "@/components/Cheer";
import { Knot } from "@/components/Knot";
import { LangToggle } from "@/components/Lang";
import { LateNote } from "@/components/LateNote";
import { SandhyaNow } from "@/components/SandhyaNow";
import { Shell } from "@/components/Shell";
import { Summit } from "@/components/Summit";
import { requireMember } from "@/lib/auth";
import { camps } from "@/lib/insights";
import { getT } from "@/lib/lang";
import { mustFill } from "@/lib/morning";
import { isFull, noteDay } from "@/lib/rules";
import { SEASON_DAYS, SEASON_START, campEnd, campMonth, dayNumber, editableDays, inSeason, lastShown, latestDay, openFrom, seasonFor } from "@/lib/season";
import { board, entriesOf, examDays, groupToday, monthShares, noteOf } from "@/lib/store";
import { INDIA, addDays, isDay, nowIn } from "@/lib/time";

export default async function Board({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const me = await requireMember();
  const t = await getT();
  const { today, minutes } = nowIn(me.tz);
  const season = seasonFor(today);
  const last = latestDay(today), before = addDays(today, -1);
  const [{ day: asked }, asking, { earliest, latest }, exams] = await Promise.all([searchParams, mustFill(me), groupToday(), examDays(me.id)]);
  const off = new Set(exams), examToday = off.has(today);
  const until = lastShown(season, latest); // someone further east may already be in tomorrow
  const day = !asking && isDay(asked) && asked >= season.from && asked <= until ? asked : last;
  // The running month's camp, and until the 7th the one just decided.
  const month = campMonth(last), monthBefore = addDays(`${month}-01`, -1);
  const from = monthBefore >= season.from ? `${monthBefore.slice(0, 7)}-01` : season.from;
  const canMiss = day === last && me.joined_on <= before && editableDays(today).includes(before) && !off.has(before);
  // In the evening a member can say that tonight will be late; in the morning that reason is already filled in.
  const tonight = noteDay({ today, minutes }, me.target_sleep), noteFor = asking ? today : tonight && inSeason(tonight) && !off.has(tonight) ? tonight : null;
  const [rows, shares, yesterday, note] = await Promise.all([board(day, season, me.id), monthShares(from, until), canMiss ? entriesOf(me.id, before, before) : null, noteFor ? noteOf(me.id, noteFor) : null]);
  const byMonth = camps(shares);
  const camp = byMonth.get(month);
  const decided = today > season.to ? season.to : Number(last.slice(8)) <= 7 ? monthBefore : "";
  const wonMonth = decided && campMonth(decided);
  const won = wonMonth && openFrom(earliest) > campEnd(wonMonth) && byMonth.get(wonMonth)?.reached;
  rows.sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id)); // yourself first, then joining order
  const counted = rows.filter((r) => !r.exam); // exam days are left out of the day's numbers
  const filled = counted.filter((r) => r.entry).length;
  const begun = counted.filter((r) => r.entry || nowIn(r.tz).today >= day).length; // not yet asked: those whose day has not begun
  const full = counted.filter((r) => r.entry && isFull(r.entry)).length;
  const average = rows.length ? rows.reduce((s, r) => s + r.climbed, 0) / rows.length : 0;
  // Each member's year is shorter by their exam days, so the climb is measured against their own.
  const height = rows.length ? rows.reduce((s, r) => s + r.climbed / Math.max(1, SEASON_DAYS - r.off), 0) / rows.length : 0;
  const myYear = SEASON_DAYS - exams.filter((d) => d >= season.from && d <= season.to).length;
  const myDay = dayNumber(last) - exams.filter((d) => d >= season.from && d <= last).length;
  const mine = rows.find((r) => r.id === me.id)?.entry;
  const open = day === today && editableDays(today).includes(today);

  return (
    <Shell me={me} bare={asking}>
      <header className={asking ? "hero asking" : "hero"}>
        <Summit progress={height} minutes={minutes} lights={rows.map((r) => !!r.entry)} />
        <LangToggle />
        <div className="hero-text">
          <p>{asking ? `${t.weekday(today)}, ${t.day(today)}` : season.waiting ? t.board.starts(SEASON_START) : examToday ? t.exam.header(myYear) : t.board.dayOf(myDay, myYear)}</p>
          <h1>{asking ? t.ask.hello(me.name, minutes) : t.motto}</h1>
        </div>
        {!asking && <p className="climb"><b>{average.toFixed(1)}</b> {t.board.climbed} <span>{t.board.average}</span><small>{t.board.lights}</small></p>}
      </header>

      {open && <CheckIn key={today} day={today} today={today} nowMinutes={minutes} renderedAt={Date.now()} saved={!asking} sandhyaRequired={me.sandhya_required} note={note}
        goals={{ sleep: me.target_sleep, wake: me.target_wake }} />}
      {asking && <p className="legend"><Link href="/exam">{t.exam.ask}</Link></p>}
      {asking && me.tz !== INDIA && <p className="legend">{t.ask.clock(t.zones[me.tz]!, minutes)} <Link href="/profile">{t.board.change}</Link></p>}

      {!asking && <>
        {won && <Link className="won-note" href="/year"><b>{t.board.wonTitle(wonMonth)}</b> {t.board.wonText}</Link>}

        {season.waiting && <p className="note">{t.board.startNote(addDays(SEASON_START, -1), SEASON_START)}</p>}

        {!season.waiting && <div className="daybar">
          {day > season.from ? <Link href={`/?day=${addDays(day, -1)}`} aria-label={t.prevDay}>‹</Link> : <i />}
          <h2>{day === today ? t.today : t.weekday(day)}, {t.day(day)}</h2>
          {day < until ? <Link href={`/?day=${addDays(day, 1)}`} aria-label={t.nextDay}>›</Link> : <i />}
        </div>}
        {!season.waiting && <p className="count"><b>{filled}</b>{t.board.filled(begun)}<b>{full}</b>{t.board.full}{begun < counted.length && t.board.notBegun(counted.length - begun)}{counted.length < rows.length && t.exam.onExam(rows.length - counted.length)}</p>}
        {examToday && day === today && <p className="exam-today">{t.exam.today}</p>}

        {day === last && noteFor && <LateNote key={noteFor} day={noteFor} note={note} />}
        {open && !mine && <Link className="btn wide" href="/entry">{t.board.fill}</Link>}
        {me.sandhya_required && day === today && mine && mine.sandhya_min === null && <SandhyaNow day={today} />}
        {yesterday?.length === 0 && <p className="missed">{t.board.missed} <Link href={`/entry?day=${before}`}>{t.board.fillMissed}</Link></p>}

        <ol className="rope">
          {rows.map(({ id, name, tz, climbed, exam, exams: coming, cheers, cheered, entry: e, note: late }, i) => {
            const there = nowIn(tz);
            return (
              <li key={id} style={{ animationDelay: `${Math.min(i, 12) * 45}ms` }} className={[id === me.id && "me", late && "told", exam && "exam"].filter(Boolean).join(" ") || undefined}>
                <Knot met={e && !exam ? e.goals_met : null} total={e ? e.goals_total : 3} label={[...new Intl.Segmenter("hi").segment(name)][0]?.segment ?? ""} />
                <div className="climber"><Link href={`/member/${id}`}>
                  <span className="who"><strong>{name}</strong> <small>{t.board.fullDays(climbed)}</small>{tz !== me.tz && <small className="place">{t.zones[tz]}</small>}{exam && <small className="exam-tag">{t.exam.tag}</small>}</span>
                  {coming && <span className="exam-span">{t.exam.dates(coming.from, coming.to)}</span>}
                  {late && <span className="heads-up">{t.note.late}: {t.note.line(late)}</span>}
                  {e ? (
                    <>
                      <span className="facts">
                        <span className={exam ? undefined : e.sleep_min <= e.target_sleep ? "met" : "miss"}><i>{t.board.slept}</i>{t.time(e.sleep_min)}</span>
                        <span className={exam ? undefined : e.wake_min <= e.target_wake ? "met" : "miss"}><i>{t.board.woke}</i>{t.time(e.wake_min)}</span>
                        {e.sandhya_required && <span className={exam ? undefined : e.sandhya_min !== null ? "met" : "miss"}><i>{t.board.sandhya}</i>{e.sandhya_min !== null ? t.time(e.sandhya_min) : t.no}</span>}
                        <span><i>{t.board.sleep}</i>{t.duration(e.slept_min)}</span>
                      </span>
                      {e.by_admin && <span className="by-admin">{t.board.byAdmin}</span>}
                      {e.late_category && <span className="reason">{t.board.lateReason}: {t.reasons[e.late_category]}{e.late_text && `, ${e.late_text}`}</span>}
                    </>
                  ) : <span className="waiting">{season.waiting ? t.board.soon(SEASON_START) : exam ? t.exam.rest : there.today < day ? t.board.there(there.today, there.minutes) : there.today === day ? t.board.notYet : t.board.notFilled}</span>}
                </Link>
                {e && id !== me.id && <Cheer to={id} name={name} day={day} count={cheers} mine={cheered} />}
                {e && id === me.id && editableDays(today).includes(day) && <Link className="cheer" href={`/entry?day=${day}`}>{t.board.change}</Link>}
                {e && id === me.id && cheers > 0 && <span className="got">{t.board.gotCheers(cheers)}</span>}
                </div>
              </li>
            );
          })}
        </ol>
        {!season.waiting && <a className="btn quiet wide" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(t.board.share(day, begun, filled, full))}`}>{day === today ? t.board.shareToday : t.board.shareDay}</a>}
        {camp && <section className="camp"><h2 className="sub">{t.board.camp(month)}</h2><CampBar camp={camp} /></section>}
        <Link className="btn quiet wide" href="/exam">{t.exam.open}</Link>
        <p className="legend">{t.board.legend}{rows.some((r) => r.note) && ` ${t.note.legend}`}</p>
      </>}
    </Shell>
  );
}
