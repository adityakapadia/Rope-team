"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { saveEntry, saveMemberEntry, type EntryState } from "@/app/actions";
import { useT } from "@/components/Lang";
import { TimePick } from "@/components/TimePick";
import { guard } from "@/lib/guard";
import { LATE_AFTER, REASONS, SLEEP_TIMES, WAKE_TIMES, sandhyaTimes, type Entry, type Reason } from "@/lib/rules";
import { parseBedtime, parseClock, toClock } from "@/lib/time";

/** `other` is set when an admin fills or corrects someone's day; their clock then decides what "today" and "now" are. */
export function EntryForm({ day, today, nowMinutes, renderedAt, entry, sandhyaRequired, goals, other }: {
  day: string; today: string; nowMinutes: number; renderedAt: number; entry: Entry | null; sandhyaRequired: boolean; goals: { sleep: number; wake: number };
  other?: { id: number; name: string };
}) {
  const t = useT();
  const [state, action, busy] = useActionState<EntryState, FormData>(guard(other ? saveMemberEntry : saveEntry, { errors: { form: t.errors.offline } }), null);
  const [sleep, setSleep] = useState(entry ? toClock(entry.sleep_min) : "");
  const [wake, setWake] = useState(entry ? toClock(entry.wake_min) : "");
  const [done, setDone] = useState(!entry ? "" : entry.sandhya_min === null ? "no" : "yes"); // a new day has to say
  const [sandhya, setSandhya] = useState(entry && entry.sandhya_min !== null ? toClock(entry.sandhya_min) : "");
  const [reason, setReason] = useState<Reason | "">(entry?.late_category ?? "");
  const [reasonText, setReasonText] = useState(entry?.late_text ?? "");
  const [closed, setClosed] = useState(0);

  const saved = state && "saved" in state ? state.saved : null;
  const errors = state && "errors" in state ? state.errors : {};
  const s = parseBedtime(sleep), w = parseClock(wake);
  const late = s !== null && s > LATE_AFTER;
  const isToday = day === today;
  // The page may have been open for a while, so "now" adds the time passed since it was rendered.
  const now = isToday ? () => toClock(nowMinutes + Math.max(0, Math.floor((Date.now() - renderedAt) / 60_000))) : undefined;
  // Never offer a time that has not come yet.
  const past = (xs: number[]) => (isToday ? xs.filter((m) => m <= nowMinutes) : xs);

  useEffect(() => {
    if (!saved) return;
    window.scrollTo({ top: 0 });
    if (saved.full && !saved.exam) navigator.vibrate?.([30, 60, 80]);
  }, [saved]);
  useEffect(() => {
    if (state && "errors" in state) document.querySelector("[role=alert]")?.scrollIntoView({ block: "center" });
  }, [state]);

  if (saved && saved.at !== closed && other) {
    return (
      <section className="tied" role="status">
        <h2>{t.entry.done}</h2>
        <p>{t.fill.saved(other.name, day)}{saved.exam && ` ${t.fill.exam}`}</p>
        <Link className="btn" href={`/?day=${day}`}>{t.entry.seeBoard}</Link>
        <button className="link" type="button" onClick={() => setClosed(saved.at)}>{t.entry.edit}</button>
      </section>
    );
  }
  if (saved && saved.at !== closed) {
    return (
      <section className={`tied ${saved.full && !saved.exam ? "full" : ""}`} role="status">
        <svg viewBox="0 0 200 120" aria-hidden="true">
          <path className="strand" pathLength="1" d="M-10 60 H60 C100 60 128 18 104 14 C76 10 78 104 106 104 C132 104 104 60 140 60 H210" />
        </svg>
        <h2>{saved.full && !saved.exam ? t.entry.doneFull : t.entry.done}</h2>
        <p>{saved.exam ? t.exam.notCounted : saved.full ? t.entry.doneFullText : t.entry.doneText(saved.met, saved.total)}</p>
        <Link className="btn" href={`/?day=${day}`}>{t.entry.seeBoard}</Link>
        <button className="link" type="button" onClick={() => setClosed(saved.at)}>{t.entry.edit}</button>
      </section>
    );
  }

  return (
    <form action={action} className="entry">
      {other && <input type="hidden" name="id" value={other.id} />}
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="today" value={today} />
      <TimePick name="sleep" label={t.entry.sleepQ} goal={t.entry.goal(goals.sleep)} value={sleep} onChange={setSleep} quick={SLEEP_TIMES} error={errors.sleep} />
      {late && (
        <fieldset className="late">
          <legend>{t.entry.whyLate}</legend>
          <input type="hidden" name="reason" value={reason} />
          <div className="chips">
            {REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)}>{t.reasons[r]}</button>)}
          </div>
          {reason === "private" ? <small>{t.entry.privateNote}</small>
            : <input name="reasonText" aria-label={t.entry.ownWords} placeholder={t.entry.ownWordsHint} maxLength={200} value={reasonText} onChange={(e) => setReasonText(e.target.value)} />}
          {errors.reason && <em role="alert">{errors.reason}</em>}
        </fieldset>
      )}
      <TimePick name="wake" label={t.entry.wakeQ} goal={t.entry.goal(goals.wake)} value={wake} onChange={setWake} now={now} quick={past(WAKE_TIMES)} error={errors.wake} />
      {s !== null && w !== null && w > s && <p className="slept" aria-live="polite">{t.entry.slept} <b>{t.duration(w - s)}</b></p>}
      {sandhyaRequired ? (
        <>
          <input type="hidden" name="sandhyaDone" value={done} />
          <TimePick name="sandhya" label={t.entry.sandhyaQ} value={sandhya} now={now} quick={past(sandhyaTimes(w ?? entry?.wake_min ?? goals.wake))}
            onChange={(v) => { setSandhya(v); setDone(v ? "yes" : ""); }} disabled={done === "no"}
            none={{ label: isToday ? t.entry.notYet : t.entry.notDone, on: done === "no", pick: () => setDone(done === "no" ? (sandhya ? "yes" : "") : "no") }} error={errors.sandhya} />
          {done === "no" && isToday && <small>{t.entry.addLater}</small>}
        </>
      ) : <input type="hidden" name="sandhyaDone" value="no" />}
      {errors.form && <em role="alert">{errors.form}</em>}
      {errors.day && <em role="alert">{errors.day} {!other && <a href="/entry">{t.entry.openToday}</a>}</em>}
      <button className="btn wide" disabled={busy}>{busy ? t.entry.saving : entry ? t.entry.saveChanges : t.fill.save}</button>
    </form>
  );
}
