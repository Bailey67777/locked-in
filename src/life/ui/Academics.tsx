"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, dateName, daysBetween, isDay, weekdayOf, type DayKey } from "../rules/days.ts";
import { isSentence } from "../rules/ops.ts";
import { GRADES, SUBJECTS, subjectName, type Grade, type SubjectId, type Tree } from "../rules/types.ts";
import { Cross } from "./bits.tsx";
import { chime } from "./sound.ts";
import { act, uid } from "./store.ts";

const time = (min: number) => (min < 60 ? `${min}m` : `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`);
const monday = (day: DayKey) => addDays(day, -((weekdayOf(day) + 6) % 7));
const studied = (tree: Tree, s: SubjectId, from: DayKey, days: number) => Array.from({ length: days }, (_, i) => tree.days?.[addDays(from, i)]?.study?.[s] ?? 0).reduce((a, b) => a + b, 0);
/** How full a mark is. A letter on its own sits in the middle of its band. */
function pct(g: Grade): number {
  const m = /^\s*([\d.]+)\s*\/\s*([\d.]+)/.exec(g.score ?? "");
  if (m && Number(m[2]) > 0) return Math.max(0, Math.min(100, Math.round((Number(m[1]) / Number(m[2])) * 100)));
  return { "A*": 95, A: 85, B: 75, C: 65, D: 55, E: 45, U: 25 }[g.grade] ?? 50;
}
const gradesOf = (tree: Tree, s: SubjectId) => Object.entries(tree.grades ?? {}).filter(([, g]) => g.subject === s).map(([id, g]) => ({ id, ...g })).sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
const away = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days`);

function begin(tree: Tree, subject: SubjectId) {
  const link = tree.settings?.chats?.[subject];
  // Opened by the tap itself, or the phone would block it.
  if (link) window.open(link, "_blank", "noopener");
  act({ do: "lock", subject });
}

export function Academics({ tree, today, onSubject }: { tree: Tree; today: DayKey; onSubject: (s: SubjectId) => void }) {
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const exams = Object.entries(tree.exams ?? {}).filter(([, e]) => e.date >= today).sort((a, b) => a[1].date.localeCompare(b[1].date));
  const week = monday(today);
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
        <h2>This week</h2>
        <div className="card">
          {SUBJECTS.map(({ id, name }) => {
            const last = gradesOf(tree, id)[0], mins = studied(tree, id, week, 7);
            return <button key={id} type="button" className="line test" onClick={() => onSubject(id)}><span><b>{name}</b><small>{mins ? `${time(mins)} studied` : "Nothing yet"}</small></span><em>{last?.grade || last?.score || ""}<i className="to">{tree.settings?.targets?.[id] ?? "A*"}</i></em></button>;
          })}
        </div>
      </div>
      {picking ? (
        <div className="choose">{SUBJECTS.map(({ id, name }) => <button key={id} type="button" className="btn" onClick={() => begin(tree, id)}>{name}</button>)}</div>
      ) : (
        <button type="button" className="btn lockin" onClick={() => setPicking(true)}>Lock in</button>
      )}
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
  const grades = gradesOf(tree, subject), week = monday(today);
  const weeks = Array.from({ length: 8 }, (_, i) => studied(tree, subject, addDays(week, (i - 7) * 7), 7)), top = Math.max(60, ...weeks);
  const [adding, setAdding] = useState(false);
  const [grade, setGrade] = useState("");
  const [note, setNote] = useState("");
  const label = useRef<HTMLInputElement>(null), score = useRef<HTMLInputElement>(null), link = useRef<HTMLInputElement>(null);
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
        <h2>Hours, last 8 weeks</h2>
        <div className="card weeks" role="img" aria-label={weeks.map((m, i) => `${i === 7 ? "this week" : `${7 - i} weeks ago`} ${time(m)}`).join(", ")}>{weeks.map((m, i) => <span key={i}><small>{m ? time(m) : ""}</small><i style={{ height: `${(m / top) * 78}px` }} className={i === 7 ? "now" : ""} />{Number(addDays(week, (i - 7) * 7).slice(8))}</span>)}</div>
        <h2>Study chat</h2>
        <form className="card line" onSubmit={(e) => { e.preventDefault(); setNote(act({ do: "chat", subject, link: link.current?.value ?? "" }) ? "That isn't a Claude chat link." : "Saved."); link.current?.blur(); }}><input ref={link} defaultValue={tree.settings?.chats?.[subject] ?? ""} placeholder="Paste the link to your Claude chat" inputMode="url" autoCapitalize="off" autoCorrect="off" aria-label="Link to your Claude chat" onBlur={(e) => e.currentTarget.form?.requestSubmit()} /></form>
        {!adding && <p className="say" role="status">{note}</p>}
      </div>
      <button type="button" className="btn lockin" onClick={() => begin(tree, subject)}>Lock in</button>
    </main>
  );
}

/** The hour itself. Nothing else opens until it is over, or until he has said why in a whole sentence. */
export function Locked({ tree }: { tree: Tree }) {
  const l = tree.settings!.lock!;
  const [now, setNow] = useState(() => Date.now());
  const [leaving, setLeaving] = useState(false);
  const [why, setWhy] = useState("");
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const over = now >= l.end;
  useEffect(() => { if (over) chime(8, true); }, [over]);
  const s = Math.max(0, Math.ceil((l.end - now) / 1000)), link = tree.settings?.chats?.[l.subject];
  return (
    <main className="page locked">
      <p className="what">{subjectName(l.subject)}</p>
      <p className="count" role="timer">{over ? "Done" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`}</p>
      {over ? <button type="button" className="btn" onClick={() => act({ do: "unlock", start: l.start })}>Add the hour</button> : leaving ? (
        <form onSubmit={(e) => { e.preventDefault(); act({ do: "unlock", start: l.start, why }); }}>
          <textarea className="card" autoFocus value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why are you stopping? A full sentence." aria-label="Why you are stopping" rows={3} />
          <div className="two"><button type="button" className="btn" onClick={() => setLeaving(false)}>Keep going</button><button className="quiet" disabled={!isSentence(why)}>End it</button></div>
        </form>
      ) : (
        <>
          {link ? <a className="btn" href={link} target="_blank" rel="noopener">Back to my chat</a> : <p className="say">Add your study chat on the {subjectName(l.subject)} page and this opens it.</p>}
          <button type="button" className="quiet" onClick={() => setLeaving(true)}>End early</button>
        </>
      )}
    </main>
  );
}
