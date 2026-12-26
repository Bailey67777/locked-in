"use client";

import { useEffect, useState } from "react";
import { dateName, daysBetween, type DayKey } from "../rules/days.ts";
import { threeFor } from "../rules/face.ts";
import { todosOn } from "../rules/ops.ts";
import type { Tree } from "../rules/types.ts";
import { testsAhead } from "./Academics.tsx";
import { Tick } from "./bits.tsx";
import { chime } from "./sound.ts";
import { act, weather, type Weather } from "./store.ts";

const away = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days`);
const SKY: [number, string, string][] = [
  [0, "Clear", '<circle cx="12" cy="12" r="4.200"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400"/>'],
  [3, "Cloudy", '<path d="M7 18.500a4 4 0 0 1-.500-8 5.500 5.500 0 0 1 10.700 1.200A3.500 3.500 0 0 1 17 18.500z"/>'],
  [48, "Foggy", '<path d="M4 8h13M7 12h13M4 16h12"/>'],
  [67, "Rain", '<path d="M7 14.500a4 4 0 0 1-.500-8 5.500 5.500 0 0 1 10.700 1.200A3.500 3.500 0 0 1 17 14.500zM8.500 18l-1 2.500M12.500 18l-1 2.500M16.500 18l-1 2.500"/>'],
  [77, "Snow", '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9"/>'],
  [82, "Showers", '<path d="M7 14.500a4 4 0 0 1-.500-8 5.500 5.500 0 0 1 10.700 1.200A3.500 3.500 0 0 1 17 14.500zM8.500 18l-1 2.500M12.500 18l-1 2.500M16.500 18l-1 2.500"/>'],
  [86, "Snow showers", '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9"/>'],
  [99, "Thunder", '<path d="M13.500 2.500L5 13.500h6l-1 8 9-11.500h-6z"/>'],
];

/** Once a day: how yesterday went, and what he needs for today. Tap to go on. */
export function Morning({ tree, today, score, onClose }: { tree: Tree; today: DayKey; score: number | null; onClose: () => void }) {
  const [w, setW] = useState<Weather | null>(null);
  useEffect(() => { let here = true; void weather().then((x) => { if (here) setW(x); }); return () => { here = false; }; }, []);
  const three = threeFor(tree, today), sky = w && (SKY.find(([to]) => w.code <= to) ?? SKY[1]);
  const next = [...testsAhead(tree, today).map((t) => ({ what: t.title, date: t.date })), ...Object.values(tree.oxford?.now ?? {}).flatMap((p) => (p.date && p.date >= today ? [{ what: p.text, date: p.date }] : []))].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2);
  return (
    <button type="button" className="morning" onClick={onClose}>
      <span className="top">
        {score !== null && <span className="mark">{score.toFixed(2)}<small>/10</small></span>}
        {Object.values(three).some((n) => n !== undefined) && <span className="three">{(["face", "body", "posture"] as const).map((k) => <span key={k}><b>{three[k] ?? "–"}</b>{k[0].toUpperCase() + k.slice(1)}</span>)}</span>}
      </span>
      <span className="card today">
        <span className="line sky">{w && sky ? <><svg className="ic" viewBox="0 0 24 24" width={34} height={34} aria-hidden dangerouslySetInnerHTML={{ __html: sky[2] }} /><span><b>{w.now}°, {sky[1].toLowerCase()}</b><small>{w.rain === "now" ? "Raining now" : w.rain ? `Rain from ${w.rain}` : "Dry from here"}</small></span><em>{w.high}° / {w.low}°</em></> : <span><small>{dateName(today)}</small></span>}</span>
        {w && <span className="line"><span>Sun</span><em>{w.up} to {w.down}</em></span>}
        {next.map((n) => <span key={n.what + n.date} className="line"><span>{n.what}</span><em>{away(daysBetween(today, n.date))}</em></span>)}
      </span>
    </button>
  );
}

/** Every time he opens it, after the calendar: today's to-dos and nothing else. */
export function KillList({ tree, today, done, onClose }: { tree: Tree; today: DayKey; done: number; onClose: () => void }) {
  const todos = todosOn(tree, today);
  return (
    <main className="page kill">
      <header><h1>Kill list</h1></header>
      <div className="fit" style={{ "--n": 6 } as React.CSSProperties}>
        <div className="card" style={{ flexGrow: 1 }}>{todos.map((t) => <label key={t.slot} className={`line${t.done ? " done" : ""}`}><input type="checkbox" checked={Boolean(t.done)} onChange={(e) => { act({ do: "todo-tick", day: today, slot: t.slot, on: e.target.checked }); if (e.target.checked) chime(done + 1); }} {...{ switch: "" }} /><span>{t.text}</span><i className="k">{t.done && <Tick />}</i></label>)}</div>
      </div>
      <button type="button" className="btn" onClick={onClose}>Go</button>
    </main>
  );
}
