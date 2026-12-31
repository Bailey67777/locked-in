"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_GOALS } from "../rules/ops.ts";
import type { Goal, Tree } from "../rules/types.ts";
import { Cross, Tick } from "./bits.tsx";
import { Sky } from "./Sky.tsx";
import { thud } from "./sound.ts";
import { act, uid } from "./store.ts";

const HOLD = 30_000;
const goalsOf = (tree: Tree): (Goal & { id: string })[] => Object.entries(tree.goals ?? {}).map(([id, g]) => ({ id, ...g })).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
const LONG = 22;
/** Letters on the longest line: long ones go on two. */
const wide = (text: string) => Math.max(8, text.length > LONG ? Math.ceil(text.length / 2) + 3 : text.length);

/**
 * Every time he opens it, after the calendar: what he means to have done by the end of 2027. A white page with the words cut
 * out of it, and a blue sky going past behind. Holding a goal's own name for thirty seconds finishes it: the sky fills its line
 * from the left while he holds, runs back out if he lets go, and stays until 2028 once it is full. A tap anywhere goes straight on.
 */
export function KillList({ tree, onClose, onWrite }: { tree: Tree; onClose: () => void; onWrite: () => void }) {
  const goals = goalsOf(tree), [held, setHeld] = useState(""), [fell, setFell] = useState("");
  const hold = useRef({ id: "", from: 0 }), timers = useRef<number[]>([]), deaf = useRef(0);
  const letGo = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; hold.current = { id: "", from: 0 }; setHeld(""); }, []);
  useEffect(() => {
    // The end of the tap that closed the calendar mustn't count, and the phone locking lets go.
    deaf.current = performance.now() + 250;
    document.addEventListener("visibilitychange", letGo);
    return () => { letGo(); document.removeEventListener("visibilitychange", letGo); };
  }, [letGo]);
  const start = (g: (typeof goals)[number], at: number) => {
    if (g.killed || at < deaf.current || hold.current.id) return;
    hold.current = { id: g.id, from: at };
    setHeld(g.id);
    timers.current = [...[1, 2, 3, 4].map((n) => window.setTimeout(() => thud(n), (HOLD / 5) * n)), window.setTimeout(() => {
      act({ do: "kill", item: g.id, on: true });
      letGo();
      setFell(g.id);
      thud(5, true);
      // His finger is still down when it fills: lifting it mustn't send him on.
      deaf.current = Infinity;
    }, HOLD)];
  };
  const stop = (at: number) => {
    if (deaf.current === Infinity) { deaf.current = at + 400; return; }
    const quick = hold.current.id && at - hold.current.from < 350;
    letGo();
    if (quick) onClose();
  };
  const size = { "--n": goals.length, "--wide": Math.max(1, ...goals.map((x) => wide(x.text))), "--lines": goals.some((x) => x.text.length > LONG) ? 2 : 1 } as React.CSSProperties;
  return (
    <main className="kills" aria-label="Kill list" onContextMenu={(e) => e.preventDefault()} onClick={(e) => { if (!(e.target as HTMLElement).closest("button") && e.timeStamp > deaf.current) onClose(); }}>
      <Sky />
      {goals.length ? <div className="cut" style={size}>{goals.map((g) => (
        <div key={g.id} className={`goal${g.killed ? " open" : ""}${held === g.id ? " held" : ""}${fell === g.id ? " fell" : ""}`}>
          <button type="button" aria-label={`${g.text}${g.killed ? ", done" : ". Hold for thirty seconds to finish it"}`} onClick={(e) => { if (g.killed && e.timeStamp > deaf.current) onClose(); }}
            onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); start(g, e.timeStamp); }} onPointerUp={(e) => stop(e.timeStamp)} onPointerCancel={(e) => { if (deaf.current === Infinity) deaf.current = e.timeStamp + 400; letGo(); }}
            onKeyDown={(e) => { if (e.key !== " " && e.key !== "Enter") return; e.preventDefault(); if (!e.repeat) start(g, e.timeStamp); }} onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") stop(e.timeStamp); }} onBlur={letGo}><b>{g.text}</b></button>
          {g.killed && <Tick />}
        </div>
      ))}</div> : <div className="empty"><p>What has to be done by the end of 2027?</p><button type="button" className="btn" onClick={onWrite}>Write the list</button></div>}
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
