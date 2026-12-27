"use client";
import { useT } from "@/components/Lang";

export default function ErrorPage() {
  const t = useT();
  return <main><h1 className="title">{t.page.broken}</h1><p className="note">{t.page.safe}</p><button className="btn" onClick={() => location.reload()}>{t.page.retry}</button></main>;
}
