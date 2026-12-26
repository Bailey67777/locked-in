"use client";

import { useEffect, useRef, useState } from "react";
import { dateName, inDays, isDay, longName, type DayKey } from "../rules/days.ts";
import { weeklyPattern } from "../rules/pattern.ts";
import type { PhotoMeta, Tree } from "../rules/types.ts";
import { Cross } from "./bits.tsx";
import { bringOld } from "./old.ts";
import { act, ask, links, uid, upload } from "./store.ts";

const SLOTS = [["face", "Face"], ["body", "Body"]] as const;
type SlotId = (typeof SLOTS)[number][0];
/** The old app took five a day; its front ones line up with these two. */
const shot = (tree: Tree, day: DayKey, slot: SlotId): PhotoMeta | undefined => { const p = tree.days?.[day]?.photos; return p?.[slot] ?? p?.[`${slot}-front`]; };
const daysWith = (tree: Tree, slot: SlotId) => Object.keys(tree.days ?? {}).filter((d) => shot(tree, d, slot)).sort();
const time = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

export function Picture({ id, className, alt }: { id?: string; className?: string; alt: string }) {
  const [got, setGot] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => { let here = true; if (id) void links([id]).then((l) => { if (here && l[id]) setGot({ id, url: l[id] }); }); return () => { here = false; }; }, [id]);
  // eslint-disable-next-line @next/next/no-img-element -- private and short-lived: it must not pass through an image service
  return id && got?.id === id ? <img src={got.url} alt={alt} className={className} draggable={false} /> : null;
}

export function Health({ tree, today }: { tree: Tree; today: DayKey }) {
  const [view, setView] = useState<"camera" | "compare" | "phone" | null>(null);
  const [adding, setAdding] = useState<"moved" | "visit" | null>(null);
  const d = tree.days?.[today], b = d?.body ?? {};
  const visits = Object.entries(tree.visits ?? {}).filter(([, v]) => v.date >= today).sort((x, y) => (x[1].date + (x[1].time ?? "")).localeCompare(y[1].date + (y[1].time ?? "")));
  const found = weeklyPattern(tree, today), water = b.water ?? 0;
  if (view === "camera") return <Camera tree={tree} today={today} onClose={() => setView(null)} />;
  if (view === "compare") return <Compare tree={tree} onClose={() => setView(null)} />;
  if (view === "phone") return <FromPhone onClose={() => setView(null)} />;
  return (
    <section className="home">
      <div className="daypick"><h1>Health</h1></div>
      <div className="flow roomy">
        <div className="shots">
          {SLOTS.map(([id, name]) => { const p = shot(tree, today, id); return <button key={id} type="button" className="card shot" onClick={() => setView("camera")} aria-label={p ? `${name}, taken today` : `Take today's ${name.toLowerCase()} photo`}>{p ? <Picture id={p.id} alt={`${name} today`} /> : <Outline slot={id} />}<b>{name}</b></button>; })}
        </div>
        {daysWith(tree, "face").length + daysWith(tree, "body").length > 1 && <button type="button" className="quiet" onClick={() => setView("compare")}>Compare two days</button>}
        <h2>How is it today?</h2>
        <div className="card">
          {(["sleep", "energy", "skin"] as const).map((w) => (
            <div key={w} className="line feel"><span>{w[0].toUpperCase() + w.slice(1)}</span><div role="group" aria-label={w}>{([1, 2, 3] as const).map((n) => <button key={n} type="button" aria-pressed={b[w] === n} className={b[w] === n ? "on" : ""} onClick={() => act({ do: "feel", day: today, what: w, n: b[w] === n ? 0 : n })}>{["Low", "Okay", "Good"][n - 1]}</button>)}</div></div>
          ))}
        </div>
        <h2>Today</h2>
        <div className="card">
          <div className="line feel"><span>Water</span><div className="count2"><button type="button" aria-label="One glass less" disabled={!water} onClick={() => act({ do: "water", day: today, n: water - 1 })}>−</button><b>{water}</b><button type="button" aria-label="One glass more" onClick={() => act({ do: "water", day: today, n: water + 1 })}>+</button></div></div>
          {Object.entries(b.exercise ?? {}).map(([id, e]) => <div key={id} className="line"><span>{e.what}</span><em>{e.mins} min</em><button type="button" className="x" aria-label={`Remove ${e.what}`} onClick={() => act({ do: "moved", day: today, item: id, what: "", mins: 0 })}><Cross /></button></div>)}
          {adding === "moved" ? <Moved today={today} onDone={() => setAdding(null)} /> : <button type="button" className="line add" onClick={() => setAdding("moved")}><span>Add exercise</span></button>}
          {b.slept || b.steps ? <button type="button" className="line" onClick={() => setView("phone")}><span>From your iPhone</span><em>{[b.slept && `${time(b.slept)} asleep`, b.steps && `${b.steps.toLocaleString("en-GB")} steps`].filter(Boolean).join(", ")}</em></button> : <button type="button" className="line add" onClick={() => setView("phone")}><span>Get sleep and steps from your iPhone</span></button>}
        </div>
        <h2>Appointments</h2>
        <div className="card">
          {visits.map(([id, v]) => <div key={id} className="line test"><span><b>{v.title}</b><small>{dateName(v.date)}{v.time ? `, ${v.time}` : ""}</small></span><em>{inDays(today, v.date).replace(/^in /, "")}</em><button type="button" className="x" aria-label={`Remove ${v.title}`} onClick={() => { if (window.confirm(`Remove ${v.title}?`)) act({ do: "drop", from: "visits", item: id }); }}><Cross /></button></div>)}
          {adding === "visit" ? <NewVisit today={today} onDone={() => setAdding(null)} /> : <button type="button" className="line add" onClick={() => setAdding("visit")}><span>Add an appointment</span></button>}
        </div>
        {found && <p className="found">{found}</p>}
      </div>
    </section>
  );
}

function Moved({ today, onDone }: { today: DayKey; onDone: () => void }) {
  const what = useRef<HTMLInputElement>(null);
  const [mins, setMins] = useState(30);
  useEffect(() => what.current?.focus(), []);
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); const v = what.current?.value.trim(); if (!v) return what.current?.focus(); act({ do: "moved", day: today, item: uid(), what: v, mins }); onDone(); }}>
      <input ref={what} placeholder="Squash, gym, run" maxLength={60} aria-label="What you did" />
      <div className="chips">{[15, 30, 45, 60, 90].map((m) => <button key={m} type="button" className={mins === m ? "on" : ""} onClick={() => setMins(m)}>{m} min</button>)}</div>
      <div className="two"><button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="btn">Add</button></div>
    </form>
  );
}
function NewVisit({ today, onDone }: { today: DayKey; onDone: () => void }) {
  const title = useRef<HTMLInputElement>(null), date = useRef<HTMLInputElement>(null), at = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  useEffect(() => title.current?.focus(), []);
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); const day = date.current?.value ?? ""; if (!title.current?.value.trim() || !isDay(day)) return setNote("It needs a name and a date."); act({ do: "visit", item: uid(), title: title.current.value, date: day, ...(at.current?.value ? { time: at.current.value } : {}) }); onDone(); }}>
      <input ref={title} placeholder="Chiropractor" maxLength={120} aria-label="Who with" />
      <div className="two"><input ref={date} type="date" min={today} aria-label="Date" /><input ref={at} type="time" aria-label="Time" /></div>
      {note && <p className="say" role="status">{note}</p>}
      <div className="two"><button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="btn">Add</button></div>
    </form>
  );
}

const Outline = ({ slot }: { slot: SlotId }) => <svg viewBox="0 0 90 120" className="outline" aria-hidden>{slot === "face" ? <path d="M45 22c-15 0-23 11-23 27 0 19 11 33 23 33s23-14 23-33c0-16-8-27-23-27zM34 79v9c0 6-15 7-24 14v18M56 79v9c0 6 15 7 24 14v18" /> : <path d="M45 8c-5 0-8 4-8 9s3 10 8 10 8-5 8-10-3-9-8-9zM40 27c0 5-15 4-17 11l-5 32M50 27c0 5 15 4 17 11l5 32M31 45l2 25-3 46M59 45l-2 25 3 46M45 74l-3 42M45 74l3 42" />}</svg>;

/** Face, then body, without leaving the camera. The last one shows faintly on top so they line up. */
function Camera({ tree, today, onClose }: { tree: Tree; today: DayKey; onClose: () => void }) {
  const [i, setI] = useState(() => Math.max(0, SLOTS.findIndex(([s]) => !shot(tree, today, s))));
  const [slot, name] = SLOTS[i];
  const [count, setCount] = useState(0);
  const [taken, setTaken] = useState<{ blob: Blob; url: string; w: number; h: number } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const before = daysWith(tree, slot).filter((d) => d < today).at(-1);
  useEffect(() => {
    let over = false, stream: MediaStream | null = null;
    const el = video.current;
    navigator.mediaDevices?.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1440 } } }).then((s) => {
      if (over) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      if (el) { el.srcObject = s; void el.play().catch(() => undefined); }
    }).catch(() => setNote("The camera is off for this app. Allow it when your phone asks."));
    return () => { over = true; stream?.getTracks().forEach((t) => t.stop()); if (el) el.srcObject = null; };
  }, []);
  const snap = () => {
    const v = video.current;
    if (!v?.videoWidth) return setNote("The camera isn't ready yet.");
    // The same 3:4 frame he sees, the way a mirror shows it.
    const w = Math.min(v.videoWidth, v.videoHeight * 0.75), h = w / 0.75, W = Math.min(960, Math.round(w)), H = Math.round(W / 0.75), c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d")!;
    x.translate(W, 0); x.scale(-1, 1);
    x.drawImage(v, (v.videoWidth - w) / 2, (v.videoHeight - h) / 2, w, h, 0, 0, W, H);
    c.toBlob((blob) => blob && setTaken({ blob, url: URL.createObjectURL(blob), w: W, h: H }), "image/jpeg", 0.8);
  };
  useEffect(() => { if (!count) return; const t = setTimeout(() => { if (count === 1) snap(); setCount(count - 1); }, 1000); return () => clearTimeout(t); }, [count]);
  const again = () => { if (taken) URL.revokeObjectURL(taken.url); setTaken(null); setNote(""); };
  const keep = async () => {
    if (!taken) return;
    setBusy(true);
    const id = await upload(taken.blob);
    setBusy(false);
    if (!id) return setNote("No signal, so it isn't saved yet. Try again in a moment.");
    act({ do: "photo", day: today, slot, photo: { id, w: taken.w, h: taken.h, at: 0 } });
    again();
    if (i + 1 < SLOTS.length) setI(i + 1); else onClose();
  };
  return (
    <div className="cover camera">
      <header><h1>{name}</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>
      <div className="frame">
        <video ref={video} playsInline muted />
        {/* eslint-disable-next-line @next/next/no-img-element -- it only exists on this phone */}
        {taken ? <img src={taken.url} alt="The one you just took" /> : before ? <Picture id={shot(tree, before, slot)?.id} alt="" className="ghost" /> : <Outline slot={slot} />}
        {count > 0 && <b className="tick" role="timer">{count}</b>}
      </div>
      <p className="say" role="status">{note}</p>
      {taken ? <div className="two"><button type="button" className="quiet" onClick={again}>Again</button><button type="button" className="btn" disabled={busy} onClick={keep}>{busy ? "Saving" : "Keep"}</button></div> : <div className="two"><button type="button" className="quiet" disabled={count > 0} onClick={() => setCount(10)}>In 10 seconds</button><button type="button" className="btn" disabled={count > 0} onClick={() => setCount(3)}>Take it</button></div>}
    </div>
  );
}

function Compare({ tree, onClose }: { tree: Tree; onClose: () => void }) {
  const [slot, setSlot] = useState<SlotId>(daysWith(tree, "body").length > 1 ? "body" : "face");
  const days = daysWith(tree, slot);
  const [pick, setPick] = useState<[DayKey | null, DayKey | null]>([null, null]);
  const two = [pick[0] && days.includes(pick[0]) ? pick[0] : days[0], pick[1] && days.includes(pick[1]) ? pick[1] : days.at(-1)];
  return (
    <div className="cover">
      <header><h1>Compare</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>
      <div className="chips">{SLOTS.map(([id, n]) => <button key={id} type="button" className={slot === id ? "on" : ""} onClick={() => setSlot(id)}>{n}</button>)}</div>
      <div className="pair">{two.map((d, i) => <label key={i}>{d && <Picture id={shot(tree, d, slot)?.id} alt={`${slot} on ${longName(d)}`} />}<select value={d ?? ""} onChange={(e) => setPick(i ? [pick[0], e.target.value] : [e.target.value, pick[1]])} aria-label={i ? "Second day" : "First day"}>{days.map((x) => <option key={x} value={x}>{dateName(x)} {x.slice(0, 4)}</option>)}</select></label>)}</div>
    </div>
  );
}

/** How to build the iPhone Shortcut, with the two things it needs ready to copy, and the old app's photos. */
function FromPhone({ onClose }: { onClose: () => void }) {
  const [key, setKey] = useState("");
  const [note, setNote] = useState("");
  const code = useRef<HTMLInputElement>(null);
  const copy = async (what: string, value: string) => { await navigator.clipboard.writeText(value).catch(() => undefined); setNote(`${what} copied.`); };
  useEffect(() => { void ask<{ key: string }>({ want: "health" }).then((r) => setKey(r?.key ?? "")); }, []);
  return (
    <div className="cover">
      <header><h1>From your iPhone</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>
      <div className="scroll">
        <div className="two"><button type="button" className="btn" onClick={() => copy("Address", `${location.origin}/api/life/health`)}>Copy address</button><button type="button" className="btn" disabled={!key} onClick={() => copy("Key", `Bearer ${key}`)}>Copy key</button></div>
        <ol className="steps">
          <li>Open <b>Shortcuts</b>, press <b>+</b>, and name it Life Right.</li>
          <li>Add <b>Find Health Samples</b>. Type is <b>Sleep</b>, start date is in the last <b>1 day</b>.</li>
          <li>Add <b>Repeat with Each</b>. Inside it, add <b>Text</b>: Start Date | End Date | Value, all from Repeat Item. Set both dates to <b>ISO 8601</b> with the time on.</li>
          <li>After End Repeat, add <b>Combine Text</b> with new lines.</li>
          <li>Add <b>Find Health Samples</b> again. Type is <b>Steps</b>, start date is <b>today</b>, group by <b>day</b>.</li>
          <li>Add <b>Get Contents of URL</b> and paste the address. Method is <b>POST</b>. Add a header called <b>Authorization</b> and paste the key.</li>
          <li>Request body is <b>JSON</b>. Add text <b>sleep</b> with the combined text, and text <b>steps</b> with the steps.</li>
          <li>Run it once and allow Health. Then in <b>Automation</b>, pick <b>App</b>, Life Right, Is Opened, and Run Immediately.</li>
        </ol>
        <h2>Photos from the old app</h2>
        <form className="card form" onSubmit={async (e) => { e.preventDefault(); const c = code.current?.value.trim() ?? ""; if (!/^\d{6}$/.test(c)) return setNote("It's the six numbers you set for photos."); setNote("Opening them"); setNote(await bringOld(c, (n, of) => setNote(`${n} of ${of}`)).catch(() => "That didn't work. Try again.")); }}><input ref={code} inputMode="numeric" type="password" autoComplete="off" maxLength={6} placeholder="Your old six-digit photo code" aria-label="Old photo code" /><button className="btn">Bring them across</button></form>
      </div>
      <p className="say" role="status">{note}</p>
    </div>
  );
}
