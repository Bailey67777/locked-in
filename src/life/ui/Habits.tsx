"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addDays, longName, weekdayName, type DayKey } from "../rules/days.ts";
import { habitsOn, isTicked, latestHabits, progressOn } from "../rules/habits.ts";
import { iconFor } from "../rules/icons.ts";
import { todosOn } from "../rules/ops.ts";
import { SLOTS, type Tree } from "../rules/types.ts";
import { Cross, Icon, Lock, Mic, Tick, minsSecs } from "./bits.tsx";
import { chime, thud } from "./sound.ts";
import { act, getDraft, keepDraft, sendTalk, talkKeeper } from "./store.ts";
import { canDoBoth, canTalk, listen, tape, type Tape, type Taped } from "./talk.ts";
import { Week } from "./Year.tsx";

const HELD = 480;
/**
 * The switch gives a real tap on an iPhone, and is an ordinary checkbox everywhere else. Holding a to-do makes it count three
 * times, or once again: its circle goes green, and nothing else marks it.
 */
function Row({ on, label, icon, change, triple, onTriple }: { on: boolean; label: string; icon?: string; change: (on: boolean) => void; triple?: boolean; onTriple?: (on: boolean) => void }) {
  const press = useRef({ t: 0, x: 0, y: 0, held: false });
  const drop = () => clearTimeout(press.current.t);
  const down = (e: React.PointerEvent) => {
    if (!onTriple) return;
    drop();
    press.current = { t: window.setTimeout(() => { press.current.held = true; thud(2); onTriple(!triple); }, HELD), x: e.clientX, y: e.clientY, held: false };
  };
  const move = (e: React.PointerEvent) => { if (Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 9) drop(); };
  // Letting go after holding mustn't tick it as well.
  const click = (e: React.MouseEvent) => { if (!press.current.held) return; e.preventDefault(); e.stopPropagation(); window.setTimeout(() => { press.current.held = false; }, 30); };
  useEffect(() => () => clearTimeout(press.current.t), []);
  return (
    <label className={`line${on ? " done" : ""}${triple ? " triple" : ""}`} aria-description={onTriple ? `Hold to count it ${triple ? "once" : "three times"}` : undefined} onPointerDown={down} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onContextMenu={(e) => { if (onTriple) e.preventDefault(); }} onClickCapture={click}>
      <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} {...{ switch: "" }} />
      {icon && <Icon id={icon} size={19} />}
      <span>{label}</span>
      <i className="k">{on && <Tick />}</i>
    </label>
  );
}

export type Tab = { tree: Tree; today: DayKey; now: number; onDay: (d: DayKey) => void };

/** The same top on To do and Habits: the day, and seven rings that count both together. Yesterday's ring opens yesterday, which can still be changed until midday. */
const Top = ({ tree, today, now, onDay }: Tab) => {
  return <>
    <div className="daypick">
      <h1>{weekdayName(today)}</h1>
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
  return <div className="card" role="group" aria-label="To do">{todosOn(tree, day).map((t) => <Row key={t.slot} on={Boolean(t.done)} label={t.text} change={(on) => { act({ do: "todo-tick", day, slot: t.slot, on }); if (on) chime(p.done + 1, p.done + 1 === p.total); }} triple={t.triple} onTriple={(on) => act({ do: "todo-triple", day, slot: t.slot, on })} />)}</div>;
}

const FIVE = SLOTS.slice(0, 5);
/** He writes these the night before. Until there are five, the empty lines are there to write on, and each turns into one to tick. */
export function TodoList({ tree, today, now }: { tree: Tree; today: DayKey; now: number }) {
  const p = progressOn(tree, today, now), have = tree.todos?.[today] ?? {}, few = todosOn(tree, today).length < 5;
  return <div className="card" role="group" aria-label="To do">{SLOTS.map((slot, i) => {
    const t = have[slot];
    if (t?.text) return <Row key={slot} on={Boolean(t.done)} label={t.text} change={(on) => { act({ do: "todo-tick", day: today, slot, on }); if (on) chime(p.done + 1, p.done + 1 === p.total); }} triple={t.triple} onTriple={(on) => act({ do: "todo-triple", day: today, slot, on })} />;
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

/**
 * Shutting the day, in one go. He talks, and it goes to Claude for his mark and his study hours. When he presses Personal he can
 * carry straight on, and from there it is only his. It reads as one piece, but the two are kept apart (see `withoutPrivate`).
 */
export function Submit({ tree, day, onClose }: { tree: Tree; day: DayKey; onClose: () => void }) {
  const next = addDays(day, 1);
  const open = useRef<HTMLTextAreaElement>(null), mine = useRef<HTMLTextAreaElement>(null);
  const lines = useRef<(HTMLInputElement | null)[]>([]);
  const hush = useRef<(() => void) | null>(null), rolling = useRef<Tape | null>(null), starting = useRef(false), here = useRef(true), both = useRef(false);
  const keeper = useRef<ReturnType<typeof talkKeeper> | null>(null);
  /** How many recordings of this day there are. */
  const got = useRef(Object.keys(tree.days?.[day]?.talks ?? {}).length);
  const [secs, setSecs] = useState(0);
  /** What has been heard since he pressed the microphone, and how it is shared out between the two parts. */
  const ear = useRef({ words: [] as string[], from: 0, before: "", mine: false, live: false });
  const [hearing, setHearing] = useState(false);
  const [note, setNote] = useState("");
  const [count, setCount] = useState(0);
  // Filled in once: after this the words belong to him, and nothing may change them while he types or talks.
  const [start] = useState(() => {
    const d = getDraft(day), was = tree.days?.[day];
    // What he already wrote for that day, or else whatever is still unticked, ready to keep or rub out.
    const list = tree.todos?.[next] ? todosOn(tree, next) : todosOn(tree, day).filter((t) => !t.done);
    return { text: d?.text || (was?.journal ?? ""), mine: d?.mine || (was?.private ?? ""), todos: d?.todos ?? list.map((t) => t.text), triple: d?.todos ? (d.triple ?? []) : list.map((t) => Boolean(t.triple)) };
  });
  const [personal, setPersonal] = useState(Boolean(start.mine)), [now, setNow] = useState<"claude" | "me">(start.mine ? "me" : "claude");
  const [triple, setTriple] = useState(start.triple), [empty, setEmpty] = useState(!(start.text.trim() || start.mine.trim() || Object.keys(tree.days?.[day]?.talks ?? {}).length));
  // Five lines, and always one more once they are full.
  const lineCount = Math.min(SLOTS.length, Math.max(5, start.todos.length + 1, count + 1));
  const said = () => ({ text: open.current?.value.trim() ?? "", mine: mine.current?.value.trim() ?? "" });
  const keep = (x = triple) => keepDraft({ day, ...said(), todos: lines.current.map((el) => el?.value ?? ""), triple: x });
  // Today's leftovers are only offered: they become tomorrow's when he submits, or once he has touched the list.
  const touched = useRef(Boolean(getDraft(day)?.todos));
  const wrote = () => { touched.current = true; keep(); setCount(lines.current.reduce((n, el, i) => (el?.value.trim() ? i + 1 : n), 0)); };
  const changed = () => { const s = said(); setEmpty(!s.text && !s.mine && !got.current); keep(); };
  const aim = (me: boolean) => { const el = me ? mine.current : open.current; ear.current = { ...ear.current, from: ear.current.words.length, before: el?.value.trimEnd() ?? "", mine: me }; setNow(me ? "me" : "claude"); };
  // Whatever was heard before he pressed it stays where it is. Nothing said after it can end up in Claude's part.
  const toPersonal = () => { rolling.current?.turn(true); flushSync(() => setPersonal(true)); aim(true); if (!hearing) mine.current?.focus({ preventScroll: true }); };
  const keyboard = () => { setHearing(false); setNote("Tap the mic on your keyboard and talk."); (ear.current.mine ? mine : open).current?.focus({ preventScroll: true }); };
  /** Words as he speaks, where the browser can do that. With the sound being kept as well, it starts again after a silence. */
  const words = (taping: boolean) => {
    ear.current.words = [];
    aim(ear.current.mine);
    ear.current.live = true;
    hush.current = listen((t) => {
      const e = ear.current, el = e.mine ? mine.current : open.current;
      e.words = t.split(/\s+/).filter(Boolean);
      const fresh = e.words.slice(e.from).join(" ");
      if (el && fresh) { el.value = e.before ? `${e.before} ${fresh}` : fresh; el.scrollTop = 1e6; changed(); }
    }, () => {
      if (taping && rolling.current && here.current) return words(true);
      ear.current.live = false;
      if (!taping) { setHearing(false); changed(); }
    }, () => { ear.current.live = false; if (!taping) keyboard(); });
  };
  /** One recording is done: locked on the phone first, and then sent. */
  const kept = async (t: Taped) => {
    if (t.secs < 1.5) return;
    got.current += 1;
    const safe = await keeper.current?.(t.blob, { day, secs: t.secs, from: t.from, mine: t.mine, heard: both.current && ear.current.live }, `talk:${t.from}`);
    if (here.current) { changed(); setNote(safe ? "Saving" : "Your phone couldn't keep that one."); }
    if (safe) { const sent = await sendTalk(); if (here.current) setNote(sent ? "Saved" : "No signal. It's safe on your phone."); }
  };
  const stopAll = () => { rolling.current?.stop(); rolling.current = null; hush.current?.(); hush.current = null; };
  const talk = async () => {
    if (starting.current) return;
    if (hearing) { stopAll(); setHearing(false); changed(); return; }
    setNote("");
    ear.current.mine = now === "me";
    starting.current = true;
    keeper.current = talkKeeper();
    const t = await tape(ear.current.mine, (x) => void kept(x), () => { rolling.current = null; hush.current?.(); if (here.current) { setHearing(false); changed(); } });
    starting.current = false;
    if (!here.current) return t?.stop();
    if (!t && !canTalk()) return keyboard();
    rolling.current = t;
    both.current = Boolean(t) && canDoBoth();
    setSecs(0);
    setHearing(true);
    if (!t || both.current) words(Boolean(t));
  };
  // The phone locking or another app opening stops it, and what he said so far is kept.
  useEffect(() => {
    here.current = true;
    const hide = () => { if (document.hidden && rolling.current) { rolling.current.stop(); rolling.current = null; hush.current?.(); hush.current = null; setHearing(false); } };
    document.addEventListener("visibilitychange", hide);
    return () => { here.current = false; document.removeEventListener("visibilitychange", hide); rolling.current?.stop(); hush.current?.(); };
  }, []);
  useEffect(() => { if (!hearing) return; const from = Date.now(), t = setInterval(() => setSecs(Math.floor((Date.now() - from) / 1000)), 500); return () => clearInterval(t); }, [hearing]);
  const saveTodos = () => {
    const todos = lines.current.map((el, i) => ({ text: el?.value.trim() ?? "", triple: Boolean(triple[i]) })).filter((t) => t.text);
    SLOTS.forEach((slot, i) => { act({ do: "todo", day: next, slot, text: todos[i]?.text ?? "" }); if (todos[i]) act({ do: "todo-triple", day: next, slot, on: todos[i].triple }); });
  };
  // Closing it keeps everything he put in, so the day can submit itself at ten with all of it.
  const close = () => { stopAll(); if (!act({ do: "journal", day, ...said() })) { if (touched.current) saveTodos(); keepDraft({ day, text: "" }); } onClose(); };
  const send = () => {
    stopAll();
    if (act({ do: "submit", day, ...said(), ...(got.current || hearing ? { talked: true } : {}) })) { setNote("That day has closed. It stays open until midday the next day."); return; }
    saveTodos();
    keepDraft({ day, text: "" });
    chime(8, true);
    onClose();
  };
  return (
    <main className="page write">
      <header><h1>{weekdayName(day)}</h1><button type="button" className="x" aria-label="Close" onClick={close}><Cross /></button></header>
      <div className={`card paper${personal ? " both" : ""}`}>
        <textarea ref={open} defaultValue={start.text} onInput={changed} onFocus={() => { if (!hearing) setNow("claude"); }} aria-label={`${longName(day)}, for Claude`} />
        <div className="mine" hidden={!personal}>
          <h2><Lock />Personal</h2>
          <textarea ref={mine} defaultValue={start.mine} onInput={changed} onFocus={() => { if (!hearing) setNow("me"); }} aria-label={`${longName(day)}, personal. Claude never gets this`} />
        </div>
        <footer>
          {now === "claude" && <button type="button" className="tome" onClick={toPersonal}><Lock />Personal</button>}
          <p role="status">{hearing ? `${now === "me" ? "Only you" : "For Claude"} ${minsSecs(secs)}` : note}</p>
          <button type="button" className={`mic${hearing ? " on" : ""}`} onClick={() => void talk()} aria-label={hearing ? "Stop listening" : "Talk"}><Mic /></button>
        </footer>
      </div>
      <h1 className="next">To do on {weekdayName(next)}</h1>
      <div className="card lines">{SLOTS.slice(0, lineCount).map((s, i) => <label key={s} className={triple[i] ? "triple" : ""}><input ref={(el) => { lines.current[i] = el; }} defaultValue={start.todos[i] ?? ""} maxLength={200} onInput={wrote} enterKeyHint={i < lineCount - 1 ? "next" : "done"} onKeyDown={(e) => { if (e.key === "Enter") { if (i < lineCount - 1) lines.current[i + 1]?.focus(); else e.currentTarget.blur(); } }} aria-label={`To-do ${i + 1}`} /><button type="button" className="k" aria-pressed={Boolean(triple[i])} aria-label={`Count to-do ${i + 1} three times`} onClick={() => { const x = SLOTS.map((_, k) => (k === i ? !triple[k] : Boolean(triple[k]))); touched.current = true; setTriple(x); keep(x); }} /></label>)}</div>
      <button type="button" className="submit" disabled={empty && !hearing} onClick={send}>Submit day</button>
    </main>
  );
}
