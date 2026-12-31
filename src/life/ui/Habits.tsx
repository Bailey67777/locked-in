"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addDays, isLate, longName, weekdayName, type DayKey } from "../rules/days.ts";
import { habitsOn, isTicked, isTriple, latestHabits, progressOn } from "../rules/habits.ts";
import { iconFor } from "../rules/icons.ts";
import { todosOn } from "../rules/ops.ts";
import { SLOTS, type Tree } from "../rules/types.ts";
import { Cross, Icon, Mic, Tick } from "./bits.tsx";
import { chime } from "./sound.ts";
import { act, getDraft, keepDraft } from "./store.ts";
import { canTalk, listen } from "./talk.ts";
import { Week } from "./Year.tsx";

/** Makes a to-do count three times. Faint until it is on. */
const Triple = ({ on, change, name }: { on: boolean; change: (on: boolean) => void; name: string }) => <button type="button" className={`x3${on ? " on" : ""}`} aria-pressed={on} aria-label={`Count ${name} three times`} onPointerDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); change(!on); }}>×3</button>;

/** The switch gives a real tap on an iPhone, and is an ordinary checkbox everywhere else. */
const Row = ({ on, label, icon, change, children }: { on: boolean; label: string; icon?: string; change: (on: boolean) => void; children?: React.ReactNode }) => (
  <label className={`line${on ? " done" : ""}`}>
    <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} {...{ switch: "" }} />
    {icon && <Icon id={icon} size={19} />}
    <span>{label}</span>
    {children}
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
        <Row key={h.id} on={isTicked(tree.days?.[day], h.id)} label={h.name} icon={iconFor(h)} change={(on) => { if (!act({ do: "tick", day, habit: h.id, on }) && on) chime(p.done + 1, p.done + 1 === p.total); }}>{isTriple(h) && <span className="x3 on" aria-label="Counts three times">×3</span>}</Row>
      ))}
    </div>
  );
}

/** A day's to-dos, to tick. */
export function TodoRows({ tree, day, now }: { tree: Tree; day: DayKey; now: number }) {
  const p = progressOn(tree, day, now);
  return <div className="card" role="group" aria-label="To do">{todosOn(tree, day).map((t) => <Row key={t.slot} on={Boolean(t.done)} label={t.text} change={(on) => { act({ do: "todo-tick", day, slot: t.slot, on }); if (on) chime(p.done + 1, p.done + 1 === p.total); }}><Triple name={t.text} on={Boolean(t.triple)} change={(on) => act({ do: "todo-triple", day, slot: t.slot, on })} /></Row>)}</div>;
}

const FIVE = SLOTS.slice(0, 5);
/** He writes these the night before. Until there are five, the empty lines are there to write on, and each turns into one to tick. */
export function TodoList({ tree, today, now }: { tree: Tree; today: DayKey; now: number }) {
  const p = progressOn(tree, today, now), have = tree.todos?.[today] ?? {}, few = todosOn(tree, today).length < 5;
  return <div className="card" role="group" aria-label="To do">{SLOTS.map((slot, i) => {
    const t = have[slot];
    if (t?.text) return <Row key={slot} on={Boolean(t.done)} label={t.text} change={(on) => { act({ do: "todo-tick", day: today, slot, on }); if (on) chime(p.done + 1, p.done + 1 === p.total); }}><Triple name={t.text} on={Boolean(t.triple)} change={(on) => act({ do: "todo-triple", day: today, slot, on })} /></Row>;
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

/** One of the two halves of the day: a heading, somewhere to write, and a microphone. */
function Half({ title, lock, about, start, talking, note, box, onTalk, onInput }: { title: string; lock?: boolean; about: string; start: string; talking: boolean; note: string; box: React.RefObject<HTMLTextAreaElement | null>; onTalk: () => void; onInput: () => void }) {
  return (
    <div className="card paper">
      <h2>{title}{lock && <svg className="ic" viewBox="0 0 24 24" aria-hidden><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>}</h2>
      <textarea ref={box} defaultValue={start} onInput={onInput} aria-label={about} />
      <button type="button" className={`mic${talking ? " on" : ""}`} onClick={onTalk} aria-label={talking ? "Stop listening" : `Talk, ${title.toLowerCase()}`}><Mic /></button>
      <p role="status">{talking ? "Listening. Tap to stop." : note}</p>
    </div>
  );
}

/** Shutting the day. The first half is what Claude reads for his mark and his study hours. The second is only for him. */
export function Submit({ tree, day, onClose }: { tree: Tree; day: DayKey; onClose: () => void }) {
  const next = addDays(day, 1);
  const box = useRef<HTMLTextAreaElement>(null), mine = useRef<HTMLTextAreaElement>(null);
  const lines = useRef<(HTMLInputElement | null)[]>([]);
  const stop = useRef<(() => void) | null>(null);
  const [hearing, setHearing] = useState<"" | "claude" | "me">("");
  const [note, setNote] = useState<{ on: "claude" | "me"; say: string }>({ on: "claude", say: "" });
  const [count, setCount] = useState(0);
  // Filled in once: after this the words belong to him, and nothing may change them while he types or talks.
  const [start] = useState(() => {
    const d = getDraft(day), was = tree.days?.[day];
    // What he already wrote for that day, or else whatever is still unticked, ready to keep or rub out.
    const list = tree.todos?.[next] ? todosOn(tree, next) : todosOn(tree, day).filter((t) => !t.done);
    return { text: d?.text || (was?.journal ?? ""), mine: d?.mine || (was?.private ?? ""), todos: d?.todos ?? list.map((t) => t.text), triple: d?.todos ? (d.triple ?? []) : list.map((t) => Boolean(t.triple)) };
  });
  const [triple, setTriple] = useState(start.triple), [empty, setEmpty] = useState(!(start.text.trim() || start.mine.trim()));
  // Five lines, and always one more once they are full.
  const lineCount = Math.min(SLOTS.length, Math.max(5, start.todos.length + 1, count + 1));
  const keep = (x = triple) => keepDraft({ day, text: box.current?.value ?? "", mine: mine.current?.value ?? "", todos: lines.current.map((el) => el?.value ?? ""), triple: x });
  const wrote = () => { keep(); setCount(lines.current.reduce((n, el, i) => (el?.value.trim() ? i + 1 : n), 0)); };
  useEffect(() => () => stop.current?.(), []);
  const changed = () => { setEmpty(!box.current?.value.trim() && !mine.current?.value.trim()); keep(); };
  const talk = (on: "claude" | "me") => {
    const el = on === "me" ? mine : box, was = hearing;
    stop.current?.();
    if (was === on) return;
    setNote({ on, say: "" });
    const before = (el.current?.value ?? "").trimEnd();
    const quiet = () => setHearing((h) => (h === on ? "" : h));
    const keyboard = () => { quiet(); setNote({ on, say: "Tap the mic on your keyboard and talk." }); el.current?.focus({ preventScroll: true }); };
    if (!canTalk()) return keyboard();
    flushSync(() => setHearing(on));
    stop.current = listen((t) => { if (el.current) { el.current.value = before ? `${before} ${t}` : t; el.current.scrollTop = 1e6; changed(); } }, () => { quiet(); changed(); }, keyboard);
  };
  const send = () => {
    stop.current?.();
    if (act({ do: "submit", day, text: box.current?.value.trim() ?? "", mine: mine.current?.value.trim() ?? "" })) { setNote({ on: "claude", say: "That day has closed. It stays open until midday the next day." }); return; }
    const todos = lines.current.map((el, i) => ({ text: el?.value.trim() ?? "", triple: Boolean(triple[i]) })).filter((t) => t.text);
    SLOTS.forEach((slot, i) => { act({ do: "todo", day: next, slot, text: todos[i]?.text ?? "" }); if (todos[i]) act({ do: "todo-triple", day: next, slot, on: todos[i].triple }); });
    keepDraft({ day, text: "" });
    chime(8, true);
    onClose();
  };
  return (
    <main className="page write">
      <header><h1>{weekdayName(day)}</h1><button type="button" className="x" aria-label="Close" onClick={() => { changed(); onClose(); }}><Cross /></button></header>
      <div className="papers">
        <Half title="For Claude" about={`${longName(day)}, for Claude`} start={start.text} box={box} talking={hearing === "claude"} note={note.on === "claude" ? note.say : ""} onTalk={() => talk("claude")} onInput={changed} />
        <Half title="Just for me" lock about={`${longName(day)}, private`} start={start.mine} box={mine} talking={hearing === "me"} note={note.on === "me" ? note.say : ""} onTalk={() => talk("me")} onInput={changed} />
      </div>
      <h1 className="next">To do on {weekdayName(next)}</h1>
      <div className="card lines">{SLOTS.slice(0, lineCount).map((s, i) => <label key={s}><input ref={(el) => { lines.current[i] = el; }} defaultValue={start.todos[i] ?? ""} maxLength={200} onInput={wrote} enterKeyHint={i < lineCount - 1 ? "next" : "done"} onKeyDown={(e) => { if (e.key === "Enter") { if (i < lineCount - 1) lines.current[i + 1]?.focus(); else e.currentTarget.blur(); } }} aria-label={`To-do ${i + 1}`} /><Triple name={`to-do ${i + 1}`} on={Boolean(triple[i])} change={(on) => { const x = SLOTS.map((_, k) => (k === i ? on : Boolean(triple[k]))); setTriple(x); keep(x); }} /></label>)}</div>
      <button type="button" className="submit" disabled={empty} onClick={send}>Submit day</button>
    </main>
  );
}
