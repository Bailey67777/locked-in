"use client";

import { useEffect, useRef, useState } from "react";
import { dateName, longName, type DayKey } from "../rules/days.ts";
import { average, lastNight, restingHeart } from "../rules/face.ts";
import { SHOTS, type Shot } from "../rules/tonight.ts";
import type { PhotoMeta, Tree } from "../rules/types.ts";
import { Cross, useTriple } from "./bits.tsx";
import { bringOld } from "./old.ts";
import { act, ask, forgetLink, links, upload } from "./store.ts";

const NAMES: Record<Shot, string> = { face: "Front face", "face-side": "Side face", body: "Front posture", "body-side": "Side posture" };
/** The old app's photos line up with these. It called its front ones by another name. */
const shot = (tree: Tree, day: DayKey, slot: Shot): PhotoMeta | undefined => { const p = tree.days?.[day]?.photos; return p?.[slot] ?? p?.[`${slot}-front`]; };
const daysWith = (tree: Tree, slot: Shot) => Object.keys(tree.days ?? {}).filter((d) => shot(tree, d, slot)).sort();

export function Picture({ id, className, alt }: { id?: string; className?: string; alt: string }) {
  const [got, setGot] = useState<{ id: string; url: string } | null>(null);
  // Just after the phone wakes the signal often isn't there yet, so it keeps trying until the picture is really on the screen.
  const [go, setGo] = useState(0), t = useRef(0);
  useEffect(() => {
    let here = true;
    const again = () => { if (here) t.current = window.setTimeout(() => setGo((n) => n + 1), Math.min(8000, 500 * 2 ** Math.min(go, 5))); };
    if (id) links([id]).then((l) => { if (!here) return; if (l[id]) setGot({ id, url: l[id] }); else again(); }, again);
    return () => { here = false; clearTimeout(t.current); };
  }, [id, go]);
  const broke = () => { if (!id) return; forgetLink(id); setGot(null); t.current = window.setTimeout(() => setGo((n) => n + 1), Math.min(8000, 500 * 2 ** Math.min(go, 5))); };
  // eslint-disable-next-line @next/next/no-img-element -- private and short-lived: it must not pass through an image service
  return id && got?.id === id ? <img key={`${got.url}${go}`} src={got.url} alt={alt} className={className} draggable={false} onError={broke} /> : null;
}

/** Comparing two days has no button: three quick taps on the word Health. */
export function Health({ tree, today, onCompare }: { tree: Tree; today: DayKey; onCompare: () => void }) {
  const [view, setView] = useState<Shot | null>(null);
  const three = useTriple(onCompare);
  const { slept, score } = lastNight(tree, today), recovery = average(tree, "recovery", today), heart = restingHeart(tree, today), steps = average(tree, "steps", today);
  if (view) return <Camera tree={tree} today={today} first={view} onClose={() => setView(null)} />;
  return (
    <section className="home">
      <div className="daypick"><h1 onClick={three}>Health</h1></div>
      <div className="flow roomy lhe">
        <div className="shots tall">
          {SHOTS.map((id) => { const p = shot(tree, today, id), name = NAMES[id]; return <button key={id} type="button" className="card shot" onClick={() => setView(id)} aria-label={p ? `${name}, taken today` : `Take today's ${name.toLowerCase()} photo`}>{p ? <Picture id={p.id} alt={`${name} today`} /> : <Outline slot={id} />}<b>{name}</b></button>; })}
        </div>
        <div className="card nums four after">
          <div><b>{slept ? <>{Math.floor(Math.round(slept) / 60)}<small>h </small>{Math.round(slept) % 60}<small>m</small></> : "–"}</b><span>Sleep last night</span></div>
          <div><b>{score === undefined ? "–" : <>{Math.round(score)}<small>%</small></>}</b><span>Sleep score</span></div>
          {/* WHOOP's recovery, or Apple's resting heart rate until there is one. */}
          {recovery === undefined && heart !== undefined ? <div><b>{heart}</b><span>Resting heart</span></div> : <div><b>{recovery === undefined ? "–" : <>{Math.round(recovery)}<small>%</small></>}</b><span>Recovery</span></div>}
          <div><b>{steps ? Math.round(steps).toLocaleString("en-GB") : "–"}</b><span>Steps</span></div>
        </div>
      </div>
    </section>
  );
}


/** What to line up with. The side ones face left, and are drawn on a bigger sheet. */
const LINES: Record<Shot, [string, string]> = {
  face: ["0 0 90 120", "M45 22c-15 0-23 11-23 27 0 19 11 33 23 33s23-14 23-33c0-16-8-27-23-27zM34 79v9c0 6-15 7-24 14v18M56 79v9c0 6 15 7 24 14v18"],
  "face-side": ["0 0 300 400", "M112 400C128 368 136 334 132 296C120 294 104 292 96 280C88 268 90 258 92 250C86 246 84 240 88 234C82 230 80 222 86 214C76 212 64 206 62 198C68 184 84 166 90 150C88 138 90 128 94 118C102 84 134 60 172 60C222 60 258 100 258 156C258 204 240 236 226 258C222 290 232 320 252 336C272 346 290 356 300 372"],
  body: ["0 0 90 120", "M45 8c-5 0-8 4-8 9s3 10 8 10 8-5 8-10-3-9-8-9zM40 27c0 5-15 4-17 11l-5 32M50 27c0 5 15 4 17 11l5 32M31 45l2 25-3 46M59 45l-2 25 3 46M45 74l-3 42M45 74l3 42"],
  "body-side": ["0 0 300 400", "M146 22C160 22 168 33 168 46C168 60 160 70 148 70C136 70 128 60 128 47C128 33 134 22 146 22ZM138 68C137 78 122 86 116 102C110 118 116 140 121 160C125 176 120 190 118 208C114 236 118 268 124 296C124 322 129 348 131 372C124 379 108 382 106 390H162M158 68C160 78 176 86 181 104C186 126 170 146 167 166C166 184 186 192 186 214C186 244 167 272 163 298C162 312 172 322 170 338C168 352 158 362 154 372C156 380 164 384 162 390"],
};
const Outline = ({ slot }: { slot: Shot }) => <svg viewBox={LINES[slot][0]} className={`outline${slot.endsWith("side") ? " big" : ""}`} aria-hidden><path d={LINES[slot][1]} /></svg>;

/** All four, one after another, without leaving the camera. The last one of each shows faintly on top so they line up. */
export function Camera({ tree, today, first, onClose }: { tree: Tree; today: DayKey; first?: Shot; onClose: () => void }) {
  const [slot, setSlot] = useState<Shot>(() => first ?? SHOTS.find((s) => !shot(tree, today, s)) ?? SHOTS[0]), name = NAMES[slot];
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
  // The camera never stays on behind something else.
  useEffect(() => { const hide = () => { if (document.hidden) onClose(); }; document.addEventListener("visibilitychange", hide); return () => document.removeEventListener("visibilitychange", hide); }, [onClose]);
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
    const next = SHOTS.find((s) => s !== slot && !shot(tree, today, s));
    if (next) setSlot(next); else onClose();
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

export function Compare({ tree, onClose }: { tree: Tree; onClose: () => void }) {
  const [slot, setSlot] = useState<Shot>(daysWith(tree, "body").length > 1 ? "body" : "face");
  const days = daysWith(tree, slot);
  const [pick, setPick] = useState<[DayKey | null, DayKey | null]>([null, null]);
  const two = [pick[0] && days.includes(pick[0]) ? pick[0] : days[0], pick[1] && days.includes(pick[1]) ? pick[1] : days.at(-1)];
  return (
    <div className="cover">
      <header><h1>Compare</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>
      {days.length < 2 && <p className="big">{days.length ? "One day so far. Take another photo tomorrow." : "No photos here yet."}</p>}
      <div className="chips">{SHOTS.map((id) => <button key={id} type="button" className={slot === id ? "on" : ""} onClick={() => setSlot(id)}>{NAMES[id]}</button>)}</div>
      <div className="pair">{two.map((d, i) => <label key={i}>{d && <Picture id={shot(tree, d, slot)?.id} alt={`${NAMES[slot]} on ${longName(d)}`} />}<select value={d ?? ""} onChange={(e) => setPick(i ? [pick[0], e.target.value] : [e.target.value, pick[1]])} aria-label={i ? "Second day" : "First day"}>{days.map((x) => <option key={x} value={x}>{dateName(x)} {x.slice(0, 4)}</option>)}</select></label>)}</div>
    </div>
  );
}

/** How to build the iPhone Shortcut, with the two things it needs ready to copy, and the old app's photos. */
export function FromPhone({ onClose }: { onClose: () => void }) {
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
          <li>Once more: type is <b>Resting Heart Rate</b>, sort by <b>End Date</b>, latest first, limit <b>1</b>.</li>
          <li>Add <b>Get Contents of URL</b> and paste the address. Method is <b>POST</b>. Add a header called <b>Authorization</b> and paste the key.</li>
          <li>Request body is <b>JSON</b>. Add text <b>sleep</b> with the combined text, text <b>steps</b> with the steps, and text <b>heart</b> with the heart rate.</li>
          <li>Run it once and allow Health. Then in <b>Automation</b>, pick <b>App</b>, Life Right, Is Opened, and Run Immediately.</li>
        </ol>
        <h2>Photos from the old app</h2>
        <form className="card form" onSubmit={async (e) => { e.preventDefault(); const c = code.current?.value.trim() ?? ""; if (!/^\d{6}$/.test(c)) return setNote("It's the six numbers you set for photos."); setNote("Opening them"); setNote(await bringOld(c, (n, of) => setNote(`${n} of ${of}`)).catch(() => "That didn't work. Try again.")); }}><input ref={code} inputMode="numeric" type="password" autoComplete="off" maxLength={6} placeholder="Your old six-digit photo code" aria-label="Old photo code" /><button className="btn">Bring them across</button></form>
      </div>
      <p className="say" role="status">{note}</p>
    </div>
  );
}
