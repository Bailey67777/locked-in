"use client";

import { useEffect, useRef, useState } from "react";
import { clock24, dateAt, dateName, longName, weekdayName, type DayKey } from "../rules/days.ts";
import { PAUSE_AT, channels, dailyViews, totalViews, videos } from "../rules/youtube.ts";
import type { Tree } from "../rules/types.ts";
import { Picture } from "./Health.tsx";
import { act, ask, lookUp, uid } from "./store.ts";

const HOUR = 3600_000, FEW = 3;
let looked = 0;

export function YouTube({ tree, today, now }: { tree: Tree; today: DayKey; now: number }) {
  const list = channels(tree), days = dailyViews(tree, today), top = Math.max(1, ...days.map((d) => d.by.reduce((a, b) => a + b, 0)));
  const [picked, setPicked] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [every, setEvery] = useState(false);
  const all = videos(tree), waiting = all.filter((v) => v.state === "review" || v.state === "approved"), making = all.filter((v) => v.state === "making"), usage = tree.youtube?.usage;
  const linked = list.some((c) => c.yt);
  useEffect(() => { if (linked && Date.now() - looked > HOUR) { looked = Date.now(); void lookUp(); } }, [linked]);
  const shown = picked === null ? null : days[picked];
  return (
    <section className="home">
      <div className="daypick"><h1>YouTube</h1></div>
      <div className="flow roomy">
        <div className="card views">
          <p><b>{(shown ? shown.by.reduce((a, b) => a + b, 0) : totalViews(tree)).toLocaleString("en-GB")}</b> {shown ? `new on ${longName(shown.day)}` : "views"}</p>
          <div className="bars" role="img" aria-label={`New views on each of the last ${days.length} days`} onPointerLeave={() => setPicked(null)}>
            {days.map((d, i) => { const sum = d.by.reduce((a, b) => a + b, 0); return <span key={d.day} onPointerEnter={() => setPicked(i)} onPointerDown={() => setPicked(i)} className={picked === i ? "on" : ""}>{sum ? d.by.map((n, c) => n > 0 && <i key={c} style={{ height: `${(n / top) * 100}%`, background: list[c].colour }} />) : <i className="none" />}</span>; })}
          </div>
          <p className="ends"><span>{dateName(days[0].day)}</span><span>Today</span></p>
          {list.length > 1 && <p className="who">{list.map((c, i) => <span key={c.id}><i style={{ background: c.colour }} />{c.name}{shown ? ` ${shown.by[i].toLocaleString("en-GB")}` : ""}</span>)}</p>}
        </div>
        {waiting.length > 0 && <h2>For you</h2>}
        {waiting.map((v) => <VideoCard key={v.id} v={v} />)}
        {making.length > 0 && <h2>On the way</h2>}
        {making.length > 0 && <div className="card">
          {making.slice(0, every ? undefined : FEW).map((v) => <div key={v.id} className="going"><b>{v.title}</b><span>{v.pct ?? 0}%</span><i><i style={{ width: `${v.pct ?? 0}%` }} /></i><small>{v.doing ?? "Making it"}</small></div>)}
          {making.length > FEW && <button type="button" className="line add" onClick={() => setEvery(!every)}><span>{every ? "Show fewer" : `${making.length - FEW} more`}</span></button>}
        </div>}
        <h2>Channels</h2>
        <div className="card">
          {list.map((c) => <ChannelRow key={c.id} c={c} />)}
          {adding ? <form className="line one" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("name"); if (typeof v === "string" && v.trim()) act({ do: "channel", item: uid(), name: v }); setAdding(false); }}><input name="name" autoFocus placeholder="Channel name" maxLength={60} aria-label="Channel name" /></form> : <button type="button" className="line add" onClick={() => setAdding(true)}><span>Add a channel</span></button>}
          <Notify />
        </div>
        <h2>Claude this week</h2>
        <div className="card usage">
          {usage && usage.resets > now ? <><p><b>{Math.round(usage.pct)}%</b> used, resets {weekdayName(dateAt(usage.resets))} at {clock24(usage.resets)}</p><i><i style={{ width: `${Math.min(100, usage.pct)}%` }} className={usage.pct > PAUSE_AT ? "over" : ""} /></i>{usage.pct > PAUSE_AT && <p>Videos are paused until it resets. Studying comes first.</p>}<small>Updated {dateAt(usage.at) === today ? "today" : dateName(dateAt(usage.at))} at {clock24(usage.at)}</small></> : <small>Nothing yet. Your Mac sends this while you use Claude Code in the terminal.</small>}
        </div>
      </div>
    </section>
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
