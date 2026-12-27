"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/** An installed app stays open for days. On return, load new entries, and move an old form to the new day. */
export function Fresh({ minutes, renderedAt }: { minutes: number; renderedAt: number }) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    let hidden = 0;
    const back = () => {
      if (document.visibilityState === "hidden") { hidden = Date.now(); return; }
      const newDay = minutes + (Date.now() - renderedAt) / 60_000 >= 1440;
      if (!newDay && !(hidden && Date.now() - hidden > 60_000)) return;
      // Without a network, a refresh would replace the page with the browser's error page. Try again once online.
      fetch("/icon.png", { method: "HEAD", cache: "no-store" }).then(() => {
        hidden = 0;
        if (newDay && path === "/entry") router.replace("/entry");
        router.refresh();
      }, () => {});
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    window.addEventListener("online", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", back);
      window.removeEventListener("online", back);
    };
  }, [minutes, renderedAt, path, router]);
  return null;
}
