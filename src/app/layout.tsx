import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/khand/600.css";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/600.css";
import { InstallCatcher } from "@/components/Install";
import { LangProvider } from "@/components/Lang";
import { dict } from "@/lib/i18n";
import { getLang } from "@/lib/lang";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = dict(await getLang());
  return { title: t.app, description: t.tagline, robots: { index: false } };
}
export const viewport: Viewport = { themeColor: "#0b1626", colorScheme: "dark" };

export default async function Layout({ children }: { children: ReactNode }) {
  const lang = await getLang();
  return <html lang={lang}><body><LangProvider lang={lang}><InstallCatcher />{children}</LangProvider></body></html>;
}
