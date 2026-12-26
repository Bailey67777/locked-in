"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, dateName, daysBetween, mondayOf, type DayKey } from "../rules/days.ts";
import { CHECKED, DATES, TALK_SECS, questionFor, type OxDate } from "../rules/oxford.ts";
import type { Review, Tree } from "../rules/types.ts";
import { Cross, Mic } from "./bits.tsx";
import { act, links, uid, upload } from "./store.ts";

const away = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days`);

export function Oxford({ tree, today, onTitle }: { tree: Tree; today: DayKey; onTitle: (at: number) => void }) {
  const [dates, setDates] = useState(false);
  const week = mondayOf(today), ox = tree.oxford ?? {}, deadline = DATES.find((d) => d.title === "Application deadline")!;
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
        <Aloud key={week + (ox.answers?.[week]?.id ?? "")} week={week} answer={ox.answers?.[week]} last={ox.answers?.[addDays(week, -7)]} />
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
type Answer = { id: string; secs: number; review?: Review };
function Aloud({ week, answer, last }: { week: DayKey; answer?: Answer; last?: Answer }) {
  const [secs, setSecs] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  const [back, setBack] = useState(false);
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
      const long = Math.max(1, Math.min(TALK_SECS, (Date.now() - from) / 1000));
      stream.getTracks().forEach((t) => t.stop());
      if (rec.current !== r) return;
      rec.current = null;
      setSecs(null);
      setNote("Saving");
      const id = await upload(new Blob(parts, { type: r.mimeType.split(";")[0] }));
      if (!id) return setNote("No signal, so that one wasn't saved. Try it again later.");
      act({ do: "answer", week, file: id, secs: long });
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
  const left = TALK_SECS - (secs ?? 0), going = secs !== null, seen = back ? last?.review : answer?.review;
  return (
    <div className="card aloud">
      <p className="q">{questionFor(back ? addDays(week, -7) : week)}</p>
      {seen && !going ? <div className="dial"><Dial part={seen.score / 10}><b>{seen.score}</b></Dial></div> : <button type="button" className={`dial${going ? " live" : ""}`} onClick={going ? () => rec.current?.stop() : answer ? play : start} aria-label={going ? "Stop" : answer ? "Listen back" : "Answer in two minutes"}><Dial part={going ? left / TALK_SECS : 0}>{going ? <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b> : answer ? <svg className="play" viewBox="0 0 24 24"><path d="M8 5.500v13l11-6.500z" /></svg> : <Mic />}</Dial></button>}
      {seen && !going ? <div className="verdict"><p>{seen.good}</p><p><b>Next time</b> {seen.better}</p></div> : <small role="status">{note || (going ? "Tap to stop" : answer ? (answer.secs < 15 ? "Too short to mark. Record it again." : "Claude marks it tonight.") : "You have 2 minutes")}</small>}
      {url && !going && <audio src={url} autoPlay onEnded={() => setUrl("")} />}
      {!going && (back ? <button type="button" className="quiet" onClick={() => setBack(false)}>This week&apos;s question</button> : answer ? <div className="two">{answer.review ? <button type="button" className="quiet" onClick={play}>Listen back</button> : <span />}<button type="button" className="quiet" onClick={start}>Record again</button></div> : last?.review && <button type="button" className="quiet" onClick={() => setBack(true)}>Last week, {last.review.score} out of 10</button>)}
    </div>
  );
}
