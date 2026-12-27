"use client";
import { useActionState } from "react";
import { sandhyaNow, type FormState } from "@/app/actions";
import { guard } from "@/lib/guard";
import { useT } from "./Lang";

export function SandhyaNow({ day }: { day: string }) {
  const t = useT();
  const [state, action, busy] = useActionState<FormState, FormData>(guard(sandhyaNow, { error: t.errors.offline }), null);
  return (
    <form action={action}>
      <input type="hidden" name="day" value={day} />
      <button className="btn wide" disabled={busy}>{t.board.sandhyaNow}</button>
      {state?.error && <em role="alert">{state.error}</em>}
    </form>
  );
}
