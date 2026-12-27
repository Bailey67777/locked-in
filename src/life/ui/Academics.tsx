"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, dateName, daysBetween, isDay, type DayKey } from "../rules/days.ts";
import { studied } from "../rules/rate.ts";
import { GRADES, SUBJECTS, subjectName, type Grade, type SubjectId, type Tree } from "../rules/types.ts";
import { Bars } from "./Bars.tsx";
import { Cross } from "./bits.tsx";
import { act, uid } from "./store.ts";

/** How full a mark is. A letter on its own sits in the middle of its band. */
function pct(g: Grade): number {
  const m = /^\s*([\d.]+)\s*\/\s*([\d.]+)/.exec(g.score ?? "");
  if (m && Number(m[2]) > 0) return Math.max(0, Math.min(100, Math.round((Number(m[1]) / Number(m[2])) * 100)));
  return { "A*": 95, A: 85, B: 75, C: 65, D: 55, E: 45, U: 25 }[g.grade] ?? 50;
}
/** The average of his last three papers done against the clock. */
function timedAverage(tree: Tree, s: SubjectId): number | null { const t = gradesOf(tree, s).filter((g) => g.timed && /\d\s*\/\s*\d/.test(g.score ?? "")).slice(0, 3); return t.length ? Math.round(t.reduce((n, g) => n + pct(g), 0) / t.length) : null; }
const gradesOf = (tree: Tree, s: SubjectId) => Object.entries(tree.grades ?? {}).filter(([, g]) => g.subject === s).map(([id, g]) => ({ id, ...g })).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
const away = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days`);

export const testsAhead = (tree: Tree, today: DayKey) => Object.entries(tree.exams ?? {}).map(([id, e]) => ({ id, ...e })).filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));

export function Academics({ tree, today, onSubject }: { tree: Tree; today: DayKey; onSubject: (s: SubjectId) => void }) {
  const tests = testsAhead(tree, today).slice(0, 3);
  const hours = Array.from({ length: 14 }, (_, i) => addDays(today, i - 14)).map((day) => ({ day, by: studied(tree, day) }));
  const week = hours.slice(-7).reduce((n, d) => n + d.by.reduce((a, b) => a + b, 0), 0);
  // Hours that weren't for one of the three only get a colour in the key when there are some.
  const other = hours.some((d) => d.by[SUBJECTS.length] > 0);
  return (
    <section className="home">
      <div className="daypick"><h1>Academics</h1></div>
      <div className="flow roomy">
        {tests.length > 0 && <div className="card gap">{tests.map((e) => <div key={e.id} className="line test"><span><b>{e.title}</b><small>{[e.subject && subjectName(e.subject), dateName(e.date)].filter(Boolean).join(", ")}</small></span><em>{away(daysBetween(today, e.date))}</em></div>)}</div>}
        <div className="card">
          {SUBJECTS.map(({ id, name, colour }) => {
            const all = gradesOf(tree, id), last = all[0], timed = timedAverage(tree, id);
            return <button key={id} type="button" className="line test" onClick={() => onSubject(id)}><i className="spot" style={{ background: colour }} /><span><b>{name}</b><small>{timed !== null ? "Last three timed papers" : last ? last.label || dateName(last.date) : "No marks yet"}</small></span><em>{timed !== null ? `${timed}%` : last?.grade || last?.score || ""}<i className="to">{tree.settings?.targets?.[id] ?? "A*"}</i></em></button>;
          })}
        </div>
        <MarksGraph tree={tree} today={today} />
        <Bars days={hours} colours={[...SUBJECTS.map((s) => s.colour), "var(--ring)"]} names={[...SUBJECTS.map((s) => s.name), ...(other ? ["Other"] : [])]} small total={week.toLocaleString("en-GB", { maximumFractionDigits: 1 })} unit="study hours this week" label="Claude's guess at hours studied on each of the last 14 days, by subject" />
      </div>
    </section>
  );
}

/** Every mark as a percentage, a line for each subject. */
function MarksGraph({ tree, today }: { tree: Tree; today: DayKey }) {
  const lines = SUBJECTS.map(({ id, name, colour }) => ({ id, name, colour, points: gradesOf(tree, id).reverse().map((g) => ({ day: g.date, pct: pct(g) })) }));
  const from = lines.flatMap((l) => l.points.map((p) => p.day)).sort()[0] ?? addDays(today, -28), span = Math.max(7, daysBetween(from, today));
  // As tall as the space that is left, so nothing on the page is empty.
  const box = useRef<HTMLDivElement>(null), [h, setH] = useState(132);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => { if (el.clientWidth) setH(Math.max(84, Math.round((el.clientHeight / el.clientWidth) * 320))); };
    const size = new ResizeObserver(fit);
    size.observe(el);
    fit();
    return () => size.disconnect();
  }, []);
  const x = (d: DayKey) => 34 + (Math.max(0, daysBetween(from, d)) / span) * 276, y = (p: number) => 10 + ((100 - Math.max(40, p)) / 60) * (h - 20);
  return (
    <div className="card graph after">
      <div className="plot" ref={box}><svg viewBox={`0 0 320 ${h}`} role="img" aria-label="Your marks over time">
        {[100, 80, 60, 40].map((p) => <g key={p}><line x1="34" x2="312" y1={y(p)} y2={y(p)} /><text x="28" y={y(p) + 4}>{p}</text></g>)}
        {lines.map((l) => <g key={l.id} style={{ color: l.colour }}>{l.points.length > 1 && <polyline points={l.points.map((p) => `${x(p.day)},${y(p.pct)}`).join(" ")} />}{l.points.map((p, i) => <circle key={i} cx={x(p.day)} cy={y(p.pct)} r="4.500"><title>{`${l.name}, ${dateName(p.day)}: ${p.pct}%`}</title></circle>)}</g>)}
      </svg></div>
      <p className="who">{lines.map((l) => <span key={l.id}><i style={{ background: l.colour }} />{l.name}{l.points.length > 0 && ` ${l.points[l.points.length - 1].pct}%`}</span>)}</p>
    </div>
  );
}

function Subjects({ value, onPick }: { value?: SubjectId; onPick: (s: SubjectId) => void }) {
  return <div className="chips">{SUBJECTS.map(({ id, name }) => <button key={id} type="button" className={value === id ? "on" : ""} onClick={() => onPick(id)}>{name}</button>)}</div>;
}

/** In Settings: his tests, to add and take away. */
export function Tests({ tree, today }: { tree: Tree; today: DayKey }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="card roomy2">
      {testsAhead(tree, today).map((e) => <div key={e.id} className="line test"><span><b>{e.title}</b><small>{[e.subject && subjectName(e.subject), dateName(e.date)].filter(Boolean).join(", ")}</small></span><button type="button" className="x" aria-label={`Remove ${e.title}`} onClick={() => { if (window.confirm(`Remove ${e.title}?`)) act({ do: "drop", from: "exams", item: e.id }); }}><Cross /></button></div>)}
      {adding ? <AddTest today={today} onDone={() => setAdding(false)} /> : <button type="button" className="line add" onClick={() => setAdding(true)}><span>Add a test</span></button>}
    </div>
  );
}

function AddTest({ today, onDone }: { today: DayKey; onDone: () => void }) {
  const [subject, setSubject] = useState<SubjectId | undefined>();
  const title = useRef<HTMLInputElement>(null), date = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  useEffect(() => title.current?.focus(), []);
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); const d = date.current?.value ?? ""; if (!title.current?.value.trim() || !isDay(d)) return setNote("It needs a name and a date."); act({ do: "exam", item: uid(), title: title.current.value, date: d, subject }); onDone(); }}>
      <input ref={title} placeholder="What's the test?" maxLength={120} aria-label="Name of the test" />
      <input ref={date} type="date" min={today} aria-label="Date" />
      <Subjects value={subject} onPick={setSubject} />
      <p className="say" role="status">{note}</p>
      <div className="two"><button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="btn">Add</button></div>
    </form>
  );
}

export function SubjectPage({ tree, subject, today, onClose }: { tree: Tree; subject: SubjectId; today: DayKey; onClose: () => void }) {
  const grades = gradesOf(tree, subject);
  const [adding, setAdding] = useState(false);
  const [grade, setGrade] = useState("");
  const [note, setNote] = useState("");
  const [timed, setTimed] = useState(false);
  const label = useRef<HTMLInputElement>(null), score = useRef<HTMLInputElement>(null);
  return (
    <main className="page">
      <header><h1>{subjectName(subject)}</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>
      <div className="scroll">
        <h2>Marks, aiming for {tree.settings?.targets?.[subject] ?? "A*"}</h2>
        <div className="marks">
          {grades.map((g) => <div key={g.id} className="card markbox"><i style={{ height: `${pct(g)}%` }} /><b>{g.grade || g.score}</b><span>{g.label || dateName(g.date)}</span>{g.grade && g.score && <small>{g.score}</small>}<button type="button" className="x" aria-label={`Remove ${g.label || "this mark"}`} onClick={() => { if (window.confirm(`Remove ${g.label || "this mark"}?`)) act({ do: "drop", from: "grades", item: g.id }); }}><Cross /></button></div>)}
          {!adding && <button type="button" className="card markbox new" onClick={() => setAdding(true)}>Add a mark</button>}
        </div>
        {adding && (
          <form className="card form" onSubmit={(e) => { e.preventDefault(); if (act({ do: "grade", item: uid(), subject, grade, date: today, label: label.current?.value ?? "", score: score.current?.value, timed })) return setNote("Pick a grade or type the mark."); setAdding(false); setGrade(""); setTimed(false); }}>
            <input ref={label} placeholder="What was it?" maxLength={120} aria-label="What it was" />
            <input ref={score} placeholder="Mark, like 34/50" maxLength={40} inputMode="text" aria-label="Mark" />
            <div className="chips">{GRADES.map((g) => <button key={g} type="button" className={grade === g ? "on" : ""} onClick={() => setGrade(grade === g ? "" : g)}>{g}</button>)}</div>
            <div className="chips"><button type="button" className={timed ? "on" : ""} aria-pressed={timed} onClick={() => setTimed(!timed)}>Timed paper</button></div>
            <p className="say" role="status">{note}</p>
            <div className="two"><button type="button" className="quiet" onClick={() => setAdding(false)}>Cancel</button><button className="btn">Add</button></div>
          </form>
        )}
      </div>
    </main>
  );
}
