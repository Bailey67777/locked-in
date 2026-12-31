"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { dateName, daysBetween, type DayKey } from "../rules/days.ts";
import { CHECKED, DATES, SHORT, TALK_SECS, datesNow, growth, lastAnswer, questionNow, spokeOn, type OxDate } from "../rules/oxford.ts";
import type { Story } from "../rules/news.ts";
import { TEN, answered } from "../rules/tara.ts";
import type { Tree } from "../rules/types.ts";
import { Cross, Mic, Tick, useTriple } from "./bits.tsx";
import { act, getSnap, links, sendTalk, story, subscribe, talkKeeper, uid } from "./store.ts";

const away = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `${n} days`);
const projects = (tree: Tree) => Object.entries(tree.oxford?.now ?? {}).sort((a, b) => (a[1].date ?? "9").localeCompare(b[1].date ?? "9") || a[1].at - b[1].at);

export function Oxford({ tree, today, onSettings, onSpeak, onTara }: { tree: Tree; today: DayKey; onSettings: () => void; onSpeak: () => void; onTara: () => void }) {
  const [dates, setDates] = useState(false), three = useTriple(onSettings);
  const deadline = DATES.find((d) => d.title === "Application deadline")!, now = projects(tree);
  const said = spokeOn(tree, today), ten = tree.oxford?.tara?.[today], n = ten ? answered(ten.picks) : 0, done = Boolean(ten?.done);
  if (dates) return <Dates tree={tree} today={today} onClose={() => setDates(false)} />;
  return (
    <section className="home">
      <div className="daypick"><h1 onClick={three}>Oxford</h1></div>
      <div className="flow roomy lox">
        <button type="button" className="count" onClick={() => setDates(true)}>{Math.max(0, daysBetween(today, deadline.date!))} days</button>
        <Growth tree={tree} today={today} />
        <div className="side">
        <Read tree={tree} today={today} />
        {now.length > 0 && <div className="card gap">{now.map(([id, p]) => <div key={id} className="line test"><span><b>{p.text}</b></span>{p.date && p.date >= today && <em>{away(daysBetween(today, p.date))}</em>}</div>)}</div>}
        <button type="button" className={`banner speak${said ? " done" : ""}`} onClick={onSpeak}><Mic /><b>Speak for 2 minutes</b>{said && <Tick />}</button>
        <button type="button" className={`banner tara${done ? " done" : ""}`} onClick={onTara}><b>10 TARA questions</b><em>{done ? `${ten?.right ?? 0}/${TEN}` : n ? `${n} of ${TEN}` : ""}</em>{done && <Tick />}</button>
        </div>
      </div>
    </section>
  );
}

/** Something worth reading about economics, a new one each day: the title, and a few words of it where there is room. */
function Read({ tree, today }: { tree: Tree; today: DayKey }) {
  const kept = tree.oxford?.read, [got, setGot] = useState<Story | null>(null), fresh = kept?.day === today;
  useEffect(() => { let here = true; if (!fresh) void story().then((s) => { if (here && s) setGot(s); }); return () => { here = false; }; }, [fresh, today]);
  const s = fresh ? kept : (got ?? kept);
  return s ? <a className="card story" href={s.url} target="_blank" rel="noopener noreferrer"><small>{s.from}</small><b>{s.title}</b><p>{s.words}</p></a> : null;
}

/** Climbs by one for every answer he records and every ten questions he finishes. */
function Growth({ tree, today }: { tree: Tree; today: DayKey }) {
  const all = growth(tree, today), n = all.at(-1)?.n ?? 0, top = Math.max(6, n * 1.08), last = Math.max(1, all.length - 1);
  const at = all.map((p, i) => [(i / last) * 100, 100 - (p.n / top) * 100] as const), path = at.map(([x, y]) => `${x} ${y}`).join("L");
  return (
    <div className="growth" role="img" aria-label={n ? `${n} things done for Oxford so far` : "Nothing done for Oxford yet"}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>{n > 0 ? <><path className="under" d={`M${path}L100 100L0 100Z`} /><path d={`M${path}`} /></> : <path className="flat" d="M0 100L100 100" />}</svg>
      {n > 0 && <i style={{ top: `${at.at(-1)![1]}%` }} />}
    </div>
  );
}

/** In Settings: what he is working on, and when it is. */
export function Projects({ tree }: { tree: Tree }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="card roomy2">
      {projects(tree).map(([id, p]) => editing === id ? <Project key={id} id={id} p={p} onDone={() => setEditing(null)} /> : <button key={id} type="button" className="line test" onClick={() => setEditing(id)}><span><b>{p.text}</b>{p.date && <small>{dateName(p.date)}</small>}</span>{!p.date && <em className="ask">Set a date</em>}</button>)}
      {editing === "new" ? <Project id={uid()} onDone={() => setEditing(null)} /> : <button type="button" className="line add" onClick={() => setEditing("new")}><span>Add a project</span></button>}
    </div>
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

const Dates = ({ tree, today, onClose }: { tree: Tree; today: DayKey; onClose: () => void }) => (
  <div className="cover"><Top title="Every date" onClose={onClose} /><div className="scroll"><div className="card roomy2">{datesNow(tree).map((d, i) => <DateRow key={i} d={d} today={today} />)}</div>{tree.oxford?.dates && <button type="button" className={tree.oxford.booked ? "quiet" : "btn"} onClick={() => act({ do: "booked", on: !tree.oxford?.booked })}>{tree.oxford.booked ? "TARA booked. Tap if it isn't" : "I've booked the TARA"}</button>}<p className="sub">Tap one to see the page it comes from. Checked {dateName(CHECKED)} {CHECKED.slice(0, 4)}.</p></div></div>
);

const Dial = ({ part, children }: { part: number; children: React.ReactNode }) => <><svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="46" />{part > 0 && <circle className="fill" cx="50" cy="50" r="46" pathLength={100} strokeDasharray={`${Math.min(1, part) * 100} 101`} />}</svg><span>{children}</span></>;
const clock = () => Date.now();
/** One question a day, two minutes. What Claude made of the last answer is read first, then the recording starts. */
export function Speak({ tree, today, onClose }: { tree: Tree; today: DayKey; onClose: () => void }) {
  const answer = lastAnswer(tree), q = questionNow(tree, today), waiting = answer?.day === today && !answer.review;
  const [secs, setSecs] = useState<number | null>(null);
  const [reading, setReading] = useState(Boolean(answer?.review) && !spokeOn(tree, today));
  const [note, setNote] = useState("");
  const [url, setUrl] = useState("");
  // A recording that hasn't reached the server is still on the phone.
  const held = useSyncExternalStore(subscribe, () => Boolean(getSnap().talk), () => false);
  const rec = useRef<MediaRecorder | null>(null), here = useRef(true);
  // Closing the page or the phone locking stops it, and what he said so far is kept.
  useEffect(() => {
    here.current = true;
    const stop = () => { if (rec.current?.state === "recording") rec.current.stop(); }, hide = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", hide);
    return () => { here.current = false; document.removeEventListener("visibilitychange", hide); stop(); };
  }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const send = async () => { setNote("Sending"); const sent = await sendTalk(); if (here.current) setNote(sent ? "" : "No signal. It's safe on your phone."); };
  const start = async () => {
    setNote("");
    const stream = await navigator.mediaDevices?.getUserMedia({ audio: true }).catch(() => null);
    if (!stream) return setNote("The microphone is off for this app. Allow it when your phone asks.");
    setReading(false);
    const type = ["audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 }), parts: Blob[] = [], from = clock(), keep = talkKeeper();
    // Nothing touches the screen for two minutes, so the phone would lock itself without this.
    const awake = await navigator.wakeLock?.request("screen").catch(() => null);
    const tick = setInterval(() => { const s = Math.floor((clock() - from) / 1000); if (here.current) setSecs(Math.min(s, TALK_SECS)); if (s >= TALK_SECS && r.state === "recording") r.stop(); }, 250);
    r.ondataavailable = (e) => parts.push(e.data);
    r.onstop = async () => {
      clearInterval(tick);
      const long = Math.max(1, Math.min(TALK_SECS, (clock() - from) / 1000));
      stream.getTracks().forEach((t) => t.stop());
      void awake?.release().catch(() => undefined);
      rec.current = null;
      if (here.current) setSecs(null);
      // Cut off after a word or two: nothing worth keeping.
      if (!here.current && long < SHORT) return;
      const kept = await keep(new Blob(parts, { type: r.mimeType.split(";")[0] }), { day: today, q: q.q, ...(q.follow ? { follow: q.follow } : {}), secs: long });
      if (!here.current) return;
      if (kept) await send(); else setNote("Your phone couldn't keep that one. Try again.");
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
  const page = (title: string, inside: React.ReactNode) => <main className="page"><Top title={title} onClose={onClose} /><div className="card aloud">{inside}</div></main>;
  if (reading && answer?.review) return page("Last time", <>
      <div className="dial"><Dial part={answer.review.score / 10}><b>{answer.review.score}</b></Dial></div>
      <div className="verdict"><p>{answer.review.good}</p><p><b>Next time</b> {answer.review.better}</p></div>
      <small role="status">{note}</small>
      <button type="button" className="btn" onClick={start}>Done reading</button>
  </>);
  const left = TALK_SECS - (secs ?? 0), going = secs !== null;
  const press = going ? () => rec.current?.stop() : waiting ? play : start;
  return page(q.follow ? "Follow-up" : "Speak", <>
      <p className="q">{q.text}</p>
      <button type="button" className={`dial${going ? " live" : ""}`} onClick={press} aria-label={going ? "Stop" : waiting ? "Listen back" : "Record your answer"}><Dial part={going ? left / TALK_SECS : 0}>{going ? <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b> : waiting ? <svg className="play" viewBox="0 0 24 24"><path d="M8 5.500v13l11-6.500z" /></svg> : <Mic />}</Dial></button>
      <small role="status">{note || (going ? "Tap to stop" : waiting ? (answer.secs < SHORT ? "Too short to mark" : "Claude marks it tonight") : "2 minutes")}</small>
      {url && !going && <audio src={url} autoPlay onEnded={() => setUrl("")} />}
      {!going && held && <button type="button" className="btn" onClick={send}>Send again</button>}
      {!going && waiting && !held && <button type="button" className="quiet" onClick={start}>Record again</button>}
  </>);
}
