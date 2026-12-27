"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { saveLateNote, type FormState } from "@/app/actions";
import { guard } from "@/lib/guard";
import { REASONS, type LateNote as Note, type Reason } from "@/lib/rules";
import { useT } from "./Lang";

/** Tells the team, before the night, that it will be a late one. Tapping a reason sends it. */
export function LateNote({ day, note }: { day: string; note: Note | null }) {
  const t = useT();
  const [state, action, busy] = useActionState<FormState, FormData>(guard(saveLateNote, { error: t.errors.offline }), null);
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState(note?.words ?? "");
  const own = useRef<HTMLInputElement>(null);
  useEffect(() => { if (state?.done) setOpen(false); }, [state]);
  const send = (reason: Reason | "") => {
    if (reason === "other" && !words.trim()) own.current?.focus();
    const f = new FormData();
    for (const [k, v] of Object.entries({ day, reason, reasonText: words })) f.set(k, v);
    startTransition(() => action(f));
  };
  const problem = state?.error && <em role="alert">{state.error}</em>;

  if (!open) return note ? (
    <section className="note-card">
      <p><b>{t.note.sent}</b> {t.note.line(note)}</p>
      <div className="row"><button type="button" className="link" onClick={() => setOpen(true)}>{t.board.change}</button><button type="button" className="link" disabled={busy} onClick={() => send("")}>{t.note.remove}</button></div>
      {problem}
    </section>
  ) : <button type="button" className="btn quiet wide note-open" onClick={() => setOpen(true)}>{t.note.open}</button>;
  return (
    <section className="note-card ask">
      <h2>{t.note.title}</h2>
      <p className="ask-goal">{t.note.hint}</p>
      <input ref={own} aria-label={t.entry.ownWords} placeholder={t.entry.ownWordsHint} maxLength={200} value={words} onChange={(e) => setWords(e.target.value)} />
      {problem}
      <div className="ask-grid three">{REASONS.map((r) => <button key={r} type="button" disabled={busy} aria-pressed={note?.category === r} onClick={() => send(r)}>{t.reasons[r]}</button>)}</div>
      <small>{t.ask.privateNote}</small>
      <button type="button" className="link" onClick={() => setOpen(false)}>{t.note.cancel}</button>
    </section>
  );
}
