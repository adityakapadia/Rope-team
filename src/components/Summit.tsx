"use client";

import { useEffect, useRef } from "react";
import type { Mountain } from "./mountain";

/** The mountain at the top of the page: a still picture first, then the live 3D one where the device can draw it. */
export function Summit({ progress, minutes, lights = [] }: { progress: number; minutes: number; lights?: boolean[] }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef<Mountain | null>(null);
  const clock = Math.floor(minutes / 15) * 15; // the light moves every quarter of an hour, not on every refresh
  const members = lights.map(Number).join("");
  const view = useRef({ progress, members });

  useEffect(() => {
    view.current = { progress, members };
    live.current?.show({ progress, lights: [...members].map((m) => m === "1") });
  }, [progress, members]);

  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    // A canvas cannot be used again after its drawing is stopped, so every start gets a new one.
    const canvas = document.createElement("canvas");
    let mountain: Mountain | undefined, gone = false;
    const end = () => { gone = true; mountain?.stop(); live.current = null; canvas.remove(); };
    canvas.addEventListener("webglcontextlost", end);
    const timer = setTimeout(async () => {
      try {
        const { startMountain } = await import("./mountain");
        if (gone) return;
        box.current?.append(canvas);
        const drawn = view.current;
        const lit = (v: typeof drawn) => ({ progress: v.progress, lights: [...v.members].map((m) => m === "1") });
        mountain = await startMountain(canvas, { ...lit(drawn), minutes: clock }, matchMedia("(prefers-reduced-motion: reduce)").matches, () => canvas.classList.add("on"));
        if (gone) return mountain.stop();
        live.current = mountain;
        if (view.current !== drawn) mountain.show(lit(view.current)); // something was filled in while it was loading
      } catch { end(); } // the still picture stays
    }, 250);
    return () => { clearTimeout(timer); end(); };
  }, [clock]);

  const hour = clock < 300 || clock >= 1170 ? "night" : clock < 470 ? "dawn" : clock < 1035 ? "day" : "dusk";
  return <div className="scene" ref={box} aria-hidden="true"><img src={`/scene/${hour}.webp`} alt="" fetchPriority="high" /></div>;
}
