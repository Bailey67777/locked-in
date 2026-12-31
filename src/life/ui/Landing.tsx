"use client";

import { START, dateName, daysBetween, isLate, longName, monthLength, pad, weekdayName, type DayKey } from "../rules/days.ts";
import { habitsOn, latestHabits, progressOn } from "../rules/habits.ts";
import { RAMP } from "../rules/look.ts";
import { todosOn } from "../rules/ops.ts";
import type { Tree } from "../rules/types.ts";
import { splitOn, weekOf } from "../rules/week.ts";
import { HabitRows, Send, TodoList, type Tab } from "./Habits.tsx";

const pct = (n: number, of: number) => (of ? (n / of) * 100 : 0);

/** Seven days as columns: his habits at the bottom of each, his to-dos on top of them. A tap opens the day. */
function Columns({ tree, today, onDay }: Pick<Tab, "tree" | "today" | "onDay">) {
  return (
    <div className="card cols">
      {weekOf(tree, today).map((d) => {
        const of = d.w.ofHabits + d.w.ofTodos;
        return (
          <button key={d.day} type="button" disabled={d.day < START && today >= START} className={d.day === today ? "on" : ""} onClick={() => onDay(d.day)} aria-label={`${longName(d.day)}, ${d.habits} habits and ${d.todos} to-dos done`}>
            <i><u className="todo" style={{ height: `${pct(d.w.todos, of)}%` }} /><u style={{ height: `${pct(d.w.habits, of)}%` }} /></i>
            {longName(d.day)[0]}
          </button>
        );
      })}
    </div>
  );
}

/** How much of each is left today. On the phone each one opens its own page. */
function Bars({ tree, today, onGo }: { tree: Tree; today: DayKey; onGo?: (tab: "To do" | "Habits") => void }) {
  const d = splitOn(tree, today), rows: ["To do" | "Habits", number, number, number][] = [["To do", d.todos, d.ofTodos, pct(d.w.todos, d.w.ofTodos)], ["Habits", d.habits, d.ofHabits, pct(d.w.habits, d.w.ofHabits)]];
  return (
    <div className="card lefts">
      {rows.map(([name, n, of, wide]) => (
        <button key={name} type="button" disabled={!onGo} onClick={() => onGo?.(name)} className={name === "To do" ? "todo" : ""}>
          <span><b>{name}</b><em>{!of ? "None yet" : n < of ? `${of - n} left` : "Done"}</em></span>
          <i><u style={{ width: `${wide}%` }} /></i>
        </button>
      ))}
    </div>
  );
}

/** The whole year, small. The same greens as the big one, and a tap on a day opens it. */
function Small({ tree, today, now, onDay }: Pick<Tab, "tree" | "today" | "now" | "onDay">) {
  const year = Math.max(Number(START.slice(0, 4)), Number(today.slice(0, 4))), first = `${year}-01-01`;
  return (
    <div className="card small" onClick={(e) => { const day = (e.target as HTMLElement).dataset.day; if (day && day >= START && day <= today) onDay(day); }}>
      <p>{year}{today >= first && <em>Day {daysBetween(first, today) + 1}</em>}</p>
      <div role="grid" aria-label={`${year}`}>
        {Array.from({ length: 12 }, (_, m) => (
          <div key={m} role="row">
            {Array.from({ length: monthLength(year, m + 1) }, (_, d) => {
              const day = `${year}-${pad(m + 1)}-${pad(d + 1)}`, p = progressOn(tree, day, now), done = p.look === "done";
              return <i key={day} role="gridcell" data-day={day} title={dateName(day)} className={`${done ? "done" : ""}${day === today ? " now" : ""}`} style={done ? { background: RAMP[p.step] } : undefined} />;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The page he lands on, between To do and Habits. On a laptop it is the middle one of three pillars, all level at the top and the bottom. */
export function Landing({ wide, onGo, ...p }: Tab & { wide: boolean; onGo: (tab: "To do" | "Habits") => void }) {
  const { tree, today, now, onDay, onSubmit } = p;
  const name = <div className="daypick"><h1>{weekdayName(today)}</h1>{isLate(now) && <Send tree={tree} day={today} onSubmit={onSubmit} />}</div>;
  if (!wide) return <section className="home landing">{name}<Columns tree={tree} today={today} onDay={onDay} /><Bars tree={tree} today={today} onGo={onGo} /></section>;
  // As many rows as each list has, so they share the height between them however many there are.
  const habits = habitsOn(tree, today).length || latestHabits(tree).length || 1, todos = Math.max(5, todosOn(tree, today).length);
  return (
    <div className="pillars" style={{ "--habits": habits, "--todos": todos } as React.CSSProperties}>
      <section><div className="daypick"><h1>To do</h1></div><div className="pillar"><TodoList tree={tree} today={today} now={now} /><Small tree={tree} today={today} now={now} onDay={onDay} /></div></section>
      <section>{name}<div className="pillar"><Columns tree={tree} today={today} onDay={onDay} /><Bars tree={tree} today={today} /></div></section>
      <section><div className="daypick"><h1>Habits</h1></div><div className="pillar"><HabitRows tree={tree} day={today} now={now} /></div></section>
    </div>
  );
}
