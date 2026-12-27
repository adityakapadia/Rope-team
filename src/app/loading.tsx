"use client";
import { useT } from "@/components/Lang";

export default function Loading() {
  const t = useT();
  return <main className="loading" role="status" aria-label={t.loading}><svg viewBox="0 0 200 120" aria-hidden="true"><path className="strand" pathLength="1" d="M-10 60 H60 C100 60 128 18 104 14 C76 10 78 104 106 104 C132 104 104 60 140 60 H210" /></svg></main>;
}
