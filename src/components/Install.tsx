"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useT } from "./Lang";

type Offer = Event & { prompt: () => Promise<void> };

// Chrome makes its offer to install once, often before the page with the button is open, so it is caught here.
let offer: Offer | null = null, installed = false;
const watchers = new Set<() => void>();
const tell = () => watchers.forEach((w) => w());
const watch = (w: () => void) => { watchers.add(w); return () => { watchers.delete(w); }; };
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); offer = e as Offer; tell(); });
  window.addEventListener("appinstalled", () => { installed = true; tell(); });
}

/** Rendered on every page only so that this file is loaded there. */
export const InstallCatcher = () => null;

const LATER = "rope_install_later";

/**
 * Puts the app on the home screen. Where the browser lets a site ask (Chrome), one press does it;
 * elsewhere the press shows the two steps. Nothing is shown once the app is opened from its icon.
 */
export function Install({ title, dismissible }: { title?: string; dismissible?: boolean }) {
  const t = useT().install;
  const ready = useSyncExternalStore(watch, () => offer, () => null);
  const done = useSyncExternalStore(watch, () => installed, () => false);
  const [device, setDevice] = useState<"ios" | "android" | "other" | null>(null);
  const [steps, setSteps] = useState(false);
  useEffect(() => {
    if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return;
    try { if (dismissible && localStorage.getItem(LATER)) return; } catch { /* storage switched off: keep offering */ }
    const ua = navigator.userAgent;
    setDevice(/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "ios" : /Android/.test(ua) ? "android" : "other");
  }, [dismissible]);
  if (!device || done || (device === "other" && !ready)) return null;
  const add = () => {
    if (!offer) return setSteps((s) => !s);
    const o = offer;
    offer = null; // an offer can be used once; another press shows the steps
    o.prompt().catch(() => setSteps(true));
    tell();
  };
  const later = () => {
    try { localStorage.setItem(LATER, "1"); } catch { /* it comes back next time */ }
    setDevice(null);
  };
  return (
    <div className="install">
      {title && <h2 className="sub">{title}</h2>}
      <button type="button" className="btn quiet wide" onClick={add}>{t.add}</button>
      {steps && !ready && <p className="note" role="status">{device === "ios" ? t.ios : t.android}</p>}
      {dismissible && <button type="button" className="link" onClick={later}>{t.later}</button>}
    </div>
  );
}
