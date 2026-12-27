"use client";
import Link from "next/link";
import { useState, type PointerEvent } from "react";
import { useT } from "./Lang";

export type Cell = { day: string; share: number | null; text: string };

/** The year as rows of days. Brighter means more goals met; an outline means no entry. Cells are small, so the finger picks the nearest day and the arrows step. */
export function DayGrid({ cells, months, links }: { cells: Cell[]; months: string[]; links?: boolean }) {
  const t = useT();
  const [picked, setPicked] = useState<string | null>(null);
  const byDay = new Map(cells.map((c) => [c.day, c]));
  const found = cells.findIndex((c) => c.day === picked);
  const at = found < 0 ? cells.length - 1 : found;
  const cell = cells[at];
  const pick = (month: string) => (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const day = `${month}-${String(Math.min(31, Math.max(1, Math.ceil(((e.clientX - box.left) / box.width) * 31)))).padStart(2, "0")}`;
    if (byDay.has(day)) setPicked(day);
  };
  return (
    <figure className="year">
      {cell && (
        <div className="picked">
          <button type="button" aria-label={t.prevDay} disabled={at === 0} onClick={() => setPicked(cells[at - 1]!.day)}>‹</button>
          <p aria-live="polite">{cell.text} {links && <Link href={`/?day=${cell.day}`}>{t.year.see}</Link>}</p>
          <button type="button" aria-label={t.nextDay} disabled={at === cells.length - 1} onClick={() => setPicked(cells[at + 1]!.day)}>›</button>
        </div>
      )}
      {months.map((m) => (
        <div key={m} className="month">
          <span>{t.monthShort(m)}</span>
          <div onPointerDown={pick(m)} onPointerMove={pick(m)} aria-hidden="true">
            {Array.from({ length: new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate() }, (_, i) => {
              const c = byDay.get(`${m}-${String(i + 1).padStart(2, "0")}`);
              return <i key={i} className={`${c ? (c.share === null ? "none" : "") : "empty"} ${c && c === cell ? "on" : ""}`}
                style={c && c.share !== null ? { background: `color-mix(in oklab, var(--dawn) ${Math.round(c.share * 100)}%, var(--ridge))` } : undefined} />;
            })}
          </div>
        </div>
      ))}
    </figure>
  );
}
