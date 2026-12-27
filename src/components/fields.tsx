"use client";
import { useState, type ReactNode } from "react";
import { shortTime } from "@/lib/i18n";
import { useT } from "./Lang";
import { SLEEP_TIMES, WAKE_TIMES } from "@/lib/rules";
import { SLEEP_HIGH, SLEEP_IDEAL, SLEEP_LOW } from "@/lib/sleep";
import { ZONES, parseBedtime, parseClock, toClock } from "@/lib/time";

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
      {error && <em role="alert">{error}</em>}
    </label>
  );
}

export function Passwords() {
  const t = useT();
  return (
    <>
      <Field label={t.gate.newPassword} hint={t.gate.min8}><input name="password" type="password" autoComplete="new-password" minLength={8} required /></Field>
      <Field label={t.gate.repeat}><input name="password2" type="password" autoComplete="new-password" minLength={8} required /></Field>
    </>
  );
}

export function ZoneSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  return <select name="tz" aria-label={t.admin.zone} value={value} onChange={(e) => onChange(e.target.value)}>{ZONES.map((z) => <option key={z} value={z}>{t.zones[z]}</option>)}</select>;
}

/** The place on the member's own settings page. */
export function MyZone({ tz }: { tz: string }) {
  const t = useT();
  const [zone, setZone] = useState(tz);
  return <Field label={t.profile.zone} hint={t.profile.zoneNote}><ZoneSelect value={zone} onChange={setZone} /></Field>;
}

export function TargetFields({ sleep, wake }: { sleep: number; wake: number }) {
  const t = useT();
  const [s, setS] = useState(toClock(sleep));
  const [w, setW] = useState(toClock(wake));
  const a = parseBedtime(s), b = parseClock(w);
  const hours = a !== null && b !== null && b > a ? b - a : null;
  const chips = (times: number[], value: string, set: (v: string) => void) => (
    <div className="chips">{times.map((m) => <button key={m} type="button" aria-pressed={value === toClock(m)} onClick={() => set(toClock(m))}>{shortTime(m)}</button>)}</div>
  );
  return (
    <>
      <div className="field"><Field label={t.targets.sleep}><input type="time" name="sleep" value={s} onChange={(e) => setS(e.target.value)} required /></Field>{chips(SLEEP_TIMES, s, setS)}</div>
      <div className="field"><Field label={t.targets.wake}><input type="time" name="wake" value={w} onChange={(e) => setW(e.target.value)} required /></Field>{chips(WAKE_TIMES, w, setW)}</div>
      {hours !== null && (
        <p className="note" aria-live="polite">
          {t.targets.gives} <b>{t.duration(hours)}</b> {t.targets.hours}{" "}
          {hours >= SLEEP_LOW && hours <= SLEEP_HIGH ? t.targets.good : t.targets.better(b!, b! - SLEEP_IDEAL)}
        </p>
      )}
    </>
  );
}
