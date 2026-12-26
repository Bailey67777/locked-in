"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { moonPhase } from "../rules/sun.ts";
import type { Sky } from "../rules/look.ts";
import { enter, pairWith, skipPairing, type Lock as LockState } from "./store.ts";

const STARS = Array.from({ length: 60 }, (_, i) => { const r = (k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }; return { x: r(1) * 100, y: r(2) * 100, s: 1 + r(3) * 1.6, o: 0.25 + r(4) * 0.6 }; });
const arc = (t: number) => { const b = (p: number, q: number, r: number, s: number) => (1 - t) ** 3 * p + 3 * (1 - t) ** 2 * t * q + 3 * (1 - t) * t * t * r + t ** 3 * s; return { left: `${b(4, 26, 74, 96)}%`, top: `${b(92, 8, 8, 92)}%` }; };

/** The real sky: the sun where it is right now, or the moon as it really looks tonight. */
export function Heavens({ sky, now }: { sky: Sky; now: number }) {
  const phase = moonPhase(now);
  const lit = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  const w = 20 * Math.abs(1 - 2 * lit);
  const waxing = phase < 0.5;
  return (
    <div className="heavens" aria-hidden>
      {sky.scene.dark && STARS.map((s, i) => <i key={i} className="star" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, opacity: s.o }} />)}
      {sky.sun !== null ? (
        <i className="sun" style={arc(sky.sun)} />
      ) : (
        <svg className="moon" style={arc(sky.night ?? 0.5)} viewBox="-22 -22 44 44">
          <circle r="20" fill="#fff" opacity=".1" />
          <path d={`M0 -20A20 20 0 0 ${waxing ? 1 : 0} 0 20A${w} 20 0 0 ${lit > 0.5 === waxing ? 1 : 0} 0 -20Z`} fill="#eef3ff" />
        </svg>
      )}
    </div>
  );
}

const left = (until: number, now: number) => { const s = Math.max(0, Math.ceil((until - now) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export function LockScreen({ lock, sky, now: today }: { lock: LockState; sky: Sky; now: number }) {
  const [typed, setTyped] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const waiting = Boolean(lock.until && lock.until > now);
  useEffect(() => { if (!lock.until) return; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [lock.until]);
  const press = (d: string) => {
    if (lock.busy || waiting || typed.length >= 2) return;
    const next = typed + d;
    setTyped(next);
    if (next.length === 2) void enter(next).then(() => setTyped(""));
  };
  const onKey = useEffectEvent((e: KeyboardEvent) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === "Backspace") setTyped(typed.slice(0, -1)); });
  useEffect(() => { const f = (e: KeyboardEvent) => onKey(e); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);
  return (
    <main className="lock">
      <Heavens sky={sky} now={today} />
      <div className="pad">
        <p className="say" role="status">{waiting ? `Try again in ${left(lock.until!, now)}` : lock.note ?? (lock.left === 1 ? "One try left" : "")}</p>
        <div key={lock.wrong} className={`dots${lock.wrong && !typed ? " no" : ""}`} aria-label={`${typed.length} of 2`}>{[0, 1].map((i) => <i key={i} className={i < typed.length ? "on" : ""} />)}</div>
        <div className={`keys${waiting ? " off" : ""}`}>{["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", ""].map((k, i) => (k ? <button key={i} type="button" onPointerDown={(e) => { e.preventDefault(); press(k); }} onClick={(e) => e.detail === 0 && press(k)} disabled={waiting}>{k}</button> : <span key={i} />))}</div>
      </div>
    </main>
  );
}

export function PairScreen({ sky, now }: { sky: Sky; now: number }) {
  const box = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (code: string) => {
    setBusy(true);
    const r = await pairWith(code);
    setBusy(false);
    if (r !== "ok") setNote(r === "code" ? "That code doesn't work. Each one works once, for a short while." : "No signal. Try again in a moment.");
  };
  // A link with the code after the # pairs by itself; the code is taken out of the address at once.
  useEffect(() => {
    const m = /^#pair=([\w-]{20,30})$/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, "", "/");
    const t = setTimeout(() => void go(m[1]), 0);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="lock pairing">
      <Heavens sky={sky} now={now} />
      <form className="pad" onSubmit={(e) => { e.preventDefault(); void go(box.current?.value ?? ""); }}>
        <h1>Life Right</h1>
        <p>Paste this device&apos;s code. You only do it once.</p>
        <input ref={box} aria-label="Code" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} />
        <p className="say" role="status">{note}</p>
        <button className="btn" disabled={busy}>{busy ? "Pairing" : "Pair"}</button>
        <button type="button" className="quiet" onClick={skipPairing}>Already paired</button>
      </form>
    </main>
  );
}
