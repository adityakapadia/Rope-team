"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { saveEntry, type EntryState } from "@/app/actions";
import { guard } from "@/lib/guard";
import { LATE_AFTER, MORE_SLEEP, MORE_WAKE, REASONS, SLEEP_TIMES, WAKE_TIMES, sandhyaTimes, type LateNote, type Reason } from "@/lib/rules";
import { parseBedtime, parseClock, toClock } from "@/lib/time";
import { useT } from "./Lang";

const STEPS = ["sleep", "reason", "wake", "sandhya"] as const;
type Step = (typeof STEPS)[number];

/** Drawn, because some systems turn the pencil character into a picture. */
const Pencil = () => <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2 14l.8-3.4L11 2.4l2.6 2.6-8.2 8.2z" fill="none" stroke="var(--dawn)" strokeWidth="1.6" strokeLinejoin="round" /></svg>;

const withGoal = (times: number[], goal: number) => [...new Set([...times, goal])].sort((a, b) => a - b);

/** One question at a time; the last tap saves. Stays mounted after saving to say how the day went. */
export function CheckIn({ day, today, nowMinutes, renderedAt, saved, goals, sandhyaRequired, then, note }: {
  day: string; today: string; nowMinutes: number; renderedAt: number; saved: boolean; goals: { sleep: number; wake: number }; sandhyaRequired: boolean; then?: string; note?: LateNote | null;
}) {
  const t = useT();
  const router = useRouter();
  const [state, action, busy] = useActionState<EntryState, FormData>(guard(saveEntry, { errors: { form: t.errors.offline } }), null);
  const [step, setStep] = useState<Step>("sleep");
  const [more, setMore] = useState(false);
  const [exact, setExact] = useState("");
  const [sleep, setSleep] = useState<number | null>(null);
  const [wake, setWake] = useState<number | null>(null);
  const [reason, setReason] = useState<Reason | null>(note?.category ?? null);
  const [words, setWords] = useState(note?.words ?? "");
  const [problem, setProblem] = useState<{ step: Step; text: string; retry?: boolean } | null>(null);
  const [settling, setSettling] = useState(false);
  const [closed, setClosed] = useState(0);
  const last = useRef<FormData | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const own = useRef<HTMLInputElement>(null);

  const done = state && "saved" in state ? state.saved : null;
  const errors = state && "errors" in state ? state.errors : null;
  const isToday = day === today;
  const now = () => (isToday ? nowMinutes + Math.max(0, Math.floor((Date.now() - renderedAt) / 60_000)) : 1439);
  // Never offer a time that has not come yet.
  const past = (xs: number[]) => (isToday ? xs.filter((m) => m <= nowMinutes) : xs);

  // Someone without Sandhya is never asked about it: the wake-up time saves the day.
  const lastStep: Step = sandhyaRequired ? "sandhya" : "wake";

  // The next question lands under the same finger, so a double tap must not answer it.
  const go = (next: Step) => {
    setStep(next); setMore(false); setExact(""); setProblem(null); setSettling(true);
    setTimeout(() => setSettling(false), 350);
    setTimeout(() => title.current?.focus({ preventScroll: true }));
  };
  const send = (f: FormData) => { last.current = f; startTransition(() => action(f)); };

  useEffect(() => {
    if (!errors) return;
    if (errors.form) return setProblem({ step: lastStep, text: errors.form, retry: true });
    const at = STEPS.find((s) => errors[s]);
    if (at) { setStep(at); setMore(at !== "reason"); setProblem({ step: at, text: errors[at]! }); }
  }, [errors, lastStep]);
  useEffect(() => {
    if (!done) return;
    if (done.full && !done.exam) navigator.vibrate?.([30, 60, 80]);
    const timer = setTimeout(() => { setClosed(done.at); if (then) router.push(then); }, then ? 2200 : 4000);
    return () => clearTimeout(timer);
  }, [done, then, router]);

  if (done && done.at !== closed) {
    return (
      <section className={`tied toast ${done.full && !done.exam ? "full" : ""}`} role="status">
        <svg viewBox="0 0 200 120" aria-hidden="true"><path className="strand" pathLength="1" d="M-10 60 H60 C100 60 128 18 104 14 C76 10 78 104 106 104 C132 104 104 60 140 60 H210" /></svg>
        <h2>{done.full && !done.exam ? t.entry.doneFull : t.entry.done}</h2>
        <p>{done.exam ? t.exam.notCounted : done.full ? t.entry.doneFullText : t.entry.doneText(done.met, done.total)}</p>
        {!then && <Link href={`/entry?day=${day}`}>{t.ask.fix}</Link>}
      </section>
    );
  }
  if (saved || done) return null;

  const pickSleep = (m: number) => { setSleep(m); go(m > LATE_AFTER && !(note && reason) ? "reason" : "wake"); }; // told the team beforehand: not asked again
  const pickReason = (r: Reason) => {
    setReason(r);
    if (r === "other" && !words.trim()) { own.current?.focus(); return setProblem({ step: "reason", text: t.errors.reasonWrite }); }
    go("wake");
  };
  const pickWake = (m: number) => {
    setWake(m);
    if (sleep !== null && m <= sleep) return setProblem({ step: "wake", text: t.errors.wakeBeforeSleep });
    if (isToday && m > now()) return setProblem({ step: "wake", text: t.errors.future(now()) });
    if (sandhyaRequired) return go("sandhya");
    finish(null, m);
  };
  const finish = (m: number | null, woke = wake!) => {
    const f = new FormData();
    const fields = { day, today, sleep: toClock(sleep!), wake: toClock(woke), sandhyaDone: m === null ? "no" : "yes", sandhya: m === null ? "" : toClock(m), reason: reason ?? "", reasonText: words };
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    setProblem(null); send(f);
  };
  const useExact = () => {
    const m = step === "sleep" ? parseBedtime(exact) : parseClock(exact);
    if (m === null) return setProblem({ step, text: step === "sleep" ? t.errors.sleepRange : step === "wake" ? t.errors.wakeEmpty : t.errors.sandhyaEmpty });
    if (step === "sleep") pickSleep(m); else if (step === "wake") pickWake(m); else finish(m);
  };

  const pick = step === "sleep" ? pickSleep : step === "wake" ? pickWake : finish;
  const goal = step === "sleep" ? goals.sleep : step === "wake" ? goals.wake : null;
  // A member's own goal is always one of the first choices.
  const quick = step === "sleep" ? withGoal(SLEEP_TIMES, goals.sleep).reverse() : step === "wake" ? withGoal(WAKE_TIMES, goals.wake) : sandhyaTimes(wake ?? 0);
  const extra = (step === "sleep" ? MORE_SLEEP : step === "wake" ? MORE_WAKE : []).filter((m) => !quick.includes(m));
  const time = (m: number) => <button key={m} type="button" disabled={busy} onClick={() => pick(m)}>{t.time(m)}{m === goal && <small>{t.ask.goal}</small>}</button>;
  const recent = wake !== null && now() - wake <= 180; // later than that, "just now" is rarely when it was done
  const problemNote = problem?.step === step && <em role="alert">{problem.text}</em>;
  const knots = [step === "sleep" || step === "reason" ? 0 : 1, step === "sandhya" ? 1 : 0].reduce((a, b) => a + b, 0);

  return (
    <section className={settling ? "ask settling" : "ask"} aria-label={t.ask.label}>
      <p className="ask-steps">
        {(sandhyaRequired ? [0, 1, 2] : [0, 1]).map((i) => <i key={i} className={i < knots ? "on" : i === knots ? "at" : ""} />)}
        {step !== "sleep" && <button type="button" onClick={() => go("sleep")} aria-label={t.ask.again(t.ask.slept(sleep!))}>{t.ask.slept(sleep!)} <Pencil /></button>}
        {step === "sandhya" && <button type="button" onClick={() => go("wake")} aria-label={t.ask.again(t.ask.woke(wake!))}>{t.ask.woke(wake!)} <Pencil /></button>}
      </p>
      <h2 ref={title} tabIndex={-1}>{step === "sleep" ? (isToday ? t.ask.lastNight : t.entry.sleepQ) : step === "reason" ? t.entry.whyLate : step === "wake" ? t.entry.wakeQ : t.entry.sandhyaQ}</h2>
      {step === "reason" && <p className="ask-goal">{t.ask.reasonHint}</p>}
      {step === "wake" && note && reason && sleep! > LATE_AFTER && <p className="ask-goal">{t.board.lateReason}: {t.reasons[reason]} <button type="button" className="link" onClick={() => go("reason")}>{t.board.change}</button></p>}
      {step === "sandhya" && <p className="ask-goal">{t.duration(wake! - sleep!) + t.ask.ofSleep}</p>}

      {step === "reason" ? (
        <>
          <input ref={own} aria-label={t.entry.ownWords} placeholder={t.entry.ownWordsHint} maxLength={200} value={words} onChange={(e) => setWords(e.target.value)} />
          {problemNote}
          <div className="ask-grid three">{REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => pickReason(r)}>{t.reasons[r]}</button>)}</div>
          <small>{t.ask.privateNote}</small>
        </>
      ) : (
        <>
          {more ? (
            <div className="ask-more">
              <div className="ask-exact">
                <input type="time" aria-label={t.ask.exact} value={exact} onChange={(e) => setExact(e.target.value)} />
                <button type="button" className="btn" disabled={!exact || busy} onClick={useExact}>{t.ask.use}</button>
              </div>
              {problemNote}
              {past(extra).length > 0 && <div className="ask-grid four">{past(extra).map(time)}</div>}
              <button type="button" className="link" onClick={() => setMore(false)}>{t.ask.fewer}</button>
            </div>
          ) : (
            <div className={`ask-grid ${step === "wake" ? "three" : ""}`}>
              {step === "wake" && isToday && nowMinutes <= 660 && <button type="button" disabled={busy} onClick={() => pickWake(now())}>{t.entry.now}</button>}
              {step === "sandhya" && isToday && <button type="button" className={recent ? "main" : ""} disabled={busy} onClick={() => finish(now())}>{t.ask.justNow}{!recent && <small>{t.time(now())}</small>}</button>}
              {step === "sandhya" && <button type="button" disabled={busy} onClick={() => finish(null)}>{isToday ? t.entry.notYet : t.entry.notDone}</button>}
              {past(quick).map(time)}
              <button type="button" className="other" disabled={busy} onClick={() => { setMore(true); setProblem(null); }}>{t.ask.other}</button>
            </div>
          )}
          {step === "sandhya" && isToday && <small>{t.entry.addLater}</small>}
        </>
      )}
      {busy && <p className="ask-goal" role="status">{t.entry.saving}</p>}
      {step !== "reason" && !more && !busy && problemNote}
      {step === lastStep && problem?.retry && !busy && <button type="button" className="btn wide" onClick={() => last.current && send(last.current)}>{t.page.retry}</button>}
      {errors?.day && <em role="alert">{errors.day} <button type="button" className="link" onClick={() => location.assign("/")}>{t.entry.openToday}</button></em>}
    </section>
  );
}
