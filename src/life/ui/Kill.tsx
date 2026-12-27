"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_GOALS } from "../rules/ops.ts";
import type { Goal, Tree } from "../rules/types.ts";
import { Cross, Tick } from "./bits.tsx";
import { thud } from "./sound.ts";
import { act, uid } from "./store.ts";

const HITS = 5;
const goalsOf = (tree: Tree): (Goal & { id: string })[] => Object.entries(tree.goals ?? {}).map(([id, g]) => ({ id, ...g })).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
/** Letters on the longest line: long ones go on two. */
const wide = (text: string) => Math.max(8, text.length > 22 ? Math.ceil(text.length / 2) + 3 : text.length);

/**
 * Every time he opens it, after the calendar: what he means to have done by the end of 2027. Black shutters with the sun
 * behind them. Five quick taps on a goal's own name kills it: the shutter splits open and the daylight gets in, and stays
 * in until 2028. Only the words count. A tap anywhere else goes straight on, because he once killed one by tapping past.
 */
export function KillList({ tree, onClose, onWrite }: { tree: Tree; onClose: () => void; onWrite: () => void }) {
  const goals = goalsOf(tree), [hit, setHit] = useState<{ id: string; n: number }>({ id: "", n: 0 }), [fell, setFell] = useState("");
  const now = useRef({ id: "", n: 0 }), timer = useRef(0), deaf = useRef(0);
  // The end of the tap that closed the calendar mustn't count.
  useEffect(() => { deaf.current = performance.now() + 250; return () => clearTimeout(timer.current); }, []);
  const put = (id: string, n: number) => { now.current = { id, n }; setHit(now.current); };
  const strike = (g: (typeof goals)[number], at: number) => {
    if (at < deaf.current) return;
    if (g.killed) { onClose(); return; }
    const n = now.current.id === g.id ? now.current.n + 1 : 1;
    clearTimeout(timer.current);
    if (n >= HITS) {
      act({ do: "kill", item: g.id, on: true });
      put("", 0);
      setFell(g.id);
      thud(5, true);
      // He is still tapping when it opens: those taps mustn't send him on.
      deaf.current = at + 700;
      return;
    }
    put(g.id, n);
    thud(n);
    timer.current = window.setTimeout(() => { const one = now.current.n === 1; put("", 0); if (one) onClose(); }, n === 1 ? 350 : 900);
  };
  return (
    <main className="kills" aria-label="Kill list" onClick={(e) => { if (!(e.target as HTMLElement).closest("label,button") && e.timeStamp > deaf.current) onClose(); }}>
      <i className="sunrise" aria-hidden />
      {goals.length ? goals.map((g) => { const n = hit.id === g.id ? hit.n : 0; return (
        <div key={g.id} className={`slab${g.killed ? " open" : ""}${fell === g.id ? " fell" : ""}`} style={{ "--n": goals.length, "--wide": Math.max(...goals.map((x) => wide(x.text))), "--hit": n } as React.CSSProperties}>
          {!g.killed || fell === g.id ? <><i className="half" aria-hidden><b>{g.text}</b></i><i className="half low" aria-hidden><b>{g.text}</b></i></> : null}
          <i key={n} className={`glow${n ? " struck" : ""}`} aria-hidden />
          <label><input type="checkbox" onChange={(e) => strike(g, e.timeStamp)} aria-label={`${g.text}${g.killed ? ", done" : ". Five quick taps to kill it"}`} {...{ switch: "" }} /><b>{g.text}</b></label>
          {g.killed && <Tick />}
        </div>
      ); }) : <div className="slab none"><p>What has to be done by the end of 2027?</p><button type="button" className="btn" onClick={onWrite}>Write the list</button></div>}
    </main>
  );
}

/** In Settings: writing the list, and bringing back one he killed by mistake. */
export function Goals({ tree }: { tree: Tree }) {
  const goals = goalsOf(tree), [fresh, setFresh] = useState(uid);
  return (
    <div className="card roomy2 goals">
      {goals.map((g) => <div key={g.id} className="line"><input defaultValue={g.text} maxLength={80} aria-label="Goal" enterKeyHint="done" onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => { const v = e.target.value.trim(); if (v) act({ do: "goal", item: g.id, text: v }); else e.target.value = g.text; }} />{g.killed && <button type="button" className="k on" aria-label={`Bring back ${g.text}`} onClick={() => act({ do: "kill", item: g.id, on: false })}><Tick /></button>}<button type="button" className="x" aria-label={`Remove ${g.text}`} onClick={() => { if (window.confirm(`Take "${g.text}" off the list?`)) act({ do: "goal", item: g.id, text: "" }); }}><Cross /></button></div>)}
      {goals.length < MAX_GOALS && <form key={fresh} className="line" onSubmit={(e) => { e.preventDefault(); (e.currentTarget.elements[0] as HTMLInputElement).blur(); }}><input autoFocus placeholder={goals.length ? "The next one" : "Your first goal for 2027"} maxLength={80} aria-label="New goal" enterKeyHint="next" onBlur={(e) => { if (!act({ do: "goal", item: fresh, text: e.target.value }) && e.target.value.trim()) setFresh(uid()); }} /></form>}
    </div>
  );
}
