"use client";

import { useState } from "react";
import { dateName, daysBetween, longName, type DayKey } from "../rules/days.ts";
import { MAX_MOVES, MAX_SETS, doneLifts, lastSets, liveLift, minutes, movesDone, newBests, routinesOf, setsDone, topSet, volume, type Known } from "../rules/gym.ts";
import type { Lift, LiftSet, Tree } from "../rules/types.ts";
import { Cross, Tick } from "./bits.tsx";
import { chime } from "./sound.ts";
import { act, uid } from "./store.ts";

const clock = () => Date.now();
const kilos = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 1 });
const Top = ({ title, onClose }: { title: string; onClose: () => void }) => <header><h1>{title}</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>;

export type GymView = { is: "start" } | { is: "lift"; id: string } | { is: "stats"; after?: string } | { is: "routine"; id: string | null; then: "start" | "stats" } | null;

/** In Health: one button to start, and the way to his stats. */
export function GymCard({ tree, now, go }: { tree: Tree; now: number; go: (v: GymView) => void }) {
  const live = liveLift(tree, now);
  return (
    <div className="gymcard">
      <button type="button" className="btn grey" onClick={() => go(live ? { is: "lift", id: live.id } : { is: "start" })}>{live ? `Carry on: ${live.name}` : "Start lift"}</button>
      <button type="button" className="btn soft" onClick={() => go({ is: "stats" })}>Stats</button>
    </div>
  );
}

export function Gym({ tree, today, now, view, go }: { tree: Tree; today: DayKey; now: number; view: NonNullable<GymView>; go: (v: GymView) => void }) {
  if (view.is === "start") return <Start tree={tree} today={today} go={go} />;
  if (view.is === "routine") return <Edit key={view.id ?? "new"} tree={tree} id={view.id} onClose={() => go({ is: view.then })} />;
  if (view.is === "stats") return <Stats tree={tree} today={today} after={view.after} go={go} />;
  const lift = doneLifts(tree).concat(liveLift(tree, now) ?? []).find((l) => l.id === view.id);
  return lift && !lift.to ? <Lifting key={lift.id} tree={tree} lift={lift} now={now} go={go} /> : <Stats tree={tree} today={today} after={view.id} go={go} />;
}

function Start({ tree, today, go }: { tree: Tree; today: DayKey; go: (v: GymView) => void }) {
  const all = routinesOf(tree), done = doneLifts(tree);
  const start = (r: (typeof all)[number]) => {
    const id = uid();
    // Every set starts from what he did last time.
    const moves = r.moves.map((m) => { const last = lastSets(tree, m.name); return { name: m.name, sets: Array.from({ length: m.sets }, (_, i): LiftSet => { const s = last[i] ?? last.at(-1); return [s?.[0] ?? 0, s?.[1] ?? 0, 0]; }) }; });
    act({ do: "lift", item: id, lift: { routine: r.id, name: r.name, day: today, from: clock(), moves } });
    go({ is: "lift", id });
  };
  return (
    <div className="cover">
      <Top title="Start" onClose={() => go(null)} />
      <div className="scroll">
        <div className="card roomy2">
          {all.map((r) => { const last = done.filter((l) => l.routine === r.id).at(-1), n = last ? daysBetween(last.day, today) : 0; return <button key={r.id} type="button" className="line test" onClick={() => start(r)}><span><b>{r.name}</b><small>{r.moves.length ? r.moves.map((m) => m.name).join(", ") : "Just the time"}</small></span><em>{last ? (n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`) : ""}</em></button>; })}
          <button type="button" className="line add" onClick={() => go({ is: "routine", id: null, then: "start" })}><span>New routine</span></button>
        </div>
      </div>
    </div>
  );
}

/** One exercise on the screen at a time. Every change is kept straight away, so locking the phone between sets loses nothing. */
function Lifting({ tree, lift, now, go }: { tree: Tree; lift: Known; now: number; go: (v: GymView) => void }) {
  const [moves, setMoves] = useState(() => (lift.moves ?? []).map((m) => ({ name: m.name, sets: m.sets ?? [] })));
  const [at, setAt] = useState(() => Math.max(0, moves.findIndex((m) => m.sets.some((s) => !s[2]))));
  const [adding, setAdding] = useState(false);
  const { id, ...rest } = lift, m = moves[at];
  const keep = (next: typeof moves, more: Partial<Lift> = {}) => { setMoves(next); act({ do: "lift", item: id, lift: { ...rest, moves: next, ...more } }); };
  const sets = (f: (s: LiftSet[]) => LiftSet[]) => keep(moves.map((x, i) => (i === at ? { ...x, sets: f(x.sets) } : x)));
  const change = (i: number, k: 0 | 1, v: string) => { const n = Math.min(1000, Math.max(0, Number(v.replace(",", ".")) || 0)); sets((all) => all.map((s, j) => (j === i || (j > i && !s[2] && s[k] === all[i][k]) ? (k ? [s[0], Math.round(n), s[2]] : [n, s[1], s[2]]) : s))); };
  const finish = () => { chime(8, true); keep(moves, { to: clock() }); go({ is: "stats", after: id }); };
  const last = m ? lastSets(tree, m.name) : [];
  return (
    <div className="cover lifting">
      <Top title={m?.name ?? lift.name} onClose={() => go(null)} />
      <p className="sub">{m ? `${lift.name}, ${at + 1} of ${moves.length}` : `${minutes(lift, now)} min so far`}{last.length > 0 && `. Last time ${last.map((s) => `${kilos(s[0])}×${s[1]}`).join(", ")}`}</p>
      <div className="scroll">
        {m && (
          <div className="card sets">
            <p className="heads"><span>Set</span><span>kg</span><span>Reps</span><span /></p>
            {m.sets.map((s, i) => (
              <div key={`${at}-${i}`} className={`set${s[2] ? " done" : ""}`}>
                <b>{i + 1}</b>
                <input key={`k${s[0]}`} defaultValue={s[0] || ""} placeholder="0" inputMode="decimal" onFocus={(e) => e.currentTarget.select()} onBlur={(e) => change(i, 0, e.target.value)} aria-label={`Set ${i + 1}, kilos`} />
                <input key={`r${s[1]}`} defaultValue={s[1] || ""} placeholder="0" inputMode="numeric" onFocus={(e) => e.currentTarget.select()} onBlur={(e) => change(i, 1, e.target.value)} aria-label={`Set ${i + 1}, reps`} />
                <button type="button" aria-label={`Set ${i + 1} done`} aria-pressed={Boolean(s[2])} onClick={() => { if (!s[2]) chime(3); sets((all) => all.map((x, j) => (j === i ? [x[0], x[1], x[2] ? 0 : 1] : x))); }}><i className="k">{Boolean(s[2]) && <Tick />}</i></button>
              </div>
            ))}
            <div className="two"><button type="button" className="quiet" disabled={m.sets.length < 2} onClick={() => sets((all) => all.slice(0, -1))}>One set less</button><button type="button" className="quiet" disabled={m.sets.length >= MAX_SETS} onClick={() => sets((all) => [...all, [all.at(-1)?.[0] ?? 0, all.at(-1)?.[1] ?? 0, 0]])}>One set more</button></div>
          </div>
        )}
        {adding ? <form className="card form" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("name") ?? "").trim(); setAdding(false); if (!v) return; const l = lastSets(tree, v); keep([...moves, { name: v, sets: l.length ? l.map((s): LiftSet => [s[0], s[1], 0]) : [[0, 0, 0], [0, 0, 0], [0, 0, 0]] }]); setAt(moves.length); }}><input name="name" autoFocus placeholder="Exercise" maxLength={60} aria-label="Exercise" /></form> : moves.length < MAX_MOVES && <button type="button" className="quiet" onClick={() => setAdding(true)}>Add an exercise</button>}
      </div>
      <div className="two">
        <button type="button" className="btn soft" disabled={at < 1} onClick={() => setAt(at - 1)}>Back</button>
        {at < moves.length - 1 ? <button type="button" className="btn" onClick={() => setAt(at + 1)}>Next</button> : <button type="button" className="btn" onClick={finish}>Finish</button>}
      </div>
      <button type="button" className="quiet" onClick={() => { if (at < moves.length - 1) return finish(); if (window.confirm("Throw this one away?")) { act({ do: "lift", item: id, lift: null }); go(null); } }}>{at < moves.length - 1 ? "Finish early" : "Throw it away"}</button>
    </div>
  );
}

const Num = ({ n, unit, label }: { n: string; unit?: string; label: string }) => <div><b>{n}{unit && <small>{unit}</small>}</b><span>{label}</span></div>;

/** Everything he has lifted, and his routines. Straight after a lift, that one comes first. */
function Stats({ tree, today, after, go }: { tree: Tree; today: DayKey; after?: string; go: (v: GymView) => void }) {
  const all = doneLifts(tree), it = after ? all.find((l) => l.id === after) : undefined, names = movesDone(tree), routines = routinesOf(tree);
  const [pick, setPick] = useState("");
  const move = names.includes(pick) ? pick : ((it?.moves ?? []).find((m) => names.includes(m.name))?.name ?? names[0]);
  const bests = it ? newBests(tree, it) : [], month = all.filter((l) => l.day.slice(0, 7) === today.slice(0, 7)).length;
  return (
    <div className="cover">
      <Top title={it ? it.name : "Stats"} onClose={() => go(null)} />
      <div className="scroll fitted">
        {it && <div className="card nums"><Num n={String(minutes(it))} unit=" min" label="Time" /><Num n={String(setsDone(it))} label="Sets" /><Num n={kilos(volume(it))} unit=" kg" label="Lifted" /></div>}
        {bests.length > 0 && <p className="bests">New best{bests.length > 1 && "s"}: {bests.map((b) => `${b.name} ${kilos(b.set[0])}×${b.set[1]}`).join(", ")}</p>}
        <div className="card nums"><Num n={String(all.length)} label="Lifts" /><Num n={String(month)} label="This month" /><Num n={kilos(Math.round(all.reduce((n, l) => n + volume(l), 0) / 100) / 10)} unit=" t" label="Lifted, ever" /></div>
        {move && <Heaviest lifts={all} names={names} move={move} onPick={setPick} />}
        <div className="card">
          {routines.map((r) => <button key={r.id} type="button" className="line" onClick={() => go({ is: "routine", id: r.id, then: "stats" })}><span>{r.name}</span><em>{r.moves.length ? `${r.moves.length} exercise${r.moves.length > 1 ? "s" : ""}` : "Just the time"}</em></button>)}
          <button type="button" className="line add" onClick={() => go({ is: "routine", id: null, then: "stats" })}><span>New routine</span></button>
        </div>
      </div>
    </div>
  );
}

function Heaviest({ lifts, names, move, onPick }: { lifts: Known[]; names: string[]; move: string; onPick: (m: string) => void }) {
  const points = lifts.flatMap((l) => { const s = topSet(l, move); return s ? [{ day: l.day, kg: s[0], reps: s[1] }] : []; }).slice(-20), end = points[points.length - 1];
  const high = Math.max(...points.map((p) => p.kg)), low = Math.min(...points.map((p) => p.kg)), pad = Math.max(2.5, (high - low) * 0.2), top = high + pad, floor = Math.max(0, low - pad);
  const x = (i: number) => 40 + (points.length > 1 ? (i / (points.length - 1)) * 264 : 132), y = (kg: number) => 10 + ((top - kg) / Math.max(1, top - floor)) * 96;
  return (
    <div className="card graph">
      <div className="heavy"><select value={move} onChange={(e) => onPick(e.target.value)} aria-label="Exercise">{names.map((n) => <option key={n}>{n}</option>)}</select><b>{kilos(end.kg)} kg × {end.reps}</b></div>
      <svg viewBox="0 0 320 116" role="img" aria-label={`Heaviest set of ${move}, lift by lift`}>
        {[high, low].filter((v, i, a) => a.indexOf(v) === i).map((v) => <g key={v}><line x1="40" x2="312" y1={y(v)} y2={y(v)} /><text x="34" y={y(v) + 4}>{kilos(v)}</text></g>)}
        <g style={{ color: "var(--go)" }}>{points.length > 1 && <polyline points={points.map((p, i) => `${x(i)},${y(p.kg)}`).join(" ")} />}{points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.kg)} r="4.500"><title>{`${longName(p.day)}: ${kilos(p.kg)} kg × ${p.reps}`}</title></circle>)}</g>
      </svg>
      <p className="ends"><span>{dateName(points[0].day)}</span>{points.length > 1 && <span>{dateName(end.day)}</span>}</p>
    </div>
  );
}

function Edit({ tree, id, onClose }: { tree: Tree; id: string | null; onClose: () => void }) {
  const was = id ? tree.gym?.routines?.[id] : undefined;
  const [item] = useState(() => id ?? uid());
  const [name, setName] = useState(was?.name ?? "");
  const [moves, setMoves] = useState(() => [...(was?.moves ?? []), { name: "", sets: 3 }]);
  const set = (i: number, m: Partial<{ name: string; sets: number }>) => setMoves((all) => { const n = all.map((x, j) => (j === i ? { ...x, ...m } : x)); return n.at(-1)?.name.trim() && n.length < MAX_MOVES ? [...n, { name: "", sets: 3 }] : n; });
  const save = () => { if (!name.trim()) return; act({ do: "routine", item, name, moves: moves.filter((m) => m.name.trim()) }); onClose(); };
  return (
    <div className="cover">
      <Top title={was ? "Edit routine" : "New routine"} onClose={onClose} />
      <div className="card form"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, like Push" maxLength={40} aria-label="Name of the routine" /></div>
      <div className="scroll">
        <div className="card">
          {moves.map((m, i) => (
            <div key={i} className="line feel moverow">
              <input value={m.name} onChange={(e) => set(i, { name: e.target.value })} placeholder={i ? "Next exercise" : "Exercise, like Bench press"} maxLength={60} aria-label={`Exercise ${i + 1}`} />
              {m.name.trim() && <div className="count2"><button type="button" aria-label="One set less" disabled={m.sets < 2} onClick={() => set(i, { sets: m.sets - 1 })}>−</button><b>{m.sets}</b><button type="button" aria-label="One set more" disabled={m.sets >= MAX_SETS} onClick={() => set(i, { sets: m.sets + 1 })}>+</button></div>}
            </div>
          ))}
        </div>
        <p className="sub">The number is how many sets. Leave the exercises empty for something like squash, and it just keeps the time.</p>
      </div>
      <button type="button" className="btn" disabled={!name.trim()} onClick={save}>Save</button>
      {was && <button type="button" className="quiet" onClick={() => { if (window.confirm(`Remove ${was.name}? Your past lifts stay.`)) { act({ do: "routine", item, name: "", moves: [] }); onClose(); } }}>Remove</button>}
    </div>
  );
}
