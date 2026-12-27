/** A climber's place on the rope: tied when the day is full, part-tied by goals met, open when not filled. */
export function Knot({ met, total, label }: { met: number | null; total: number; label: string }) {
  const full = met !== null && met === total;
  const C = 2 * Math.PI * 20;
  return (
    <span className={`knot ${full ? "full" : met === null ? "open" : "part"}`}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="20" className="knot-bg" />
        {met !== null && !full && <circle cx="24" cy="24" r="20" className="knot-arc" strokeDasharray={`${(C * met) / total} ${C}`} transform="rotate(-90 24 24)" />}
      </svg>
      <b>{label}</b>
    </span>
  );
}
