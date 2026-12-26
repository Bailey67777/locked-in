"use client";

import { useEffect, useRef, useState } from "react";
import { dateName, daysBetween, type DayKey } from "../rules/days.ts";
import { CHECKED, DATES, SHORT, TALK_SECS, lastAnswer, questionNow, questionOf, type OxDate } from "../rules/oxford.ts";
import type { Tree } from "../rules/types.ts";
import { Cross, Mic } from "./bits.tsx";
import { act, links, uid, upload } from "./store.ts";

const away = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days`);

export function Oxford({ tree, today, onTitle }: { tree: Tree; today: DayKey; onTitle: (at: number) => void }) {
  const [dates, setDates] = useState(false);
  const ox = tree.oxford ?? {}, deadline = DATES.find((d) => d.title === "Application deadline")!;
  const now = Object.entries(ox.now ?? {}).sort((a, b) => (a[1].date ?? "9").localeCompare(b[1].date ?? "9") || a[1].at - b[1].at);
  const [editing, setEditing] = useState<string | null>(null);
  if (dates) return <Dates today={today} onClose={() => setDates(false)} />;
  return (
    <section className="home">
      <div className="daypick"><h1 onClick={(e) => onTitle(e.timeStamp)}>Oxford</h1></div>
      <div className="flow roomy">
        <button type="button" className="count" onClick={() => setDates(true)}>{Math.max(0, daysBetween(today, deadline.date!))} days</button>
        <div className="card">
          {now.map(([id, p]) => editing === id ? <Project key={id} id={id} p={p} onDone={() => setEditing(null)} /> : <button key={id} type="button" className="line test" onClick={() => setEditing(id)}><span><b>{p.text}</b>{p.date && <small>{dateName(p.date)}</small>}</span><em className={p.date ? "" : "ask"}>{p.date ? (p.date < today ? "done?" : away(daysBetween(today, p.date))) : "Set a date"}</em></button>)}
          {editing === "new" ? <Project id={uid()} onDone={() => setEditing(null)} /> : <button type="button" className="line add" onClick={() => setEditing("new")}><span>Add a project</span></button>}
        </div>
        <Aloud tree={tree} today={today} />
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

/** One question a week, two minutes, kept so he can hear how he sounded. */
const Dial = ({ part, children }: { part: number; children: React.ReactNode }) => <><svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="46" />{part > 0 && <circle className="fill" cx="50" cy="50" r="46" pathLength={100} strokeDasharray={`${Math.min(1, part) * 100} 101`} />}</svg><span>{children}</span></>;
const clock = () => Date.now();
/** One question at a time, two minutes each. What Claude made of the last answer is read first, then the recording starts. */
function Aloud({ tree, today }: { tree: Tree; today: DayKey }) {
  const answer = lastAnswer(tree), q = questionNow(tree), waiting = answer && !answer.review;
  const [secs, setSecs] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  useEffect(() => () => { const r = rec.current; rec.current = null; r?.stream.getTracks().forEach((t) => t.stop()); }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const start = async () => {
    setNote("");
    setReading(false);
    const stream = await navigator.mediaDevices?.getUserMedia({ audio: true }).catch(() => null);
    if (!stream) return setNote("The microphone is off for this app. Allow it when your phone asks.");
    const type = ["audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 64_000 }), parts: Blob[] = [], from = clock();
    const tick = setInterval(() => { const s = Math.floor((clock() - from) / 1000); setSecs(Math.min(s, TALK_SECS)); if (s >= TALK_SECS && r.state === "recording") r.stop(); }, 250);
    r.ondataavailable = (e) => parts.push(e.data);
    r.onstop = async () => {
      clearInterval(tick);
      const long = Math.max(1, Math.min(TALK_SECS, (clock() - from) / 1000));
      stream.getTracks().forEach((t) => t.stop());
      if (rec.current !== r) return;
      rec.current = null;
      setSecs(null);
      setNote("Saving");
      const id = await upload(new Blob(parts, { type: r.mimeType.split(";")[0] }));
      if (!id) return setNote("No signal, so that one wasn't saved. Try it again later.");
      act({ do: "answer", day: today, q, file: id, secs: long });
      setNote("");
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
  if (reading && answer?.review) return (
    <div className="card aloud">
      <p className="q">Last time</p>
      <div className="dial"><Dial part={answer.review.score / 10}><b>{answer.review.score}</b></Dial></div>
      <div className="verdict"><p>{answer.review.good}</p><p><b>Next time</b> {answer.review.better}</p></div>
      <button type="button" className="btn" onClick={start}>Done reading</button>
    </div>
  );
  const left = TALK_SECS - (secs ?? 0), going = secs !== null;
  const press = going ? () => rec.current?.stop() : waiting ? play : answer?.review ? () => setReading(true) : start;
  return (
    <div className="card aloud">
      <p className="q">{questionOf(q)}</p>
      <button type="button" className={`dial${going ? " live" : ""}`} onClick={press} aria-label={going ? "Stop" : waiting ? "Listen back" : "Record your answer"}><Dial part={going ? left / TALK_SECS : 0}>{going ? <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b> : waiting ? <svg className="play" viewBox="0 0 24 24"><path d="M8 5.500v13l11-6.500z" /></svg> : <Mic />}</Dial></button>
      <small role="status">{note || (going ? "Tap to stop" : waiting ? (answer.secs < SHORT ? "Too short to mark" : "Claude marks it tonight") : "2 minutes")}</small>
      {url && !going && <audio src={url} autoPlay onEnded={() => setUrl("")} />}
      {!going && waiting && <button type="button" className="quiet" onClick={start}>Record again</button>}
    </div>
  );
}
