"use client";
import { useState, type PointerEvent } from "react";
import { LATE_AFTER } from "@/lib/rules";
import { sleepColor } from "@/lib/sleep";
import { addDays } from "@/lib/time";
import { useT } from "./Lang";

type Night = { day: number; label: string; sleep: number; wake: number; slept: number };
const W = 360, H = 190, L = 58, T = 8, B = 20;

/** One bar per night, from falling asleep (top) to waking (bottom). */
export function SleepChart({ from, days, entries }: { from: string; days: number; entries: Night[] }) {
  const t = useT();
  const [picked, setPicked] = useState<number | null>(null);
  const top = Math.min(-180, ...entries.map((e) => Math.floor(e.sleep / 60) * 60));
  const bottom = Math.max(480, ...entries.map((e) => Math.ceil(e.wake / 60) * 60));
  const y = (m: number) => T + ((m - top) / (bottom - top)) * (H - T - B);
  const step = (W - L) / days;
  const night = entries.find((e) => e.day === picked) ?? entries[entries.length - 1]!;
  const ticks = [-180, 0, 180, 360, 540, 720, 900, 1080].filter((m) => m <= bottom);
  const pick = (ev: PointerEvent<SVGSVGElement>) => {
    const box = ev.currentTarget.getBoundingClientRect();
    const at = (((ev.clientX - box.left) / box.width) * W - L) / step + 0.5;
    setPicked(entries.reduce((a, b) => (Math.abs(b.day - at) < Math.abs(a.day - at) ? b : a)).day);
  };
  return (
    <figure className="chart">
      <figcaption>{t.chart.title}</figcaption>
      <p aria-live="polite"><b>{night.label}</b> {t.chart.night(night.sleep, night.wake, night.slept)}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.chart.label} onPointerMove={pick} onPointerDown={pick}>
        {ticks.map((m) => <g key={m}><line x1={L} x2={W} y1={y(m)} y2={y(m)} className="grid" /><text x={L - 6} y={y(m) + 4} textAnchor="end">{t.time(m)}</text></g>)}
        {entries.map((e) => <rect key={e.day} x={L + (e.day - 1) * step + step * 0.16} width={step * 0.68} y={y(e.sleep)} height={y(e.wake) - y(e.sleep)} rx={step * 0.3} className={e.day === night.day ? "bar on" : "bar"} style={{ fill: sleepColor(e.slept) }} />)}
        <line x1={L} x2={W} y1={y(LATE_AFTER)} y2={y(LATE_AFTER)} className="limit" />
        {Array.from({ length: days }, (_, i) => i + 1).filter((d) => days < 10 || d % 7 === 1).map((d) => <text key={d} x={L + (d - 0.5) * step} y={H - 4} textAnchor="middle">{Number(addDays(from, d - 1).slice(8))}</text>)}
      </svg>
      <small>{t.chart.limit}</small>
    </figure>
  );
}
