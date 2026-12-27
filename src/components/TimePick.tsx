"use client";
import { shortTime } from "@/lib/i18n";
import { toClock } from "@/lib/time";
import { useT } from "./Lang";

const sameClock = (value: string, m: number) => value === toClock(m);

/** A time with one-tap usual times, five-minute steps, and the phone's own picker for anything else. */
export function TimePick({ name, label, goal, value, onChange, quick, now, none, error, disabled }: {
  name: string; label: string; goal?: string; value: string; onChange: (v: string) => void; quick: number[];
  now?: () => string; none?: { label: string; on: boolean; pick: () => void }; error?: string; disabled?: boolean;
}) {
  const t = useT();
  const step = (d: number) => {
    const [h, m] = value.split(":").map(Number);
    onChange(toClock(h! * 60 + m! + d));
  };
  return (
    <fieldset className="pick">
      <legend>{label} {goal && <small>{goal}</small>}</legend>
      {!disabled && (
        <div className="stepper">
          <button type="button" disabled={!value} onClick={() => step(-5)} aria-label={`${label} ${t.entry.earlier}`}>−5</button>
          <input type="time" name={name} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} />
          <button type="button" disabled={!value} onClick={() => step(5)} aria-label={`${label} ${t.entry.later}`}>+5</button>
        </div>
      )}
      <div className="chips">
        {now && <button type="button" onClick={() => onChange(now())}>{t.entry.now}</button>}
        {quick.map((m) => <button key={m} type="button" aria-pressed={!disabled && sameClock(value, m)} onClick={() => onChange(toClock(m))}>{shortTime(m)}</button>)}
        {none && <button type="button" aria-pressed={none.on} onClick={none.pick}>{none.label}</button>}
      </div>
      {error && <em role="alert">{error}</em>}
    </fieldset>
  );
}
