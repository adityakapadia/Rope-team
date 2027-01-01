import { currentMember } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { exportRows } from "@/lib/store";
import { nowIn, toClock } from "@/lib/time";

// A leading =, +, - or @ would run as a formula when the file is opened in Excel.
const cell = (v: string | number) => {
  const s = String(v);
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
};

export async function GET() {
  const t = await getT();
  const me = await currentMember();
  if (me?.role !== "admin") return new Response(t.admin.onlyAdmin, { status: 403 });
  const rows = (await exportRows()).map((e) => [
    e.day, e.name, e.username, toClock(e.sleep_min), toClock(e.wake_min), e.slept_min,
    e.sandhya_min === null ? "" : toClock(e.sandhya_min), e.late_category ? t.reasons[e.late_category] : "", e.late_text ?? "",
    toClock(e.target_sleep), toClock(e.target_wake), e.sandhya_required ? 1 : 0, e.goals_met, e.goals_total, e.told ? 1 : 0, e.exam ? 1 : 0, e.by_admin ? 1 : 0,
  ]);
  const head = ["day", "name", "username", "slept_at", "woke_at", "sleep_minutes", "sandhya_at", "late_reason", "late_note", "target_sleep", "target_wake", "sandhya_required", "goals_met", "goals_total", "told_before", "exam_day", "by_admin"];
  // The BOM makes Excel read Hindi correctly.
  return new Response("\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rope-team-${nowIn(me.tz).today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
