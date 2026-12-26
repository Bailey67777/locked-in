"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addDays, isOpen, londonClock, longName, weekdayName, type DayKey } from "../rules/days.ts";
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

/** From half past nine at night until the day turns at four. */
const isLate = (now: number) => { const c = londonClock(now); return c.h < 4 || c.h > 21 || (c.h === 21 && c.mi >= 30); };

export function Habits({ tree, today, now, onDay, onSubmit }: { tree: Tree; today: DayKey; now: number; onDay: (d: DayKey) => void; onSubmit: (d: DayKey) => void }) {
  const yesterday = addDays(today, -1);
  const [pick, setPick] = useState<DayKey | null>(null);
  // Yesterday stays within reach until midday, as long as it hasn't been submitted.
  const canBack = isOpen(yesterday, now) && !tree.days?.[yesterday]?.submitted && habitsOn(tree, yesterday).length > 0;
  const day = pick === yesterday && canBack ? yesterday : today;
  const habits = habitsOn(tree, day);
  const list = habits.length ? habits : latestHabits(tree);
  const record = tree.days?.[day];
  const p = progressOn(tree, day, now);
  const todos = todosOn(tree, day);
  const offer = day === yesterday || isLate(now);
  return (
    <section className="home">
      <div className="daypick">
        <h1><button type="button" onClick={() => setPick(null)} className={day === today ? "on" : ""}>{weekdayName(today)}</button></h1>
        {canBack && <button type="button" onClick={() => setPick(yesterday)} className={`other${day === yesterday ? " on" : ""}`}>{weekdayName(yesterday)}</button>}
        {offer && <button type="button" className={`send${record?.submitted ? " sent" : ""}`} onClick={() => onSubmit(day)}>{record?.submitted ? <><Tick />Submitted</> : "Submit day"}</button>}
      </div>
      <Week tree={tree} today={today} now={now} shown={day} onDay={(d) => onDay(d)} />
      {/* One block that never changes height: every line in it gets the same share, however many to-dos there are. */}
      <div className="fit" style={{ "--n": Math.max(12, list.length + todos.length) } as React.CSSProperties}>
      <div className="card" style={{ flexGrow: list.length }}>
        {list.map((h) => (
          <Row key={h.id} on={isTicked(record, h.id)} label={h.name} icon={iconFor(h)} change={(on) => { if (!act({ do: "tick", day, habit: h.id, on }) && on) chime(p.done + 1, p.done + 1 === p.total); }} />
        ))}
      </div>
      {todos.length > 0 && (
          <div className="card" role="group" aria-label="To do" style={{ flexGrow: todos.length }}>{todos.map((t) => <Row key={t.slot} on={Boolean(t.done)} label={t.text} change={(on) => { act({ do: "todo-tick", day, slot: t.slot, on }); if (on) chime(p.done + 1, p.done + 1 === p.total); }} />)}</div>
      )}
      </div>
    </section>
  );
}

export function Submit({ tree, day, onClose }: { tree: Tree; day: DayKey; onClose: () => void }) {
  const next = addDays(day, 1);
  const box = useRef<HTMLTextAreaElement>(null);
  const lines = useRef<(HTMLInputElement | null)[]>([]);
  const stop = useRef<(() => void) | null>(null);
  const [hearing, setHearing] = useState(false);
  const [note, setNote] = useState("");
  const [count, setCount] = useState(0);
  const [empty, setEmpty] = useState(!(getDraft(day) || tree.days?.[day]?.journal));
  // Filled in once: after this the words belong to him, and nothing may change them while he types or talks.
  const [start] = useState(() => ({
    text: getDraft(day) || (tree.days?.[day]?.journal ?? ""),
    // What he already wrote for that day, or else whatever is still unticked, ready to keep or rub out.
    todos: (tree.todos?.[next] ? todosOn(tree, next) : todosOn(tree, day).filter((t) => !t.done)).map((t) => t.text),
  }));
  // Five lines, and always one more once they are full.
  const lineCount = Math.min(SLOTS.length, Math.max(5, start.todos.length + 1, count + 1));
  const wrote = () => setCount(lines.current.reduce((n, el, i) => (el?.value.trim() ? i + 1 : n), 0));
  useEffect(() => () => stop.current?.(), []);
  const changed = () => { const v = box.current?.value ?? ""; setEmpty(!v.trim()); keepDraft(day, v); };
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
        <textarea ref={box} defaultValue={start.text} onInput={changed} aria-label={`Journal for ${longName(day)}`} />
        <button type="button" className={`mic${hearing ? " on" : ""}`} onClick={talk} aria-label={hearing ? "Stop listening" : "Talk"}><Mic /></button>
      </div>
      <p className="say" role="status">{hearing ? "Listening. Tap to stop." : note}</p>
      <h2>{weekdayName(next)}&apos;s to-dos</h2>
      <div className="card lines">{SLOTS.slice(0, lineCount).map((s, i) => <label key={s}><b>{i + 1}</b><input ref={(el) => { lines.current[i] = el; }} defaultValue={start.todos[i] ?? ""} maxLength={200} onInput={wrote} enterKeyHint={i < lineCount - 1 ? "next" : "done"} onKeyDown={(e) => { if (e.key === "Enter") { if (i < lineCount - 1) lines.current[i + 1]?.focus(); else e.currentTarget.blur(); } }} aria-label={`To-do ${i + 1}`} /></label>)}</div>
      <button type="button" className="submit" disabled={empty} onClick={send}>Submit day</button>
    </main>
  );
}
