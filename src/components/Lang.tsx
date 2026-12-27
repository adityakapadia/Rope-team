"use client";
import { createContext, useContext, useTransition, type ReactNode } from "react";
import { setLang } from "@/app/actions";
import { guard } from "@/lib/guard";
import { dict, type Lang } from "@/lib/i18n";

const Current = createContext<Lang>("en");
export const LangProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <Current value={lang}>{children}</Current>;
export const useLang = () => useContext(Current);
export const useT = () => dict(useContext(Current));

const change = guard(setLang, undefined);

export function LangSwitch() {
  const lang = useContext(Current);
  const [busy, start] = useTransition();
  return (
    <div className="langs" role="group" aria-label={dict(lang).language}>
      {([["en", "English"], ["hi", "हिंदी"]] as const).map(([l, label]) => (
        <button key={l} type="button" lang={l} aria-pressed={l === lang} aria-disabled={busy} onClick={() => { if (!busy) start(() => change(l)); }}>{label}</button>
      ))}
    </div>
  );
}

/** One small button on the picture that names the other language. */
export function LangToggle() {
  const lang = useContext(Current), other = lang === "en" ? "hi" : "en";
  const [busy, start] = useTransition();
  return <button className="lang-toggle" type="button" lang={other} aria-disabled={busy} onClick={() => { if (!busy) start(() => change(other)); }}>{other === "hi" ? "हिंदी" : "English"}</button>;
}
