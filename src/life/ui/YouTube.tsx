"use client";

import { useEffect, useRef, useState } from "react";
import type { DayKey } from "../rules/days.ts";
import { AT_ONCE, channels, dailyViews, totalViews, videos } from "../rules/youtube.ts";
import type { Tree } from "../rules/types.ts";
import { Bars } from "./Bars.tsx";
import { Cross } from "./bits.tsx";
import { Picture } from "./Health.tsx";
import { act, ask, lookUp, uid } from "./store.ts";

const HOUR = 3600_000;
let looked = 0;

export function YouTube({ tree, today }: { tree: Tree; today: DayKey }) {
  const list = channels(tree), all = videos(tree), waiting = all.filter((v) => v.state === "review" || v.state === "approved"), making = all.filter((v) => v.state === "making").slice(0, AT_ONCE);
  const linked = list.some((c) => c.yt);
  useEffect(() => { if (linked && Date.now() - looked > HOUR) { looked = Date.now(); void lookUp(); } }, [linked]);
  const [open, setOpen] = useState<string | null>(null), shown = waiting.find((v) => v.id === open);
  if (shown) return <div className="cover"><header><h1>{shown.state === "review" ? "Review" : "Approved"}</h1><button type="button" className="x" aria-label="Close" onClick={() => setOpen(null)}><Cross /></button></header><div className="scroll"><VideoCard v={shown} /></div></div>;
  return (
    <section className="home">
      <div className="daypick"><h1>YouTube</h1></div>
      <div className="flow roomy">
        <Bars days={dailyViews(tree, today)} colours={list.map((c) => c.colour)} names={list.map((c) => c.name)} total={totalViews(tree).toLocaleString("en-GB")} unit="views" label="New views on each of the last 28 days" />
        {waiting.length > 0 && <div className="card after">{waiting.slice(0, 2).map((v) => <button key={v.id} type="button" className="vid" onClick={() => setOpen(v.id)}><Thumb v={v} /><span><b>{v.title}</b><em>{v.state === "review" ? "Review it" : "Ready to upload"}</em></span></button>)}</div>}
        {making.length > 0 && <div className="card after">{making.map((v) => <div key={v.id} className="vid"><Thumb v={v} /><span><b>{v.title}</b><i><i style={{ width: `${v.pct ?? 0}%` }} /></i><small>{v.pct ?? 0}%, {(v.doing ?? "making it").replace(/^./, (c) => c.toLowerCase())}</small></span></div>)}</div>}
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

/** In Settings: his channels, and whether his phone tells him about a video. */
export function Channels({ tree }: { tree: Tree }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="card">
      {channels(tree).map((c) => <ChannelRow key={c.id} c={c} />)}
      {adding ? <form className="line one" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("name"); if (typeof v === "string" && v.trim()) act({ do: "channel", item: uid(), name: v }); setAdding(false); }}><input name="name" autoFocus placeholder="Channel name" maxLength={60} aria-label="Channel name" /></form> : <button type="button" className="line add" onClick={() => setAdding(true)}><span>Add a channel</span></button>}
      <Notify />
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
      <p className="ask">{v.state === "review" ? "Please review before I post" : "Approved. Ready for you to upload"}</p>
      {v.thumb && <Picture id={v.thumb} alt={`Thumbnail for ${v.title}`} />}
      <p className="t">{v.title}</p>
      {v.about && <p className="about">{v.about}</p>}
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
        <div className="two"><button type="button" className="btn soft" onClick={() => setSaying(true)}>Change this</button><button type="button" className="btn" onClick={() => act({ do: "approve", video: v.id })}>Approve</button></div>
      )}
      {note && <small role="status">{note}</small>}
    </div>
  );
}

/** Asks the phone once. After that it tells him when a video is waiting. */
function Notify() {
  const [state, setState] = useState(() => ("Notification" in window && "PushManager" in window ? Notification.permission : "missing"));
  const [note, setNote] = useState("");
  if (state === "granted" && !note) return null;
  const go = async () => {
    const said = await Notification.requestPermission();
    setState(said);
    if (said !== "granted") return setNote("Your phone said no. You can allow it in Settings, Notifications.");
    setNote("Setting it up");
    const k = await ask<{ key: string }>({ want: "push-key" }), reg = await navigator.serviceWorker.ready;
    const sub = k && (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k.key }).catch(() => null));
    setNote(sub && (await ask({ want: "push", sub: sub.toJSON() })) ? "Done. I'll tell you when a video is waiting." : "That didn't work. Try again with signal.");
  };
  return state === "missing" ? <div className="line"><span>Add this to your Home Screen for notifications</span></div> : <button type="button" className="line add" onClick={go}><span>{note || "Tell me when a video's waiting"}</span></button>;
}
