"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { DayKey } from "../rules/days.ts";
import { TEN, answered, picksOn, rightIn, setFor } from "../rules/tara.ts";
import type { Tree } from "../rules/types.ts";
import { Cross } from "./bits.tsx";
import { chime } from "./sound.ts";
import { act } from "./store.ts";

/** Today's ten, one on the screen at a time. He picks, sees which was right and why, and goes on. No clock. */
export function Tara({ tree, today, onClose }: { tree: Tree; today: DayKey; onClose: () => void }) {
  // The ten he opened stay put, even if Claude saves new ones while he is in the middle.
  const [set] = useState(() => setFor(tree, today));
  const picks = picksOn(tree, today), [at, setAt] = useState(() => { const i = picks.indexOf("-"); return i < 0 ? TEN : i; });
  const q = set.qs[at], mine = q ? picks[at] : "-", seen = mine !== "-", box = useRef<HTMLDivElement>(null);
  // The words shrink until the whole question fits: nothing in the app scrolls.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => { let px = 19; do el.style.fontSize = `${px}px`; while (el.scrollHeight > el.clientHeight + 1 && (px -= 0.5) >= 12.5); };
    fit();
    const size = new ResizeObserver(fit);
    size.observe(el);
    return () => size.disconnect();
  }, [at, seen]);
  const pick = (n: number) => { if (seen || act({ do: "tara", day: today, set: set.id, n: at, pick: n })) return; if (n === q.a) chime(rightIn(set.qs, picks) + 1); };
  const next = () => { const i = picks.indexOf("-", at + 1); setAt(i >= 0 ? i : picks.includes("-") ? picks.indexOf("-") : TEN); };
  return (
    <main className="page tarapage">
      <header><h1>{q ? `${at + 1} of ${TEN}` : "TARA"}</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>
      <div className="ten">{set.qs.map((x, i) => <button key={i} type="button" aria-label={`Question ${i + 1}${picks[i] === "-" ? "" : picks[i] === String(x.a) ? ", right" : ", wrong"}`} className={`${picks[i] === "-" ? "" : picks[i] === String(x.a) ? "yes" : "nope"}${i === at ? " here" : ""}`} disabled={picks[i] === "-" && i !== picks.indexOf("-")} onClick={() => setAt(i)} />)}</div>
      {q ? <>
        <div className="ask10" ref={box}>
          <p>{q.p}</p>
          <p className="q">{q.q}</p>
          <div className="card">{q.o.map((o, i) => <button key={i} type="button" className={`opt${seen && i === q.a ? " yes" : seen && String(i) === mine ? " nope" : ""}`} disabled={seen} onClick={() => pick(i)}><b>{"ABCDE"[i]}</b><span>{o}</span></button>)}</div>
          {seen && <p className="why" role="status">{q.w}</p>}
        </div>
        <button type="button" className="btn" disabled={!seen} onClick={next}>{answered(picks) >= TEN ? "Finish" : "Next"}</button>
      </> : <>
        <div className="total"><b>{rightIn(set.qs, picks)}<small>/{TEN}</small></b><p>Tap a bar to see that question again.</p></div>
        <button type="button" className="btn" onClick={onClose}>Done</button>
      </>}
    </main>
  );
}
