"use client";
import { useState } from "react";
import { daysBetween } from "@/lib/exam";
import { addDays, isDay } from "@/lib/time";
import { Field } from "./fields";
import { useT } from "./Lang";

/** The two calendars, with what the choice means written out before it is saved. */
export function ExamDates({ min, max, today }: { min: string; max: string; today: string }) {
  const t = useT();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState("");
  const chosen = isDay(from) && isDay(to) && to >= from;
  return (
    <>
      <Field label={t.exam.from} hint={t.exam.morning}>
        <input type="date" name="from" min={min} max={max} value={from} required onChange={(e) => { setFrom(e.target.value); if (to && to < e.target.value) setTo(""); }} />
      </Field>
      <Field label={t.exam.to}><input type="date" name="to" min={from || min} max={max} value={to} required onChange={(e) => setTo(e.target.value)} /></Field>
      {chosen && <p className="note" aria-live="polite"><b>{t.exam.span(addDays(from, -1), to, daysBetween(from, to))}</b></p>}
    </>
  );
}
