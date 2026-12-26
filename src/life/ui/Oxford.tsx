"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, dateName, daysBetween, mondayOf, type DayKey } from "../rules/days.ts";
import { CHECKED, DATES, PROOF, TALK_SECS, questionFor, type OxDate } from "../rules/oxford.ts";
import type { Review, Tree } from "../rules/types.ts";
import { Cross, Mic } from "./bits.tsx";
import { act, links, uid, upload } from "./store.ts";

const away = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days`);
type View = { is: "dates" } | { is: "read"; id: string } | { is: "reads" } | { is: "proof" } | null;

export function Oxford({ tree, today }: { tree: Tree; today: DayKey }) {
  const [view, setView] = useState<View>(null);
  const week = mondayOf(today), ox = tree.oxford ?? {};
  const deadline = DATES.find((d) => d.title === "Application deadline")!;
  const soon = DATES.filter((d) => d.date && d.date >= today && d !== deadline).slice(0, 2);
  const reads = Object.keys(ox.reads ?? {}).length, proof = Object.keys(ox.proof ?? {}).length;
  const now = Object.entries(ox.now ?? {}).sort((a, b) => (a[1].date ?? "9").localeCompare(b[1].date ?? "9") || a[1].at - b[1].at);
  const [editing, setEditing] = useState<string | null>(null);
  const back = () => setView(null);
  if (view?.is === "dates") return <Dates today={today} onClose={back} />;
  if (view?.is === "reads") return <Reads tree={tree} onOpen={(id) => setView({ is: "read", id })} onClose={back} />;
  if (view?.is === "read") return <ReadPage tree={tree} id={view.id} onClose={() => setView({ is: "reads" })} />;
  if (view?.is === "proof") return <ProofPage tree={tree} today={today} onClose={back} />;
  return (
    <section className="home">
      <div className="daypick"><h1>Oxford</h1></div>
      <div className="flow roomy">
        <button type="button" className="card until" onClick={() => setView({ is: "dates" })}><b>{Math.max(0, daysBetween(today, deadline.date!))}</b><span>days until you apply<small>{dateName(deadline.date!)}, {deadline.when}</small></span></button>
        <h2>Current projects</h2>
        <div className="card">
          {now.map(([id, p]) => editing === id ? <Project key={id} id={id} p={p} onDone={() => setEditing(null)} /> : <button key={id} type="button" className="line test" onClick={() => setEditing(id)}><span><b>{p.text}</b>{p.date && <small>{dateName(p.date)}</small>}</span><em className={p.date ? "" : "ask"}>{p.date ? (p.date < today ? "done?" : away(daysBetween(today, p.date))) : "Set a date"}</em></button>)}
          {editing === "new" ? <Project id={uid()} onDone={() => setEditing(null)} /> : <button type="button" className="line add" onClick={() => setEditing("new")}><span>Add a project</span></button>}
        </div>
        <h2>Answer out loud</h2>
        <Aloud key={week + (ox.answers?.[week]?.id ?? "")} week={week} answer={ox.answers?.[week]} last={ox.answers?.[addDays(week, -7)]} />
        <h2>Dates</h2>
        <div className="card">
          {soon.map((d) => <DateRow key={d.title + d.date} d={d} today={today} />)}
          <button type="button" className="line add" onClick={() => setView({ is: "dates" })}><span>Every date</span></button>
        </div>
        <h2>For your application</h2>
        <div className="card">
          <button type="button" className="line" onClick={() => setView({ is: "reads" })}><span>What I&apos;ve read</span><em>{reads || ""}</em></button>
          <button type="button" className="line" onClick={() => setView({ is: "proof" })}><span>Proof</span><em>{proof || ""}</em></button>
        </div>
      </div>
    </section>
  );
}

function Project({ id, p, onDone }: { id: string; p?: { text: string; date?: DayKey }; onDone: () => void }) {
  const text = useRef<HTMLInputElement>(null), date = useRef<HTMLInputElement>(null);
  const save = (t: string) => { const d = date.current?.value; act({ do: "now", item: id, text: t, ...(d ? { date: d } : {}) }); onDone(); };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); const t = text.current?.value.trim(); if (t) save(t); else text.current?.focus(); }}>
      <input ref={text} defaultValue={p?.text} autoFocus={!p} placeholder="What are you working on?" maxLength={120} aria-label="Project" />
      <input ref={date} type="date" defaultValue={p?.date} aria-label="The day it's for" />
      <div className="two">{p ? <button type="button" className="quiet" onClick={() => save("")}>Finished</button> : <button type="button" className="quiet" onClick={onDone}>Cancel</button>}<button className="btn">Save</button></div>
    </form>
  );
}

const DateRow = ({ d, today }: { d: OxDate; today: DayKey }) => (
  <a className={`line test${d.big ? " key" : ""}${d.date && d.date < today ? " gone" : ""}`} href={d.link} target="_blank" rel="noopener noreferrer">
    <span><b>{d.title}</b><small>{d.date ? [dateName(d.date), d.when].filter(Boolean).join(", ") : `Not out yet. Last year: ${d.last}`}</small>{d.note && <small>{d.note}</small>}</span>
    {d.date && d.date >= today && <em>{away(daysBetween(today, d.date))}</em>}
  </a>
);

const Top = ({ title, onClose }: { title: string; onClose: () => void }) => <header><h1>{title}</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>;

const Dates = ({ today, onClose }: { today: DayKey; onClose: () => void }) => (
  <div className="cover"><Top title="Every date" onClose={onClose} /><div className="scroll"><div className="card roomy2">{DATES.map((d, i) => <DateRow key={i} d={d} today={today} />)}</div><p className="sub">Tap one to see the page it comes from. Checked {dateName(CHECKED)} {CHECKED.slice(0, 4)}.</p></div></div>
);

function Reads({ tree, onOpen, onClose }: { tree: Tree; onOpen: (id: string) => void; onClose: () => void }) {
  const all = Object.entries(tree.oxford?.reads ?? {}).sort((a, b) => b[1].at - a[1].at);
  return <div className="cover"><Top title="What I've read" onClose={onClose} /><div className="scroll"><div className="card roomy2">{all.map(([id, r]) => <button key={id} type="button" className="line test" onClick={() => onOpen(id)}><span><b>{r.title}</b>{r.argued && <small>{r.argued}</small>}</span></button>)}<button type="button" className="line add" onClick={() => onOpen(uid())}><span>Add something you read</span></button></div></div></div>;
}

function ReadPage({ tree, id, onClose }: { tree: Tree; id: string; onClose: () => void }) {
  const r = tree.oxford?.reads?.[id];
  const title = useRef<HTMLInputElement>(null), argued = useRef<HTMLTextAreaElement>(null), disagree = useRef<HTMLTextAreaElement>(null);
  const save = () => { if (title.current?.value.trim()) act({ do: "read", item: id, title: title.current.value, argued: argued.current?.value ?? "", disagree: disagree.current?.value ?? "" }); };
  return (
    <div className="cover">
      <Top title={r ? "Notes" : "New"} onClose={() => { save(); onClose(); }} />
      <div className="scroll reading" onBlur={save}>
        <input ref={title} className="card" defaultValue={r?.title} placeholder="Book, article or podcast" maxLength={200} aria-label="Title" />
        <h2>What it argued</h2><textarea ref={argued} className="card" defaultValue={r?.argued} rows={5} aria-label="What it argued" />
        <h2>Where I disagree</h2><textarea ref={disagree} className="card" defaultValue={r?.disagree} rows={5} aria-label="Where I disagree" />
        {r && <button type="button" className="quiet" onClick={() => { if (window.confirm(`Remove ${r.title}?`)) { if (title.current) title.current.value = ""; act({ do: "read", item: id, title: "", argued: "", disagree: "" }); onClose(); } }}>Remove</button>}
      </div>
    </div>
  );
}

function ProofPage({ tree, today, onClose }: { tree: Tree; today: DayKey; onClose: () => void }) {
  const all = Object.entries(tree.oxford?.proof ?? {}).sort((a, b) => b[1].date.localeCompare(a[1].date));
  const [kind, setKind] = useState<string>(PROOF[0]);
  const text = useRef<HTMLInputElement>(null);
  return (
    <div className="cover">
      <Top title="Proof" onClose={onClose} />
      <form className="card form" onSubmit={(e) => { e.preventDefault(); const v = text.current?.value.trim(); if (!v) return text.current?.focus(); act({ do: "proof", item: uid(), kind, text: v, date: today }); if (text.current) text.current.value = ""; }}>
        <input ref={text} placeholder="What you did" maxLength={300} aria-label="What you did" />
        <div className="chips">{PROOF.map((k) => <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k}</button>)}</div>
        <button className="btn">Add</button>
      </form>
      <div className="scroll">{all.length > 0 && <div className="card roomy2">{all.map(([id, p]) => <div key={id} className="line test"><span><b>{p.text}</b><small>{p.kind}, {dateName(p.date)}</small></span><button type="button" className="x" aria-label={`Remove ${p.text}`} onClick={() => { if (window.confirm(`Remove ${p.text}?`)) act({ do: "proof", item: id, kind: p.kind, text: "", date: p.date }); }}><Cross /></button></div>)}</div>}</div>
    </div>
  );
}

/** One question a week, two minutes, kept so he can hear how he sounded. */
const Verdict = ({ r }: { r: Review }) => <div className="verdict"><p className="mark10"><b>{r.score}</b>out of 10</p><p><b>Good:</b> {r.good}</p><p><b>Next time:</b> {r.better}</p></div>;
type Answer = { id: string; secs: number; review?: Review };
function Aloud({ week, answer, last }: { week: DayKey; answer?: Answer; last?: Answer }) {
  const [secs, setSecs] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  useEffect(() => () => { const r = rec.current; rec.current = null; r?.stream.getTracks().forEach((t) => t.stop()); }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const start = async () => {
    setNote("");
    const stream = await navigator.mediaDevices?.getUserMedia({ audio: true }).catch(() => null);
    if (!stream) return setNote("The microphone is off for this app. Allow it when your phone asks.");
    const type = ["audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 64_000 }), parts: Blob[] = [], from = Date.now();
    const tick = setInterval(() => { const s = Math.floor((Date.now() - from) / 1000); setSecs(Math.min(s, TALK_SECS)); if (s >= TALK_SECS && r.state === "recording") r.stop(); }, 250);
    r.ondataavailable = (e) => parts.push(e.data);
    r.onstop = async () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      if (rec.current !== r) return;
      rec.current = null;
      setSecs(null);
      setNote("Saving");
      const id = await upload(new Blob(parts, { type: r.mimeType.split(";")[0] }));
      if (!id) return setNote("No signal, so that one wasn't saved. Try it again later.");
      act({ do: "answer", week, file: id, secs: Math.max(1, Math.min(TALK_SECS, (Date.now() - from) / 1000)) });
    };
    rec.current = r;
    r.start(1000);
    setSecs(0);
  };
  const play = async () => {
    if (!answer) return;
    const l = await links([answer.id]), r = l[answer.id] ? await fetch(l[answer.id]).catch(() => null) : null;
    if (r?.ok) setUrl(URL.createObjectURL(await r.blob())); else setNote("That needs signal.");
  };
  const left = TALK_SECS - (secs ?? 0);
  return (
    <div className="card aloud">
      <p>{questionFor(week)}</p>
      {secs !== null ? <button type="button" className="btn rec" onClick={() => rec.current?.stop()}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left, tap to stop</button> : url ? <audio src={url} controls autoPlay /> : answer ? <div className="two"><button type="button" className="quiet" onClick={start}>Record again</button><button type="button" className="btn" onClick={play}>Listen back</button></div> : <button type="button" className="btn" onClick={start}><Mic />Answer in 2 minutes</button>}
      {note && <small role="status">{note}</small>}
      {answer && secs === null && (answer.review ? <Verdict r={answer.review} /> : <small>{answer.secs < 15 ? "That one's too short to mark. Record it again." : "Claude marks it tonight. Look here in the morning."}</small>)}
      {!answer && last?.review && <><small>Last week&apos;s answer: {questionFor(addDays(week, -7))}</small><Verdict r={last.review} /></>}
    </div>
  );
}
