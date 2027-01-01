"use client";

import { useEffect, useRef, useState } from "react";
import { dateName, longName, dayAt, isOpen, type DayKey } from "../rules/days.ts";
import { MAX_HABITS, MAX_NAME, canChangeHabits, habitsOn, isTicked, latestHabits, nextChange, progressOn, talksOf } from "../rules/habits.ts";
import { ICON_IDS, iconFor } from "../rules/icons.ts";
import type { LookChoice } from "../rules/look.ts";
import { todosOn } from "../rules/ops.ts";
import { isThin } from "../rules/rate.ts";
import { stillToDo } from "../rules/tonight.ts";
import type { DayTalk, Habit, Tree } from "../rules/types.ts";
import { Tests, testsAhead } from "./Academics.tsx";
import { Cross, Icon, Tick, Lock, minsSecs } from "./bits.tsx";
import { DrawS } from "./Draw.tsx";
import { isQuiet, setQuiet } from "./sound.ts";
import { HabitRows, TodoRows } from "./Habits.tsx";
import { Picture } from "./Health.tsx";
import { act, ask, canBadge, forgetLink, isBadged, links, setBadged, uid } from "./store.ts";
import { Goals } from "./Kill.tsx";
import { Projects } from "./Oxford.tsx";

/** One day. Yesterday can still be ticked and submitted here until midday. */
export function DayPage({ tree, day, now, onClose, onSubmit }: { tree: Tree; day: DayKey; now: number; onClose: () => void; onSubmit: () => void }) {
  const d = tree.days?.[day], p = progressOn(tree, day, now), r = tree.ratings?.[day], todos = todosOn(tree, day), open = isOpen(day, now) && habitsOn(tree, day).length > 0;
  return (
    <main className="page">
      <header><h1>{longName(day)}</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>
      <div className="scroll">
        {!p.logged && !d?.photos && !d?.talks && !open ? <p className="big">Nothing written on this one.</p> : (
          <>
            <p className="score">{typeof r?.score === "number" && !isThin(tree, day) && !isOpen(day, now) && <b>{r.score.toFixed(2)}</b>}{p.logged && <span>{p.done} of {p.total}</span>}</p>
            {d?.photos && <div className="strip2">{Object.entries(d.photos).map(([k, f]) => <Picture key={k} id={f.id} alt={f.cap ?? k} />)}</div>}
            {d?.journal && <p className="journal">{d.journal}</p>}
            {d?.private && <p className="journal mine"><Lock />{d.private}</p>}
            {d?.talks && <div className="card talks"><Listen list={talksOf(d, false)} name="What you said" /><Listen list={talksOf(d, true)} name="Personal" mine /></div>}
            {open ? <HabitRows tree={tree} day={day} now={now} /> : <div className="card">{habitsOn(tree, day).map((h) => <div key={h.id} className="line still"><Icon id={iconFor(h)} size={19} /><span>{h.name}</span><i className={`k${isTicked(d, h.id) ? " on" : ""}`}>{isTicked(d, h.id) && <Tick />}</i></div>)}</div>}
            {todos.length > 0 && <><h2>To do</h2>{open ? <TodoRows tree={tree} day={day} now={now} /> : <div className="card">{todos.map((t) => <div key={t.slot} className="line still"><span>{t.text}</span><i className={`k${t.done ? " on" : ""}`}>{t.done && <Tick />}</i></div>)}</div>}</>}
          </>
        )}
      </div>
      {open && <><DrawS onDone={onSubmit} /><button type="button" className="quiet" onClick={onSubmit}>Write about the day</button></>}
    </main>
  );
}

/** One part of what he said that day, to hear again. Said in a few goes, it plays them one after another. */
function Listen({ list, name, mine }: { list: DayTalk[]; name: string; mine?: boolean }) {
  const [at, setAt] = useState<number | null>(null), [on, setOn] = useState(false), [done, setDone] = useState(0), [note, setNote] = useState("");
  const el = useRef<HTMLAudioElement>(null), here = useRef(true);
  const url = useRef("");
  const put = (blob?: Blob) => { if (url.current) URL.revokeObjectURL(url.current); url.current = blob ? URL.createObjectURL(blob) : ""; return url.current; };
  useEffect(() => { here.current = true; return () => { here.current = false; if (url.current) URL.revokeObjectURL(url.current); }; }, []);
  if (!list.length) return null;
  const total = list.reduce((n, t) => n + t.secs, 0), before = list.slice(0, at ?? 0).reduce((n, t) => n + t.secs, 0), so = at === null ? 0 : Math.min(total, before + done);
  const load = async (i: number) => {
    setNote(""); setAt(i); setDone(0);
    const id = list[i].id, l = await links([id]), r = l[id] ? await fetch(l[id]).catch(() => null) : null;
    const blob = r?.ok ? await r.blob().catch(() => null) : null, a = el.current;
    if (!here.current || !a) return;
    if (!blob) { forgetLink(id); setAt(null); setNote("Needs signal"); return; }
    a.src = put(blob);
    // If the phone won't start it by itself, the button still says play, and the next tap does it.
    void a.play().catch(() => undefined);
  };
  const press = () => { const a = el.current; if (at === null) { /* Inside the tap, so an iPhone lets it play once it has arrived. */ a?.load(); void load(0); } else if (a?.paused) void a.play().catch(() => undefined); else a?.pause(); };
  return (
    <button type="button" className="line talk" onClick={press} aria-label={`${on ? "Pause" : "Play"} ${name}`}>
      <svg className="pp" viewBox="0 0 24 24" aria-hidden>{on ? <path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" /> : <path d="M8 5v14l11-7z" />}</svg>
      <span>{mine && <Lock />}{name}</span><em>{note || (at === null ? minsSecs(total) : `${minsSecs(so)} / ${minsSecs(total)}`)}</em>
      <audio ref={el} onPlay={() => setOn(true)} onPause={() => setOn(false)} onTimeUpdate={(e) => setDone(e.currentTarget.currentTime)} onEnded={() => { setOn(false); if (at !== null && at + 1 < list.length) void load(at + 1); else { setAt(null); setDone(0); } }} />
    </button>
  );
}

/** Fifteen lines to type in, and a handle to drag each one into its place. */
export function Setup({ tree, onDone, first }: { tree: Tree; onDone: () => void; first: boolean }) {
  const [rows, setRows] = useState<Habit[]>(() => { const have = latestHabits(tree); return [...have, ...Array.from({ length: Math.max(0, MAX_HABITS - have.length) }, () => ({ id: uid(), name: "" }))]; });
  const [picking, setPicking] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const filled = rows.filter((h) => h.name.trim());
  const rename = (id: string, name: string) => setRows((r) => r.map((h) => (h.id === id ? { ...h, name } : h)));
  const move = (id: string, y: number) => {
    const els = [...(list.current?.children ?? [])] as HTMLElement[];
    const to = els.findIndex((el) => { const b = el.getBoundingClientRect(); return y < b.top + b.height / 2; });
    setRows((r) => { const from = r.findIndex((h) => h.id === id); let i = to < 0 ? r.length - 1 : to; if (i > from) i = to < 0 ? i : i - 1; if (i === from) return r; const n = [...r]; const [h] = n.splice(from, 1); n.splice(i, 0, h); return n; });
  };
  const save = () => { const why = act({ do: "habits", list: filled.map((h) => ({ id: h.id, name: h.name.trim(), ...(h.icon ? { icon: h.icon } : {}) })) }); if (why) setNote(why === "not-the-first" ? `Your habits open up again on ${dateName(nextChange(Date.now()))}.` : "That didn't save. Check the names."); else onDone(); };
  return (
    <main className="page setup">
      <header><h1>{first ? "Your habits" : "Change habits"}</h1>{!first && <button type="button" className="x" aria-label="Close" onClick={onDone}><Cross /></button>}</header>
      <p className="sub">The top one gets the crown. Drag to reorder.</p>
      <div className="scroll">
        <div className="card" ref={list}>
          {rows.map((h, i) => (
            <div key={h.id} className={`edit${drag === h.id ? " drag" : ""}`}>
              <button type="button" className="pick" aria-label={`Icon for habit ${i + 1}`} onClick={() => setPicking(picking === h.id ? null : h.id)} disabled={!h.name.trim()}>{h.name.trim() ? <Icon id={iconFor(h)} size={20} /> : <b>{i + 1}</b>}</button>
              <input value={h.name} maxLength={MAX_NAME} onChange={(e) => rename(h.id, e.target.value)} aria-label={`Habit ${i + 1}`} autoCorrect="off" enterKeyHint={i < MAX_HABITS - 1 ? "next" : "done"} onKeyDown={(e) => { if (e.key !== "Enter") return; const all = list.current?.querySelectorAll("input"); if (all?.[i + 1]) all[i + 1].focus(); else e.currentTarget.blur(); }} />
              <button type="button" className="grip" aria-label={`Move habit ${i + 1}. Use the arrow keys.`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(h.id); }} onPointerMove={(e) => drag === h.id && move(h.id, e.clientY)} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)} onKeyDown={(e) => { const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (!by || !rows[i + by]) return; e.preventDefault(); const n = [...rows]; [n[i], n[i + by]] = [n[i + by], n[i]]; setRows(n); }}><i /><i /><i /></button>
              {picking === h.id && <div className="icons">{ICON_IDS.map((id) => <button key={id} type="button" aria-label={id} className={iconFor(h) === id ? "on" : ""} onClick={() => { setRows((r) => r.map((x) => (x.id === h.id ? { ...x, icon: id } : x))); setPicking(null); }}><Icon id={id} size={22} /></button>)}</div>}
            </div>
          ))}
        </div>
      </div>
      <p className="say" role="status">{note}</p>
      <button type="button" className="btn" disabled={!filled.length} onClick={save}>{filled.length === MAX_HABITS || !filled.length ? "Save" : `Save ${filled.length}`}</button>
    </main>
  );
}

const LOOK_NAMES: [LookChoice, string][] = [["auto", "Follow the sun"], ["sunrise", "Sunrise"], ["day", "Day"], ["sunset", "Sunset"], ["night", "Night"]];
type Paired = { me: string; devices: { id: string; name: string; seen?: number }[] };

export function Settings({ start, tree, now, look, setLook, onHabits, onPhone, onClose, unsent, online }: { start?: "goals"; tree: Tree; now: number; look: LookChoice; setLook: (l: LookChoice) => void; onHabits: () => void; onPhone: () => void; onClose: () => void; unsent: number; online: boolean }) {
  const [quiet, setQ] = useState(isQuiet), [red, setRed] = useState(isBadged);
  const [code, setCode] = useState("");
  const [paired, setPaired] = useState<Paired | null>(null);
  const [note, setNote] = useState("");
  const open = canChangeHabits(tree, now);
  const ideas = Object.entries(tree.notnow ?? {}).sort((a, b) => a[1].at - b[1].at);
  const idea = useRef<HTMLInputElement>(null);
  const need = () => setNote("That needs signal.");
  const [page, setPage] = useState<"look" | "tests" | "notnow" | "devices" | "goals" | "projects" | null>(start ?? null);
  const tests = testsAhead(tree, dayAt(now));
  const say = <p className="say" role="status">{note || (unsent ? `${unsent} waiting for signal` : online ? "Everything's saved" : "No signal")}</p>;
  const sub = (title: string, inside: React.ReactNode) => <main className="page"><header><h1>{title}</h1><button type="button" className="x" aria-label="Back" onClick={() => { setPage(null); setNote(""); }}><Cross /></button></header><div className="scroll">{inside}</div>{say}</main>;
  if (page === "look") return sub("Look", <div className="card">{LOOK_NAMES.map(([id, name]) => <button key={id} type="button" className="line" onClick={() => setLook(id)}><span>{name}</span><i className={`k${look === id ? " on" : ""}`}>{look === id && <Tick />}</i></button>)}<button type="button" className="line" onClick={() => navigator.geolocation?.getCurrentPosition((p) => { act({ do: "place", place: { lat: p.coords.latitude, lon: p.coords.longitude, name: "Here" } }); setNote("The sun now follows where you are."); }, () => setNote("Your phone didn't share where you are."), { maximumAge: 6e5, timeout: 1e4 })}><span>Use the sun where I am</span><em>{tree.settings?.place?.name ?? "Bristol"}</em></button></div>);
  if (page === "tests") return sub("Tests", <Tests tree={tree} today={dayAt(now)} />);
  if (page === "goals") return sub("Kill list", <Goals tree={tree} />);
  if (page === "projects") return sub("Projects", <Projects tree={tree} />);
  if (page === "notnow") return sub("Not now", <>
    <div className="card">
      {ideas.map(([id, n]) => <div key={id} className="line"><span>{n.text}</span><button type="button" className="x" aria-label={`Remove ${n.text}`} onClick={() => act({ do: "not-now", item: id, text: "" })}><Cross /></button></div>)}
      <form className="line" onSubmit={(e) => { e.preventDefault(); const v = idea.current?.value ?? ""; if (!v.trim()) return; act({ do: "not-now", item: uid(), text: v }); if (idea.current) idea.current.value = ""; }}><input ref={idea} placeholder="An idea for later" maxLength={300} aria-label="An idea for later" /></form>
    </div>
    {dayAt(now).endsWith("-01") && ideas.length > 0 && <p className="sub">It&apos;s the 1st. You can pick one small thing from this list.</p>}
  </>);
  if (page === "devices") return sub("Devices", <div className="card">
    <button type="button" className="line" onClick={async () => { const r = await ask<{ code: string }>({ want: "code" }); if (r) setCode(r.code); else need(); }}><span>{code || "Pair another device"}</span><em>{code && "15 minutes"}</em></button>
    {paired ? paired.devices.map((d) => <div key={d.id} className="line"><span>{d.name}{d.id === paired.me && ", this one"}</span>{d.id !== paired.me && <button type="button" className="x" aria-label={`Remove ${d.name}`} onClick={async () => setPaired((await ask<Paired>({ want: "forget", id: d.id })) ?? paired)}><Cross /></button>}</div>) : <button type="button" className="line" onClick={async () => { const r = await ask<Paired>({ want: "devices" }); if (r) setPaired(r); else need(); }}><span>See paired devices</span></button>}
    <button type="button" className="line" onClick={async () => { const r = await ask<{ path: string }>({ want: "connector" }); if (!r) return need(); await navigator.clipboard.writeText(location.origin + r.path).catch(() => undefined); setNote("Copied. Treat that link like a password."); }}><span>Copy the Claude link</span></button>
  </div>);
  return (
    <main className="page">
      <header><h1>Settings</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>
      <div className="scroll">
        <div className="card menu">
          <button type="button" className="line" onClick={() => setPage("goals")}><span>Kill list</span><em>{Object.keys(tree.goals ?? {}).length || "Write it"}</em></button>
          <button type="button" className="line" onClick={() => setPage("projects")}><span>Projects</span><em>{Object.keys(tree.oxford?.now ?? {}).length || "Add one"}</em></button>
          <button type="button" className="line" onClick={() => setPage("tests")}><span>Tests</span><em>{tests.length || "Add one"}</em></button>
          <button type="button" className="line" onClick={open ? onHabits : undefined} disabled={!open}><span>Change habits</span><em>{open ? "" : `from ${dateName(nextChange(now))}`}</em></button>
          <button type="button" className="line" onClick={() => setPage("look")}><span>Look</span><em>{LOOK_NAMES.find(([id]) => id === look)?.[1]}</em></button>
          <button type="button" className="line" onClick={() => { setQuiet(!quiet); setQ(!quiet); }}><span>Tick sounds</span><i className={`k${quiet ? "" : " on"}`}>{!quiet && <Tick />}</i></button>
          <button type="button" className="line" onClick={async () => { if (!canBadge()) return setNote("Add the app to your home screen first, and open it from there."); const on = await setBadged(!red, stillToDo(tree, dayAt(now)).length); setRed(on); setNote(!red && !on ? "Turn on notifications for Life Right in your phone's own settings." : ""); }}><span>Red number on the icon</span><i className={`k${red ? " on" : ""}`}>{red && <Tick />}</i></button>
          <button type="button" className="line" onClick={onPhone}><span>Sleep and steps from your iPhone</span></button>
          <button type="button" className="line" onClick={() => setPage("devices")}><span>Devices</span></button>
          <div className="line still"><span>Last backup</span><em>{tree.settings?.backup ? dateName(dayAt(tree.settings.backup)) : "None yet"}</em></div>
          <button type="button" className="line" onClick={() => setPage("notnow")}><span>Not now</span><em>{ideas.length || ""}</em></button>
        </div>
      </div>
      {say}
    </main>
  );
}
