"use client";
import { startTransition, useActionState, type ReactNode } from "react";
import { guard } from "@/lib/guard";
import { useLang, useT } from "./Lang";
import type { FormState } from "@/app/actions";

export function ActionForm({ action, submit, quiet, children }: { action: (s: FormState, f: FormData) => Promise<FormState>; submit: string; quiet?: boolean; children: ReactNode }) {
  const t = useT();
  const lang = useLang();
  // A message stays in the language it was written in, so it is hidden once the language changes.
  const [result, run, busy] = useActionState(async (s: { lang: string; state: FormState } | null, f: FormData) =>
    ({ lang, state: await guard(action, { error: t.errors.offline })(s?.state ?? null, f) }), null);
  const state = result?.lang === lang ? result.state : null;
  return (
    // With JavaScript, submit by hand: React's own submit clears the typed values even when the form is rejected.
    <form action={run} className="card" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }}>
      {children}
      {state?.error && <em role="alert">{state.error}</em>}
      {state?.done && <p className="ok" role="status">{state.done}</p>}
      <button className={quiet ? "btn quiet wide" : "btn wide"} disabled={busy}>{busy ? t.wait : submit}</button>
    </form>
  );
}
