"use client";

import { useEffect, useRef, useState } from "react";
import { dateName, daysBetween, isDay, type DayKey } from "../rules/days.ts";
import { GRADES, SUBJECTS, subjectName, type Grade, type SubjectId, type Tree } from "../rules/types.ts";
import { Cross } from "./bits.tsx";
import { act, uid } from "./store.ts";

/** How full a mark is. A letter on its own sits in the middle of its band. */
function pct(g: Grade): number {
  const m = /^\s*([\d.]+)\s*\/\s*([\d.]+)/.exec(g.score ?? "");
  if (m && Number(m[2]) > 0) return Math.max(0, Math.min(100, Math.round((Number(m[1]) / Number(m[2])) * 100)));
  return { "A*": 95, A: 85, B: 75, C: 65, D: 55, E: 45, U: 25 }[g.grade] ?? 50;
}
const gradesOf = (tree: Tree, s: SubjectId) => Object.entries(tree.grades ?? {}).filter(([, g]) => g.subject === s).map(([id, g]) => ({ id, ...g })).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
const away = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days`);

export function Academics({ tree, today, onSubject }: { tree: Tree; today: DayKey; onSubject: (s: SubjectId) => void }) {
  const [adding, setAdding] = useState(false);
  const exams = Object.entries(tree.exams ?? {}).filter(([, e]) => e.date >= today).sort((a, b) => a[1].date.localeCompare(b[1].date));
  return (
    <section className="home">
      <div className="daypick"><h1>Academics</h1></div>
      <div className="flow roomy">
        <div className="card">
          {exams.map(([id, e]) => (
            <div key={id} className="line test">
              <span><b>{e.title}</b><small>{[e.subject && subjectName(e.subject), dateName(e.date)].filter(Boolean).join(", ")}</small></span>
              <em>{away(daysBetween(today, e.date))}</em>
              <button type="button" className="x" aria-label={`Remove ${e.title}`} onClick={() => { if (window.confirm(`Remove ${e.title}?`)) act({ do: "drop", from: "exams", item: id }); }}><Cross /></button>
            </div>
          ))}
          {adding ? <AddTest today={today} onDone={() => setAdding(false)} /> : <button type="button" className="line add" onClick={() => setAdding(true)}><span>Add a test</span></button>}
        </div>
        <h2>Marks</h2>
        <div className="card">
          {SUBJECTS.map(({ id, name }) => {
            const all = gradesOf(tree, id), last = all[0];
            return <button key={id} type="button" className="line test" onClick={() => onSubject(id)}><span><b>{name}</b><small>{last ? last.label || dateName(last.date) : "No marks yet"}</small></span><em>{last?.grade || last?.score || ""}<i className="to">{tree.settings?.targets?.[id] ?? "A*"}</i></em></button>;
          })}
        </div>
      </div>
    </section>
  );
}

function Subjects({ value, onPick }: { value?: SubjectId; onPick: (s: SubjectId) => void }) {
  return <div className="chips">{SUBJECTS.map(({ id, name }) => <button key={id} type="button" className={value === id ? "on" : ""} onClick={() => onPick(id)}>{name}</button>)}</div>;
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
          <form className="card form" onSubmit={(e) => { e.preventDefault(); if (act({ do: "grade", item: uid(), subject, grade, date: today, label: label.current?.value ?? "", score: score.current?.value })) return setNote("Pick a grade or type the mark."); setAdding(false); setGrade(""); }}>
            <input ref={label} placeholder="What was it?" maxLength={120} aria-label="What it was" />
            <input ref={score} placeholder="Mark, like 34/50" maxLength={40} inputMode="text" aria-label="Mark" />
            <div className="chips">{GRADES.map((g) => <button key={g} type="button" className={grade === g ? "on" : ""} onClick={() => setGrade(grade === g ? "" : g)}>{g}</button>)}</div>
            <p className="say" role="status">{note}</p>
            <div className="two"><button type="button" className="quiet" onClick={() => setAdding(false)}>Cancel</button><button className="btn">Add</button></div>
          </form>
        )}
      </div>
    </main>
  );
}
