"use client";
import { useOptimistic, useTransition } from "react";
import { guard } from "@/lib/guard";
import { useT } from "./Lang";
import { cheer } from "@/app/actions";

// If the connection is lost, the button simply returns to its old state.
const send = guard(cheer, undefined);

export function Cheer({ to, name, day, count, mine }: { to: number; name: string; day: string; count: number; mine: boolean }) {
  const t = useT();
  const [, start] = useTransition();
  const [state, set] = useOptimistic({ count, mine });
  return (
    <button type="button" className="cheer" aria-pressed={state.mine} aria-label={t.board.cheerFor(name)}
      onClick={() => start(async () => {
        const on = !state.mine;
        set({ mine: on, count: state.count + (on ? 1 : -1) });
        await send(to, day, on);
      })}>
      {t.board.cheer}{state.count > 0 && <b>{state.count}</b>}
    </button>
  );
}
