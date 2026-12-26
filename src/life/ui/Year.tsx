"use client";

import { useRef, useState } from "react";
import { START, addDays, dateName, longName, monthLength, pad, type DayKey } from "../rules/days.ts";
import { progressOn } from "../rules/habits.ts";
import { RAMP } from "../rules/look.ts";
import type { Tree } from "../rules/types.ts";
import { Crown } from "./bits.tsx";

/** The whole year on one screen. A tap anywhere puts it away; holding a day opens that day. */
export function Year({ tree, today, now, onClose, onDay }: { tree: Tree; today: DayKey; now: number; onClose: () => void; onDay: (d: DayKey) => void }) {
  // The first year is 2027: the days before it are only practice.
  const first = Number(START.slice(0, 4)), last = Math.max(first, Number(today.slice(0, 4)));
  const [year, setYear] = useState(last);
  const at = useRef<{ x: number; y: number; t: number; held: boolean } | null>(null);
  const dayUnder = (e: React.PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-day]")?.dataset.day;
  return (
    <main
      className="year"
      aria-label={`${year}. Tap to close, hold a day to open it.`}
      onPointerDown={(e) => {
        const day = dayUnder(e), me = { x: e.clientX, y: e.clientY, t: 0, held: false };
        at.current = me;
        me.t = window.setTimeout(() => { if (at.current === me && day && day <= today) { me.held = true; onDay(day); } }, 420);
      }}
      onPointerMove={(e) => { const a = at.current; if (a && Math.hypot(e.clientX - a.x, e.clientY - a.y) > 12) clearTimeout(a.t); }}
      onPointerCancel={() => { clearTimeout(at.current?.t); at.current = null; }}
      onPointerUp={(e) => {
        const a = at.current;
        clearTimeout(a?.t);
        const dx = a ? e.clientX - a.x : 0;
        if (!a || a.held || Math.abs(dx) <= 50) return;
        a.held = true;
        const y = year + (dx < 0 ? 1 : -1);
        if (y >= first && y <= last) setYear(y);
      }}
      // Closed on the click, not when the finger lifts: otherwise the same tap would press whatever is underneath.
      // And only for a tap that began here: the end of the passcode's last tap can land on the calendar.
      onClick={(e) => { const a = at.current; at.current = null; if (a ? !a.held : e.detail === 0) onClose(); }}
    >
      <div className="cells" role="grid">
        {[..."JFMAMJJASOND"].map((m, i) => (
          <div key={i} className="month" role="row">
            <span className="mo">{m}</span>
            {Array.from({ length: monthLength(year, i + 1) }, (_, r) => {
              const day = `${year}-${pad(i + 1)}-${pad(r + 1)}`;
              const p = progressOn(tree, day, now);
              return (
                <span key={r} data-day={day} role="gridcell" aria-label={`${dateName(day)}${p.look === "done" ? `, ${p.done} of ${p.total}${p.crown ? (p.back ? ", crown, back after a miss" : ", crown") : ""}` : ""}`} className={`cell ${p.look}${day === today ? " now" : ""}${p.look === "done" && p.step < 2 ? " pale" : ""}`} style={p.look === "done" ? { background: RAMP[p.step] } : undefined}>
                  {p.crown && <Crown back={p.back} />}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {year !== last && <p className="which">{year}</p>}
    </main>
  );
}

/** The last seven days as rings. */
export function Week({ tree, today, now, shown, onDay }: { tree: Tree; today: DayKey; now: number; shown: DayKey; onDay: (d: DayKey) => void }) {
  return (
    <div className="week">
      {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((day) => {
        const p = progressOn(tree, day, now);
        return (
          <button key={day} type="button" onClick={() => onDay(day)} aria-label={`${longName(day)}, ${p.logged ? `${p.done} of ${p.total}` : "nothing logged"}`} className={day === shown ? "on" : ""}>
            <svg viewBox="0 0 36 36" aria-hidden><circle cx="18" cy="18" r="14.500" />{p.done > 0 && <circle className="fill" cx="18" cy="18" r="14.500" pathLength={100} strokeDasharray={`${p.pct} 100`} />}</svg>
            {longName(day)[0]}
          </button>
        );
      })}
    </div>
  );
}
