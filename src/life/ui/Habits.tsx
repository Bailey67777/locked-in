"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addDays, isLate, longName, weekdayName, type DayKey } from "../rules/days.ts";
import { habitsOn, isTicked, latestHabits, progressOn } from "../rules/habits.ts";
import { iconFor } from "../rules/icons.ts";
import { todosOn } from "../rules/ops.ts";
import { SLOTS, type Tree } from "../rules/types.ts";
import { Cross, Icon, Mic, Tick } from "./bits.tsx";
import { chime } from "./sound.ts";
import { act, getDraft, keepDraft } from "./store.ts";
import { canTalk, listen } from "./talk.ts";
import { Week } from "./Year.tsx";

/** The switch gives a real tap on an iPhone, and is an ordinary checkbox everywhere else. */
const Row = ({ on, label, icon, change }: { on: boolean; label: string; icon?: string; change: (on: boolean) => void }) => (
  <label className={`line${on ? " done" : ""}`}>
    <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} {...{ switch: "" }} />
    {icon && <Icon id={icon} size={19} />}
    <span>{label}</span>
    <i className="k">{on && <Tick />}</i>
  </label>
);

export type Tab = { tree: Tree; today: DayKey; now: number; onDay: (d: DayKey) => void; onSubmit: (d: DayKey) => void };

/** Shuts the day. It shows from nine at night. */
export function Send({ tree, day, onSubmit }: { tree: Tree; day: DayKey; onSubmit: (d: DayKey) => void }) {
  const sent = Boolean(tree.days?.[day]?.submitted);
  return <button type="button" className={`send${sent ? " sent" : ""}`} onClick={() => onSubmit(day)}>{sent ? <><Tick />Submitted</> : "Submit day"}</button>;
}

/** The same top on To do and Habits: the day, and seven rings that count both together. Yesterday's ring opens yesterday, which can still be changed until midday. */
const Top = ({ tree, today, now, onDay, onSubmit }: Tab) => {
  return <>
    <div className="daypick">
      <h1>{weekdayName(today)}</h1>
      {isLate(now) && <Send tree={tree} day={today} onSubmit={onSubmit} />}
    </div>
    <Week tree={tree} today={today} now={now} shown={today} onDay={onDay} />
  </>;
};

/** A day's habits, to tick. */
export function HabitRows({ tree, day, now }: { tree: Tree; day: DayKey; now: number }) {
  const habits = habitsOn(tree, day), list = habits.length ? habits : latestHabits(tree), p = progressOn(tree, day, now);
  return (
    <div className="card" role="group" aria-label="Habits" style={{ "--rows": list.length } as React.CSSProperties}>
      {list.map((h) => (
        <Row key={h.id} on={isTicked(tree.days?.[day], h.id)} label={h.name} icon={iconFor(h)} change={(on) => { if (!act({ do: "tick", day, habit: h.id, on }) && on) chime(p.done + 1, p.done + 1 === p.total); }} />
      ))}
    </div>
  );
}

/** A day's to-dos, to tick. */
export function TodoRows({ tree, day, now }: { tree: Tree; day: DayKey; now: number }) {
  const p = progressOn(tree, day, now);
  return <div className="card" role="group" aria-label="To do">{todosOn(tree, day).map((t) => <Row key={t.slot} on={Boolean(t.done)} label={t.text} change={(on) => { act({ do: "todo-tick", day, slot: t.slot, on }); if (on) chime(p.done + 1, p.done + 1 === p.total); }} />)}</div>;
}

const FIVE = SLOTS.slice(0, 5);
/** He writes these the night before. Until there are five, the empty lines are there to write on, and each turns into one to tick. */
export function TodoList({ tree, today, now }: { tree: Tree; today: DayKey; now: number }) {
  const p = progressOn(tree, today, now), have = tree.todos?.[today] ?? {}, few = todosOn(tree, today).length < 5;
  return <div className="card" role="group" aria-label="To do">{SLOTS.map((slot, i) => {
    const t = have[slot];
    if (t?.text) return <Row key={slot} on={Boolean(t.done)} label={t.text} change={(on) => { act({ do: "todo-tick", day: today, slot, on }); if (on) chime(p.done + 1, p.done + 1 === p.total); }} />;
    if (!few || !FIVE.includes(slot)) return null;
    return <label key={slot} className="line blank"><input maxLength={200} enterKeyHint="next" aria-label={`To-do ${i + 1}`} onBlur={(e) => { if (e.target.value.trim()) act({ do: "todo", day: today, slot, text: e.target.value }); }} onKeyDown={(e) => {
      if (e.key !== "Enter") return;
      const all = [...(e.currentTarget.closest(".card")?.querySelectorAll<HTMLInputElement>(".blank input") ?? [])], next = all[all.indexOf(e.currentTarget) + 1];
      if (next && e.currentTarget.value.trim()) next.focus(); else e.currentTarget.blur();
    }} /><i className="k" /></label>;
  })}</div>;
}

export function Todos(p: Tab) {
  return <section className="home"><Top {...p} /><div className="fit" style={{ "--n": Math.max(10, todosOn(p.tree, p.today).length) } as React.CSSProperties}><TodoList tree={p.tree} today={p.today} now={p.now} /></div></section>;
}

export function Habits(p: Tab) {
  const n = (habitsOn(p.tree, p.today).length || latestHabits(p.tree).length);
  return <section className="home"><Top {...p} /><div className="fit" style={{ "--n": Math.max(10, n) } as React.CSSProperties}><HabitRows tree={p.tree} day={p.today} now={p.now} /></div></section>;
}

export function Submit({ tree, day, onClose }: { tree: Tree; day: DayKey; onClose: () => void }) {
  const next = addDays(day, 1);
  const box = useRef<HTMLTextAreaElement>(null);
  const lines = useRef<(HTMLInputElement | null)[]>([]);
  const stop = useRef<(() => void) | null>(null);
  const [hearing, setHearing] = useState(false);
  const [note, setNote] = useState("");
  const [count, setCount] = useState(0);
  const [empty, setEmpty] = useState(!(getDraft(day)?.text || tree.days?.[day]?.journal));
  // Filled in once: after this the words belong to him, and nothing may change them while he types or talks.
  const [start] = useState(() => ({
    text: getDraft(day)?.text || (tree.days?.[day]?.journal ?? ""),
    // What he already wrote for that day, or else whatever is still unticked, ready to keep or rub out.
    todos: getDraft(day)?.todos ?? (tree.todos?.[next] ? todosOn(tree, next) : todosOn(tree, day).filter((t) => !t.done)).map((t) => t.text),
  }));
  // Five lines, and always one more once they are full.
  const lineCount = Math.min(SLOTS.length, Math.max(5, start.todos.length + 1, count + 1));
  const todosNow = () => lines.current.map((el) => el?.value ?? "");
  const wrote = () => { keepDraft(day, box.current?.value ?? "", todosNow()); setCount(lines.current.reduce((n, el, i) => (el?.value.trim() ? i + 1 : n), 0)); };
  useEffect(() => () => stop.current?.(), []);
  const changed = () => { const v = box.current?.value ?? ""; setEmpty(!v.trim()); keepDraft(day, v, todosNow()); };
  const talk = () => {
    if (hearing) { stop.current?.(); return; }
    setNote("");
    const before = (box.current?.value ?? "").trimEnd();
    const keyboard = () => { setHearing(false); setNote("Tap the mic on your keyboard and talk."); box.current?.focus({ preventScroll: true }); };
    if (!canTalk()) return keyboard();
    flushSync(() => setHearing(true));
    stop.current = listen((t) => { if (box.current) { box.current.value = before ? `${before} ${t}` : t; box.current.scrollTop = 1e6; changed(); } }, () => { setHearing(false); changed(); }, keyboard);
  };
  const send = () => {
    stop.current?.();
    const text = box.current?.value.trim() ?? "";
    if (!text) { box.current?.focus(); return; }
    if (act({ do: "submit", day, text })) { setNote("That day has closed. It stays open until midday the next day."); return; }
    const todos = lines.current.map((el) => el?.value.trim() ?? "").filter(Boolean);
    SLOTS.forEach((slot, i) => act({ do: "todo", day: next, slot, text: todos[i] ?? "" }));
    keepDraft(day, "");
    chime(8, true);
    onClose();
  };
  return (
    <main className="page write">
      <header><h1>{weekdayName(day)}</h1><button type="button" className="x" aria-label="Close" onClick={() => { changed(); onClose(); }}><Cross /></button></header>
      <div className="card paper">
        <textarea ref={box} placeholder="How did it go?" defaultValue={start.text} onInput={changed} aria-label={`Journal for ${longName(day)}`} />
        <button type="button" className={`mic${hearing ? " on" : ""}`} onClick={talk} aria-label={hearing ? "Stop listening" : "Talk"}><Mic /></button>
        <p role="status">{hearing ? "Listening. Tap to stop." : note}</p>
      </div>
      <h1 className="next">To do on {weekdayName(next)}</h1>
      <div className="card lines">{SLOTS.slice(0, lineCount).map((s, i) => <label key={s}><input ref={(el) => { lines.current[i] = el; }} defaultValue={start.todos[i] ?? ""} maxLength={200} onInput={wrote} enterKeyHint={i < lineCount - 1 ? "next" : "done"} onKeyDown={(e) => { if (e.key === "Enter") { if (i < lineCount - 1) lines.current[i + 1]?.focus(); else e.currentTarget.blur(); } }} aria-label={`To-do ${i + 1}`} /><i className="k" /></label>)}</div>
      <button type="button" className="submit" disabled={empty} onClick={send}>Submit day</button>
    </main>
  );
}
