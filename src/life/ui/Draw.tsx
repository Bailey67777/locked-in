"use client";

import { useEffect, useRef } from "react";
import { isS, turns, type Dot } from "../rules/draw.ts";
import { thud } from "./sound.ts";

const BETWEEN = 7000;
const writing = (t: EventTarget | null) => t instanceof Element && Boolean(t.closest("input:not([type=checkbox]),textarea,select")) && t === document.activeElement;

/**
 * Drawing an S twice, anywhere on the page, is how he submits: there is no button for it. On a laptop the mouse does it too,
 * and so does pressing S twice. A line shows under his finger once it bends like an S, and the page stops following it sideways.
 */
export function DrawS({ onDone }: { onDone: () => void }) {
  const line = useRef<SVGPolylineElement>(null), done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    let dots: Dot[] = [], on = false, bent = false, last = -BETWEEN, key = -BETWEEN, fade = 0, tabs: HTMLElement | null = null, left = 0;
    const hold = () => { if (!tabs) return; tabs.style.overflowX = "hidden"; tabs.scrollLeft = left; };
    const free = () => { if (!tabs) return; const el = tabs, to = left; el.scrollLeft = to; el.style.overflowX = ""; el.scrollLeft = to; requestAnimationFrame(() => { el.scrollLeft = to; }); };
    const start = (x: number, y: number, t: EventTarget | null) => {
      if (writing(t)) return;
      dots = [[x, y]]; on = true; bent = false;
      tabs = document.querySelector<HTMLElement>(".tabs");
      left = tabs ? Math.round(tabs.scrollLeft / tabs.clientWidth) * tabs.clientWidth : 0;
    };
    const move = (x: number, y: number) => {
      if (!on) return;
      dots.push([x, y]);
      if (!bent && turns(dots, 22).way.length > 1 && Math.abs(y - dots[0][1]) > 22) { bent = true; clearTimeout(fade); hold(); }
      if (bent) { hold(); line.current?.setAttribute("points", dots.map((d) => d.join()).join(" ")); line.current?.classList.add("on"); }
    };
    const end = (t: number) => {
      if (!on) return;
      on = false;
      if (!bent) return;
      free();
      fade = window.setTimeout(() => line.current?.classList.remove("on"), 160);
      // Lifting the mouse over a button mustn't press it.
      const eat = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
      window.addEventListener("click", eat, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", eat, { capture: true }), 60);
      if (!isS(dots)) return;
      if (t - last < BETWEEN) { last = -BETWEEN; thud(3); done.current(); } else { last = t; thud(1); }
    };
    // Touches keep arriving here while the phone scrolls, which pointers don't.
    const ts = (e: TouchEvent) => { if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY, e.target); else on = false; };
    const tm = (e: TouchEvent) => { if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY); };
    const te = (e: TouchEvent) => end(e.timeStamp);
    const pd = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.button === 0) start(e.clientX, e.clientY, e.target); };
    const pm = (e: PointerEvent) => { if (e.pointerType === "mouse") move(e.clientX, e.clientY); };
    const pu = (e: PointerEvent) => { if (e.pointerType === "mouse") end(e.timeStamp); };
    const kd = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("input:not([type=checkbox]),textarea,select")) return;
      if (e.key.toLowerCase() !== "s") { key = -BETWEEN; return; }
      if (e.timeStamp - key < 1200) { key = -BETWEEN; done.current(); } else key = e.timeStamp;
    };
    const quiet = { passive: true } as const;
    window.addEventListener("touchstart", ts, quiet); window.addEventListener("touchmove", tm, quiet); window.addEventListener("touchend", te, quiet); window.addEventListener("touchcancel", te, quiet);
    window.addEventListener("pointerdown", pd); window.addEventListener("pointermove", pm); window.addEventListener("pointerup", pu); window.addEventListener("keydown", kd);
    return () => {
      clearTimeout(fade);
      window.removeEventListener("touchstart", ts); window.removeEventListener("touchmove", tm); window.removeEventListener("touchend", te); window.removeEventListener("touchcancel", te);
      window.removeEventListener("pointerdown", pd); window.removeEventListener("pointermove", pm); window.removeEventListener("pointerup", pu); window.removeEventListener("keydown", kd);
    };
  }, []);
  return <svg className="drawn" aria-hidden><polyline ref={line} /></svg>;
}
