"use client";

import { useEffect, useRef, useState } from "react";
import type { DayKey } from "../rules/days.ts";
import { channels, dailyViews, inPlace, posted, totalViews, videos } from "../rules/youtube.ts";
import type { Tree } from "../rules/types.ts";
import { Bars } from "./Bars.tsx";
import { Cross } from "./bits.tsx";
import { Picture } from "./Health.tsx";
import { act, ask, lookUp, mendAlerts, uid } from "./store.ts";

const HOUR = 3600_000;
let looked = 0;

export function YouTube({ tree, today }: { tree: Tree; today: DayKey }) {
  const list = channels(tree), places = inPlace(tree);
  const linked = list.some((c) => c.yt);
  useEffect(() => { if (linked && Date.now() - looked > HOUR) { looked = Date.now(); void lookUp(); } }, [linked]);
  const [open, setOpen] = useState<string | null>(null), shown = videos(tree).find((v) => v.id === open && ["review", "script", "approved"].includes(v.state));
  if (shown) return <div className="cover"><header><h1>{shown.state === "review" ? "Review" : shown.state === "script" ? "Script" : "Approved"}</h1><button type="button" className="x" aria-label="Close" onClick={() => setOpen(null)}><Cross /></button></header><div className="scroll"><VideoCard v={shown} /></div></div>;
  return (
    <section className="home">
      <div className="daypick"><h1>YouTube</h1></div>
      <div className="flow roomy lyt">
        <Bars days={dailyViews(tree, today)} colours={list.map((c) => c.colour)} names={list.map((c) => c.name)} total={totalViews(tree).toLocaleString("en-GB")} unit="views" also={`${posted(tree)} posted`} label="New views on each of the last 28 days" />
        {places.length > 0 && <div className="card after">{places.map((v) => v.state !== "making" ? <button key={v.id} type="button" className="vid" onClick={() => setOpen(v.id)}><Thumb v={v} /><span><b>{v.title}</b><em>{v.state === "review" ? "Review it" : v.state === "script" ? "Read the script" : "Ready to upload"}</em></span></button> : <div key={v.id} className="vid"><Thumb v={v} /><span><b>{v.title}</b><i><i style={{ width: `${v.pct ?? 0}%` }} /></i><small>{v.pct ?? 0}%, {(v.doing ?? "making it").replace(/^./, (c) => c.toLowerCase())}</small></span></div>)}</div>}
      </div>
    </section>
  );
}

const PAPER = ["#ffd83d", "#8fd6ff", "#ffa7a0", "#b9e88a"];
/** The real thumbnail once there is one. Until then a practice one, drawn as crudely as the channel is. */
function Thumb({ v }: { v: { id: string; title: string; thumb?: string } }) {
  if (v.thumb) return <span className="thumb"><Picture id={v.thumb} alt="" /></span>;
  const n = [...v.title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);
  return (
    <span className="thumb practice" style={{ background: PAPER[n % PAPER.length] }} aria-hidden>
      <svg viewBox="0 0 160 90"><g fill="#a9693d" stroke="#1a1208" strokeWidth="2.600" strokeLinejoin="round" strokeLinecap="round"><path d="M46 70l1 12 7 0-1-12M108 70l2 12 7-1-2-12" /><path d="M37 60c-9 0-17-7-19-17" fill="none" /><path d="M34 63c-3-10 6-14 18-14l58 1c9 0 13 4 12 12-1 9-8 11-18 11l-52-1c-10 0-16-2-18-9z" /><path d="M110 55c-3-15 3-26 15-26 9 0 13 6 14 12l14 5c4 2 3 8-2 8l-17 2c-4 5-12 7-24-1z" /><path d="M117 32c-8 0-13 10-10 24 6 2 10-2 11-9" fill="#7d4826" /></g><circle cx="130" cy="41" r="2.400" fill="#1a1208" /><circle cx="153" cy="48" r="3" fill="#1a1208" /></svg>
      <b style={v.title.length > 24 ? { fontSize: 12.5 } : undefined}>{v.title.replace(/^What even (is|are) /i, "").replace(/^./, (c) => c.toUpperCase()).replace(/\?.*$/, "?")}</b>
    </span>
  );
}

/** In Settings: his channels. */
export function Channels({ tree }: { tree: Tree }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="card">
      {channels(tree).map((c) => <ChannelRow key={c.id} c={c} />)}
      {adding ? <form className="line one" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("name"); if (typeof v === "string" && v.trim()) act({ do: "channel", item: uid(), name: v }); setAdding(false); }}><input name="name" autoFocus placeholder="Channel name" maxLength={60} aria-label="Channel name" /></form> : <button type="button" className="line add" onClick={() => setAdding(true)}><span>Add a channel</span></button>}
    </div>
  );
}

function ChannelRow({ c }: { c: { id: string; name: string; yt?: string; colour: string } }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const box = useRef<HTMLInputElement>(null);
  if (!open) return <button type="button" className="line" onClick={() => setOpen(true)}><i className="spot" style={{ background: c.colour }} /><span>{c.name}</span><em>{c.yt ? "" : "Link it"}</em></button>;
  return (
    <form className="form" onSubmit={async (e) => { e.preventDefault(); const link = box.current?.value.trim(); if (!link) return setOpen(false); setNote("Looking"); const r = await lookUp({ channel: c.id, link }); if (r === "ok") setOpen(false); else setNote(r === "none" ? "YouTube doesn't know that one." : "No signal."); }}>
      <input ref={box} placeholder="@name or link to the channel" autoCapitalize="off" autoCorrect="off" maxLength={200} aria-label={`YouTube address for ${c.name}`} />
      {note && <p className="say" role="status">{note}</p>}
      <div className="two"><button type="button" className="quiet" onClick={() => setOpen(false)}>Cancel</button><button className="btn">Link</button></div>
    </form>
  );
}

function VideoCard({ v }: { v: ReturnType<typeof videos>[number] }) {
  const [saying, setSaying] = useState(false);
  const [note, setNote] = useState("");
  const words = useRef<HTMLTextAreaElement>(null);
  const copy = async (what: string, t: string) => { await navigator.clipboard.writeText(t).catch(() => undefined); setNote(`${what} copied`); };
  return (
    <div className="card video">
      <p className="ask">{v.state === "review" ? "Please review before I post" : v.state === "script" ? "Read this before the voice gets made" : "Approved. Ready for you to upload"}</p>
      {v.thumb && <Picture id={v.thumb} alt={`Thumbnail for ${v.title}`} />}
      <p className="t">{v.title}</p>
      {v.state === "script" && <div className="script"><p>{v.script}</p>{(v.facts ?? []).length > 0 && <ul>{v.facts!.map((f, i) => { const [say, at] = [f.slice(0, f.lastIndexOf("|")).trim(), f.slice(f.lastIndexOf("|") + 1).trim()]; return <li key={i}>{say} {/^https:\/\//.test(at) && <a href={at} target="_blank" rel="noopener noreferrer">Check it</a>}</li>; })}</ul>}</div>}
      {v.about && v.state !== "script" && <p className="about">{v.about}</p>}
      {v.link && <a className="btn soft" href={v.link} target="_blank" rel="noopener noreferrer">Watch it</a>}
      {v.state === "approved" ? (
        <>
          <div className="two"><button type="button" className="btn soft" onClick={() => copy("Title", v.title)}>Copy title</button><button type="button" className="btn soft" disabled={!v.about} onClick={() => copy("Description", v.about ?? "")}>Copy description</button></div>
          <a className="btn" href="https://studio.youtube.com" target="_blank" rel="noopener noreferrer">Open YouTube Studio</a>
          <button type="button" className="quiet" onClick={() => act({ do: "posted", video: v.id })}>It&apos;s posted</button>
        </>
      ) : saying ? (
        <form onSubmit={(e) => { e.preventDefault(); if (act({ do: "change", video: v.id, text: words.current?.value ?? "" })) words.current?.focus(); }}>
          <textarea ref={words} autoFocus rows={4} placeholder="What's wrong with it?" maxLength={2000} aria-label="What to change" />
          <div className="two"><button type="button" className="quiet" onClick={() => setSaying(false)}>Cancel</button><button className="btn">Send it back</button></div>
        </form>
      ) : (
        <div className="two"><button type="button" className="btn soft" onClick={() => setSaying(true)}>Change this</button><button type="button" className="btn" onClick={() => act({ do: "approve", video: v.id })}>{v.state === "script" ? "Approve script" : "Approve"}</button></div>
      )}
      {note && <small role="status">{note}</small>}
    </div>
  );
}

/** Asks the phone once. After that it tells him when a video is waiting for him, and nothing else: the evening reminder is only in the app. It says On only when a real check has just passed. */
export function Notify() {
  const [state, setState] = useState<"checking" | Awaited<ReturnType<typeof mendAlerts>>>("checking");
  const [note, setNote] = useState("");
  useEffect(() => { let here = true; void mendAlerts().then((s) => { if (here) setState(s); }); return () => { here = false; }; }, []);
  const go = async () => {
    if ((await Notification.requestPermission()) !== "granted") return setNote("Your phone said no. Allow it in Settings, Notifications.");
    setNote("Setting it up");
    const s = await mendAlerts();
    setState(s);
    setNote(s === "on" ? "" : "That didn't work. Try again with signal.");
  };
  const test = async () => { setNote("Sending"); setNote((await ask<{ sent: boolean }>({ want: "push-test" }))?.sent ? "Sent. It should be here now." : "It didn't go. Try again with signal."); };
  if (state === "checking") return <div className="line still"><span>Video alerts</span><em>Checking</em></div>;
  if (state === "missing") return <div className="line still"><span>Add this to your Home Screen for video alerts</span></div>;
  return state === "on" ? <button type="button" className="line" onClick={test}><span>{note || "Video alerts are on"}</span><em>{note ? "" : "Send a test"}</em></button> : <button type="button" className="line add" onClick={go}><span>{note || (state === "broken" ? "Video alerts have stopped. Fix them" : "Tell me when a video is ready")}</span></button>;
}
