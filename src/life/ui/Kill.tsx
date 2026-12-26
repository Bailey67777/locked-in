"use client";

import { useEffect, useRef, useState } from "react";
import { daysBetween, type DayKey } from "../rules/days.ts";
import { MAX_GOALS } from "../rules/ops.ts";
import type { Goal, Tree } from "../rules/types.ts";
import { Cross, Tick } from "./bits.tsx";
import { thud } from "./sound.ts";
import { act, uid } from "./store.ts";

const HITS = 5, END: DayKey = "2027-12-31";
/** When each part of a kill happens, in thousandths of a second. The same times are in life.css. */
const CUT = 420, SPLIT = 860, STAMP = 1300, OVER = 2950;
const goalsOf = (tree: Tree): (Goal & { id: string })[] => Object.entries(tree.goals ?? {}).map(([id, g]) => ({ id, ...g })).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

/**
 * Every time he opens it, after the calendar: what he means to have done by the end of 2027. Five quick taps on one
 * kills it. One tap goes on to Habits, so nothing is ever crossed off by accident. The dead ones stay, ticked, all year.
 */
export function KillList({ tree, today, onClose, onWrite }: { tree: Tree; today: DayKey; onClose: () => void; onWrite: () => void }) {
  const goals = goalsOf(tree), [hit, setHit] = useState<{ id: string; n: number } | null>(null), [fell, setFell] = useState<string | null>(null), [dying, setDying] = useState<string | null>(null);
  const now = useRef<{ id: string; n: number }>({ id: "", n: 0 }), timer = useRef(0), deaf = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const strike = (g: (typeof goals)[number], at: number) => {
    if (at < deaf.current) return;
    if (g.killed) { if (!now.current.n) onClose(); return; }
    const n = now.current.id === g.id ? now.current.n + 1 : 1;
    clearTimeout(timer.current);
    now.current = { id: g.id, n };
    setHit(now.current);
    if (n >= HITS) {
      // Kept before the show starts, so shutting the app in the middle loses nothing.
      act({ do: "kill", item: g.id, on: true });
      now.current = { id: "", n: 0 };
      setHit(null);
      setDying(g.id);
      return;
    }
    thud(n);
    timer.current = window.setTimeout(() => { const one = now.current.n === 1; now.current = { id: "", n: 0 }; setHit(null); if (one) onClose(); }, n === 1 ? 450 : 1000);
  };
  const left = goals.filter((g) => !g.killed).length, victim = goals.find((g) => g.id === dying);
  // He is still tapping when it is over: those taps mustn't send him on.
  const buried = (at: number) => { deaf.current = at + 350; setFell(dying); setDying(null); };
  if (victim) return <Death text={victim.text} left={left} onEnd={buried} />;
  return (
    <main className="kills" onClick={(e) => { if (!(e.target as HTMLElement).closest("label,button") && !now.current.n && e.timeStamp > deaf.current) onClose(); }}>
      <h1>Kill list</h1>
      <p className="till"><b>{Math.max(0, daysBetween(today, END))}</b> days left{goals.length > 0 && <span>{left ? <><b>{left}</b> to kill</> : "All dead"}</span>}</p>
      {goals.length ? (
        <div className="targets" style={{ "--n": goals.length } as React.CSSProperties}>
          {goals.map((g) => { const n = hit?.id === g.id ? hit.n : 0; return (
            <label key={g.id} className={`${g.killed ? "dead" : ""}${fell === g.id ? " fell" : ""}`} data-hit={n || undefined} style={{ "--hit": n / HITS } as React.CSSProperties}>
              <input type="checkbox" onChange={(e) => strike(g, e.timeStamp)} aria-label={`${g.text}${g.killed ? ", done" : ". Five quick taps to kill it"}`} {...{ switch: "" }} />
              <span key={n}><s>{g.text}</s></span>
              {g.killed && <i className="k"><Tick /></i>}
            </label>
          ); })}
        </div>
      ) : <div className="targets none"><p>What has to be done by the end of 2027?</p><button type="button" className="btn" onClick={onWrite}>Write the list</button></div>}
    </main>
  );
}

type Shard = { x: number; y: number; vx: number; vy: number; size: number; turn: number; spin: number; colour: string; born: number };
const clock = () => performance.now();
/** Two cuts, it splits in half, bursts, and the stamp comes down. Nearly three seconds, and nothing can be tapped by mistake meanwhile. */
function Death({ text, left, onEnd }: { text: string; left: number; onEnd: (at: number) => void }) {
  const box = useRef<HTMLCanvasElement>(null), end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  useEffect(() => {
    const el = box.current, x = el?.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)").matches, from = clock();
    const later = [[0, () => thud(1)], [CUT, () => thud(3)], [CUT + 190, () => thud(3)], [SPLIT, () => thud(5, true)], [STAMP, () => thud(5, true)], [still ? 1300 : OVER, () => end.current(clock())]].map(([ms, f]) => window.setTimeout(f as () => void, ms as number));
    let frame = 0;
    if (el && x && !still) {
      const W = el.clientWidth, H = el.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      el.width = W * dpr;
      el.height = H * dpr;
      x.scale(dpr, dpr);
      const COLOURS = ["#f3170f", "#ff5a36", "#ffffff", "#8f0b08", "#ffb199"], all: Shard[] = [];
      const burst = (many: number, born: number, fast: number) => { for (let i = 0; i < many; i++) { const a = Math.random() * Math.PI * 2, v = fast * (0.25 + Math.random()); all.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.6, y: H / 2 + (Math.random() - 0.5) * 60, vx: Math.cos(a) * v, vy: Math.sin(a) * v - fast * 0.35, size: 5 + Math.random() * 24, turn: a, spin: (Math.random() - 0.5) * 16, colour: COLOURS[i % COLOURS.length], born }); } };
      burst(110, SPLIT, 900);
      burst(60, STAMP, 1200);
      const draw = () => {
        const t = clock() - from;
        x.clearRect(0, 0, W, H);
        for (const s of all) {
          const age = (t - s.born) / 1000;
          if (age < 0 || age > 1.9) continue;
          const slow = (1 - Math.exp(-1.6 * age)) / 1.6;
          x.save();
          x.globalAlpha = Math.max(0, 1 - age / 1.9);
          x.translate(s.x + s.vx * slow, s.y + s.vy * slow + 620 * age * age);
          x.rotate(s.turn + s.spin * age);
          x.fillStyle = s.colour;
          x.beginPath();
          x.moveTo(0, -s.size);
          x.lineTo(s.size * 0.5, s.size * 0.55);
          x.lineTo(-s.size * 0.34, s.size * 0.3);
          x.fill();
          x.restore();
        }
        // The ring that runs out from under the stamp.
        const ring = (t - STAMP) / 620;
        if (ring > 0 && ring < 1) { x.strokeStyle = `rgba(255,60,40,${1 - ring})`; x.lineWidth = 26 * (1 - ring); x.beginPath(); x.arc(W / 2, H / 2, ring ** 0.55 * H * 0.75, 0, Math.PI * 2); x.stroke(); }
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    }
    return () => { cancelAnimationFrame(frame); later.forEach(clearTimeout); };
  }, []);
  const size = { "--long": Math.max(...text.split(" ").map((w) => w.length), 5) } as React.CSSProperties;
  return (
    <main className="kills death" style={size} role="status" aria-label={`${text}: killed`}>
      <div className="victim" aria-hidden><b className="whole">{text}</b><b className="half a">{text}</b><b className="half b">{text}</b></div>
      <i className="cut one" /><i className="cut two" />
      <canvas ref={box} aria-hidden />
      <div className="stamp" aria-hidden><b>{left ? "Killed" : "All dead"}</b></div>
      {left > 0 && <p className="next">{left} to go</p>}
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
