import type { ReactNode } from "react";
import { INDIA, nowIn } from "@/lib/time";
import { LangToggle } from "./Lang";
import { Summit } from "./Summit";

/** The layout of every page shown before signing in. */
export function Gate({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <main className="gate">
      <header className="hero"><Summit progress={0} minutes={nowIn(INDIA).minutes} /><LangToggle /><div className="hero-text"><h1>{title}</h1><p>{lead}</p></div></header>
      {children}
    </main>
  );
}
