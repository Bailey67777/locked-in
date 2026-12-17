"use client";

/**
 * Days: my own private TikTok. One vertical swipe per day (newest first), each day a photo-mode slideshow you tap or
 * swipe through: a title slide with the day number and the three habits, then the photos with a time range and a caption.
 * Slide details live at feed/<date>; the (resized) photos live apart at feedimg/<id> so the feed itself stays tiny.
 */
import { get, onValue, ref, remove, set } from "firebase/database";
import { useCallback, useEffect, useRef, useState } from "react";
import { DATA_PATH, getDb } from "@/lib/firebase";
import { addDays, daysBetween, keyFromDate, parseKey, todayKey } from "@/lib/dates";

const START = "2026-12-18"; // Day 1
const HABITS = [
  { id: "gooning", label: "No Gooning" },
  { id: "goon", label: "1 Goon Max" },
  { id: "exercise", label: "30 Minutes Exercise" },
] as const;
const ALL_HABITS = { gooning: true, goon: true, exercise: true };
const BAR = "calc(54px + env(safe-area-inset-bottom,0px))";

type Slide = { t?: string; e?: string; one?: boolean; h?: string; y?: number };
type DayData = { title?: string; ty?: number; cover?: string; habits?: Record<string, boolean>; slides?: Record<string, Slide> };
type Feed = Record<string, DayData>;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);
const clock = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
};
const range = (t?: string, end?: string) => (t ? (end ? `${clock(t)} – ${clock(end)}` : clock(t)) : "");
const sortedSlides = (d: DayData) =>
  Object.entries(d.slides ?? {})
    .map(([id, s]) => ({ id, ...s }))
    .sort((a, b) => (a.t ?? "99").localeCompare(b.t ?? "99") || a.id.localeCompare(b.id));
const defaultTitle = (date: string) => {
  const n = daysBetween(START, date) + 1;
  return `${n >= 1 ? `day ${n}` : "day in the life"} of tryna max out my stats`;
};

/** The TikTok caption look: white, semi-bold, thin black outline, centred. Sizes are cqw, so a small preview matches the feed. */
const FONT = 'var(--font-tiktok), "TikTok Sans", "Proxima Nova", -apple-system, system-ui, sans-serif';
const ink = (size = 6.1): React.CSSProperties => ({
  color: "#fff", fontSize: `${size}cqw`, fontWeight: 600, lineHeight: 1.14, textAlign: "center", fontFamily: FONT,
  WebkitTextStroke: "1.1cqw #000", paintOrder: "stroke fill", strokeLinejoin: "round",
});

/** The text on a photo, centred at y% of the height. With onY it can be dragged up and down. */
function SlideText({ y, time, h, title, onY }: { y: number; time?: string; h?: string; title?: string; onY?: (y: number) => void }) {
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onY || e.buttons === 0) return;
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    onY(Math.max(6, Math.min(94, ((e.clientY - r.top) / r.height) * 100)));
  };
  return (
    <div
      onPointerDown={onY ? (e) => e.currentTarget.setPointerCapture(e.pointerId) : undefined}
      onPointerMove={move}
      className="absolute inset-x-0 flex flex-col items-center"
      style={{ top: `${y}%`, transform: "translateY(-50%)", padding: "0 5.3cqw", touchAction: onY ? "none" : undefined, cursor: onY ? "grab" : undefined }}
    >
      {title ? <p style={ink()}>{title}</p> : <div style={ink()}>{time && <div>{time}</div>}{h && <div>{h}</div>}</div>}
    </div>
  );
}

/* ---------- photos ---------- */

const imgCache = new Map<string, string>();

function useImage(id: string, on: boolean) {
  const [src, setSrc] = useState<string | null>(imgCache.get(id) ?? null);
  useEffect(() => {
    if (!on || src) return;
    const db = getDb();
    if (!db) return;
    let live = true;
    get(ref(db, `${DATA_PATH}/feedimg/${id}`)).then((s) => {
      const v = s.val();
      if (typeof v === "string") {
        imgCache.set(id, v);
        if (live) setSrc(v);
      }
    }).catch(() => undefined);
    return () => { live = false; };
  }, [id, on, src]);
  return src;
}

/** Shrink to at most 1280px on the long side and re-encode as JPEG so a photo is about 150 KB. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.78));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

/* ---------- app ---------- */

type Tab = "fyp" | "me";

export default function Days() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [tab, setTab] = useState<Tab>("fyp");
  const [posting, setPosting] = useState<string | null>(null); // the date being posted to

  useEffect(() => {
    const db = getDb();
    if (!db) { setTimeout(() => setFeed({}), 0); return; }
    return onValue(ref(db, `${DATA_PATH}/feed`), (s) => setFeed((s.val() as Feed) ?? {}));
  }, []);

  const f = feed ?? {};
  const btn = (on: boolean) => `flex-1 pt-2 text-[12px] font-bold ${on ? "text-white" : "text-white/55"}`;
  return (
    <div className="fixed inset-0 z-50 bg-black text-white" style={{ fontFamily: FONT }}>
      <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ bottom: BAR }}>
        {tab === "fyp" ? <Fyp feed={f} ready={feed !== null} /> : <Me feed={f} onPost={setPosting} />}
      </div>
      <nav className="absolute inset-x-0 bottom-0 flex items-start bg-black px-2" style={{ height: BAR }}>
        <button type="button" onClick={() => setTab("fyp")} className={btn(tab === "fyp")}>FYP</button>
        <div className="flex flex-1 justify-center pt-1.5">
          <button type="button" onClick={() => setPosting(todayKey())} aria-label="Post new video" className="relative h-[32px] w-[48px] rounded-[9px] bg-[#25f4ee]">
            <span className="absolute inset-y-0 right-0 w-[44px] rounded-[9px] bg-[#fe2c55]" />
            <span className="absolute inset-y-0 left-[3px] right-[3px] flex items-center justify-center rounded-[8px] bg-white text-[24px] font-light leading-none text-black">+</span>
          </button>
        </div>
        <button type="button" onClick={() => setTab("me")} className={btn(tab === "me")}>Stats</button>
      </nav>
      {posting && <Post feed={f} initialDate={posting} onClose={() => setPosting(null)} />}
    </div>
  );
}

/* ---------- FYP ---------- */

function Fyp({ feed, ready }: { feed: Feed; ready: boolean }) {
  const [seed] = useState(() => Math.random());
  const hash = (d: string) => { let h = seed * 1e9; for (const c of d) h = (h * 31 + c.charCodeAt(0)) % 1000003; return h; };
  const dates = Object.keys(feed).sort((a, b) => hash(a) - hash(b)); // a fresh shuffle every time the app opens
  return (
    <div className="mx-auto h-full max-w-[480px] snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {ready && dates.length === 0 && <div className="flex h-full snap-start items-center justify-center px-10 text-center" style={{ ...ink(7), WebkitTextStroke: "0" }}>Day 1 is tomorrow. Tap + tonight.</div>}
      {dates.map((date) => <DaySection key={date} date={date} day={feed[date]} />)}
    </div>
  );
}

function DaySection({ date, day }: { date: string; day: DayData }) {
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [idx, setIdx] = useState(0);
  const slides = sortedSlides(day);
  const total = slides.length + 2;
  const coverSrc = useImage(day.cover ?? "", near && Boolean(day.cover));

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "100% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const onScroll = useCallback(() => {
    const r = row.current;
    if (r) setIdx(Math.round(r.scrollLeft / r.clientWidth));
  }, []);
  const go = (d: number) => {
    const r = row.current;
    if (r) r.scrollTo({ left: Math.max(0, Math.min(total - 1, Math.round(r.scrollLeft / r.clientWidth) + d)) * r.clientWidth, behavior: "smooth" });
  };
  const tap = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button,a")) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    go(x < e.currentTarget.clientWidth * 0.3 ? -1 : 1);
  };
  const pane = "relative h-full w-full shrink-0 snap-center overflow-hidden bg-[#111] [container-type:inline-size]";
  return (
    <section ref={box} className="relative h-full snap-start snap-always overflow-hidden" onClick={tap}>
      <div ref={row} onScroll={onScroll} className="flex h-full snap-x snap-mandatory overflow-x-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverSrc && <img src={coverSrc} alt="" className="h-full w-full object-cover" draggable={false} />}
          <SlideText y={day.ty ?? 40} title={day.title || defaultTitle(date)} />
        </div>
        <div className={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverSrc && <img src={coverSrc} alt="" className="h-full w-full object-cover brightness-[0.55]" draggable={false} />}
          <div className="absolute inset-x-6 top-[40%] flex -translate-y-1/2 flex-col items-center gap-3">
            <p style={ink()}>habits</p>
            {HABITS.map((h) => <p key={h.id} style={ink()}>{day.habits?.[h.id] ? "✅" : "⬜"} {h.label}</p>)}
          </div>
        </div>
        {slides.map((s, i) => <Photo key={s.id} id={s.id} slide={s} end={s.one ? undefined : s.e || slides[i + 1]?.t} on={near} pane={pane} />)}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
        <span className="flex gap-2 rounded-full bg-black/45 px-4 py-3 backdrop-blur">
          {Array.from({ length: total }, (_, i) => <span key={i} className={`h-[7px] w-[7px] rounded-full ${i === idx ? "bg-white" : "bg-white/40"}`} />)}
        </span>
      </div>
    </section>
  );
}

function Photo({ id, slide, end, on, pane }: { id: string; slide: Slide; end?: string; on: boolean; pane: string }) {
  const src = useImage(id, on);
  return (
    <div className={pane}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />}
      <SlideText y={slide.y ?? 15} time={range(slide.t, end)} h={slide.h} />
    </div>
  );
}

/* ---------- panels ---------- */

const field = "w-full rounded-xl bg-white/10 px-3 py-2.5 text-[16px] text-white outline-none placeholder:text-white/40";

function Panel({ children, onClose, title, bar = false }: { children: React.ReactNode; onClose: () => void; title: string; bar?: boolean }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-black" style={bar ? { bottom: BAR } : undefined}>
      <div className="mx-auto flex w-full max-w-[480px] items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top,0px)+14px)]">
        <p className="text-[20px] font-bold">{title}</p>
        <button type="button" onClick={onClose} className="rounded-full bg-white/10 px-4 py-1.5 text-[15px]">Close</button>
      </div>
      <div className="mx-auto w-full max-w-[480px] flex-1 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom,0px)+24px)]">{children}</div>
    </div>
  );
}

function Frame({ src, k, children }: { src: string; k: number; children: React.ReactNode }) {
  return (
    <div className="relative shrink-0 overflow-hidden rounded-lg bg-[#111]" style={{ width: 375 * k, height: 667 * k, containerType: "inline-size" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />
      {children}
    </div>
  );
}

/* ---------- post ---------- */

type Draft = { id: string; src: string; h: string; t: string; e: string; one: boolean; y: number; cover: boolean };
const K = 0.42;

function Post({ feed, initialDate, onClose }: { feed: Feed; initialDate: string; onClose: () => void }) {
  const [date, setDate] = useState(initialDate);
  const [title, setTitle] = useState("");
  const [ty, setTy] = useState(40);
  const [habits, setHabits] = useState<Record<string, boolean>>(feed[initialDate]?.habits ?? ALL_HABITS);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const hasCover = Boolean(feed[date]?.cover);
  const shownTitle = title.trim() || feed[date]?.title || defaultTitle(date);

  const pick = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    const out: Draft[] = [];
    for (const f of Array.from(files)) {
      try { out.push({ id: uid(), src: await shrink(f), h: "", t: hm(f.lastModified), e: "", one: false, y: 15, cover: false }); } catch { /* skip */ }
    }
    out.sort((a, b) => a.t.localeCompare(b.t));
    setDrafts((d) => {
      const all = [...d, ...out];
      if (!hasCover && !all.some((x) => x.cover) && all[0]) all[0] = { ...all[0], cover: true };
      return all;
    });
    setBusy(false);
  };
  const upd = (id: string, p: Partial<Draft>) => setDrafts((d) => d.map((x) => (x.id === id ? { ...x, ...p } : p.cover ? { ...x, cover: false } : x)));
  const sorted = drafts.filter((d) => !d.cover).sort((a, b) => a.t.localeCompare(b.t));

  const save = async () => {
    const db = getDb();
    if (!db) return setErr("No connection to the database.");
    setBusy(true);
    try {
      const base = `${DATA_PATH}/feed/${date}`;
      for (const d of drafts) {
        await set(ref(db, `${DATA_PATH}/feedimg/${d.id}`), d.src);
        if (d.cover) { await set(ref(db, `${base}/cover`), d.id); await set(ref(db, `${base}/ty`), ty); continue; }
        const s: Slide = { y: Math.round(d.y) };
        if (d.t) s.t = d.t;
        if (d.one) s.one = true;
        else if (d.e) s.e = d.e;
        if (d.h.trim()) s.h = d.h.trim();
        await set(ref(db, `${base}/slides/${d.id}`), s);
      }
      await set(ref(db, `${base}/title`), shownTitle);
      await set(ref(db, `${base}/habits`), habits);
      onClose();
    } catch { setErr("Upload failed. Try again."); setBusy(false); }
  };

  return (
    <Panel title="New post" onClose={onClose}>
      <div className="flex gap-2">
        <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setHabits(feed[e.target.value]?.habits ?? ALL_HABITS); }} className={field} />
      </div>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={shownTitle} className={`${field} mt-3`} />
      <label className="my-4 flex cursor-pointer items-center justify-center rounded-xl bg-white py-3 text-[16px] font-bold text-black">
        {busy ? "Working…" : "Choose photos"}
        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      </label>

      <ul className="flex flex-col gap-5">
        {drafts.map((d) => {
          const i = sorted.findIndex((x) => x.id === d.id);
          const end = d.one ? undefined : d.e || sorted[i + 1]?.t;
          return (
            <li key={d.id} className="flex gap-3">
              <Frame src={d.src} k={K}>
                {d.cover ? <SlideText y={ty} title={shownTitle} onY={setTy} /> : <SlideText y={d.y} time={range(d.t, end)} h={d.h} onY={(y) => upd(d.id, { y })} />}
              </Frame>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {d.cover ? (
                  <p className="text-[14px] text-[#4ade80]">Cover photo. Drag the title where you want it.</p>
                ) : (
                  <>
                    <TimeRow t={d.t} e={d.e} one={d.one} onT={(t) => upd(d.id, { t })} onE={(e) => upd(d.id, { e })} onOne={(one) => upd(d.id, { one })} />
                    <input value={d.h} onChange={(e) => upd(d.id, { h: e.target.value })} placeholder="Breakfast" className={field} />
                    <p className="text-[12px] text-white/40">Drag the text on the photo to move it. With two times, leave the second empty to end at the next photo.</p>
                  </>
                )}
                <div className="flex gap-4 text-[13px] text-white/50">
                  {!d.cover && <button type="button" onClick={() => upd(d.id, { cover: true })}>make cover</button>}
                  <button type="button" onClick={() => setDrafts((x) => x.filter((y) => y.id !== d.id))}>remove</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {drafts.length > 0 && (
        <>
          <ul className="mt-6 flex flex-col gap-2">
            {HABITS.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => setHabits((x) => ({ ...x, [h.id]: !x[h.id] }))} className="flex w-full items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5 text-left text-[16px] font-semibold">
                  {habits[h.id] ? "✅" : "⬜"} {h.label}
                </button>
              </li>
            ))}
          </ul>
          {err && <p className="mt-3 text-[14px] text-red-400">{err}</p>}
          <button type="button" disabled={busy} onClick={save} className="mt-5 w-full rounded-xl bg-[#fe2c55] py-3.5 text-[17px] font-bold disabled:opacity-50">
            {busy ? "Posting…" : "Post"}
          </button>
        </>
      )}
    </Panel>
  );
}

/* ---------- calendar (and where editing lives) ---------- */

function CalGrid({ feed, onPick }: { feed: Feed; onPick: (date: string) => void }) {
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const first = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => keyFromDate(new Date(month.getFullYear(), month.getMonth(), i + 1)))];
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  return (
    <div className="px-4 pt-4">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className="h-9 w-9 rounded-full bg-white/10 text-[20px]">‹</button>
        <p className="text-[16px] font-bold">{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
        <button type="button" onClick={() => shift(1)} className="h-9 w-9 rounded-full bg-white/10 text-[20px]">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <p key={i} className="pb-1 text-[12px] text-white/40">{d}</p>)}
        {cells.map((d, i) => d ? (
          <button key={d} type="button" onClick={() => onPick(d)} className={`flex aspect-square items-center justify-center rounded-lg text-[15px] ${feed[d] ? "bg-[#fe2c55] font-bold" : "bg-white/[0.06] text-white/70"} ${d === todayKey() ? "ring-2 ring-white" : ""}`}>
            {Number(d.slice(8))}
          </button>
        ) : <span key={i} />)}
      </div>
      <p className="mt-4 text-center text-[13px] text-white/40">Tap a posted day to edit it. Tap an empty day to post to it.</p>
    </div>
  );
}

function DayPanel({ date, day, onClose, onSlide, onAdd }: { date: string; day: DayData; onClose: () => void; onSlide: (id: string) => void; onAdd: () => void }) {
  const base = `${DATA_PATH}/feed/${date}`;
  const [title, setTitle] = useState(day.title || defaultTitle(date));
  const db = getDb();
  const del = async () => {
    if (!db || !window.confirm("Delete this whole day and its photos? This can't be undone.")) return;
    for (const id of [...Object.keys(day.slides ?? {}), ...(day.cover ? [day.cover] : [])]) await remove(ref(db, `${DATA_PATH}/feedimg/${id}`)).catch(() => undefined);
    await remove(ref(db, base)).catch(() => undefined);
    onClose();
  };
  return (
    <Panel title={parseKey(date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} onClose={onClose}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => db && set(ref(db, `${base}/title`), title.trim() || defaultTitle(date)).catch(() => undefined)} className={field} />
      <ul className="my-4 flex flex-col gap-2">
        {HABITS.map((h) => (
          <li key={h.id}>
            <button type="button" onClick={() => db && set(ref(db, `${base}/habits/${h.id}`), !day.habits?.[h.id]).catch(() => undefined)} className="flex w-full items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5 text-left text-[16px] font-semibold">
              {day.habits?.[h.id] ? "✅" : "⬜"} {h.label}
            </button>
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-2">
        {sortedSlides(day).map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onSlide(s.id)} className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left text-[15px]">
              <span className="font-bold tabular-nums">{s.t ? clock(s.t) : "–"}</span> {s.h || "photo"}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onAdd} className="mt-4 w-full rounded-xl bg-white py-3 text-[16px] font-bold text-black">Add photos to this day</button>
      <button type="button" onClick={del} className="mt-3 w-full py-2 text-[14px] text-red-400">Delete this day</button>
    </Panel>
  );
}

/** One time or two on a slide: the second time is the end of the activity. */
function TimeRow({ t, e, one, onT, onE, onOne }: { t: string; e: string; one: boolean; onT: (v: string) => void; onE: (v: string) => void; onOne: (v: boolean) => void }) {
  const chip = (on: boolean) => `flex-1 rounded-full py-1 text-[12px] font-bold ${on ? "bg-white text-black" : "bg-white/10 text-white/60"}`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5">
        <button type="button" onClick={() => onOne(true)} className={chip(one)}>1 time</button>
        <button type="button" onClick={() => onOne(false)} className={chip(!one)}>2 times</button>
      </div>
      <div className="flex items-center gap-1.5">
        <input type="time" value={t} onChange={(x) => onT(x.target.value)} className={`${field} px-2`} />
        {!one && <><span className="text-white/50">–</span><input type="time" value={e} onChange={(x) => onE(x.target.value)} className={`${field} px-2`} /></>}
      </div>
    </div>
  );
}

function SlideEdit({ date, id, slide, onClose }: { date: string; id: string; slide: Slide; onClose: () => void }) {
  const [h, setH] = useState(slide.h ?? "");
  const [t, setT] = useState(slide.t ?? "");
  const [e, setE] = useState(slide.e ?? "");
  const [one, setOne] = useState(Boolean(slide.one));
  const [y, setY] = useState(slide.y ?? 15);
  const src = useImage(id, true);
  const db = getDb();
  const save = async () => {
    if (db) await set(ref(db, `${DATA_PATH}/feed/${date}/slides/${id}`), { y: Math.round(y), ...(t ? { t } : {}), ...(one ? { one: true } : e ? { e } : {}), ...(h.trim() ? { h: h.trim() } : {}), }).catch(() => undefined);
    onClose();
  };
  const del = async () => {
    if (db) { await remove(ref(db, `${DATA_PATH}/feed/${date}/slides/${id}`)).catch(() => undefined); await remove(ref(db, `${DATA_PATH}/feedimg/${id}`)).catch(() => undefined); }
    onClose();
  };
  return (
    <Panel title="Edit photo" onClose={onClose}>
      <div className="flex gap-3">
        {src && <Frame src={src} k={K}><SlideText y={y} time={range(t, one ? undefined : e)} h={h} onY={setY} /></Frame>}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <TimeRow t={t} e={e} one={one} onT={setT} onE={setE} onOne={setOne} />
          <input value={h} onChange={(x) => setH(x.target.value)} placeholder="Breakfast" className={field} />
          <p className="text-[12px] text-white/40">Drag the text to move it.</p>
        </div>
      </div>
      <button type="button" onClick={save} className="mt-5 w-full rounded-xl bg-[#fe2c55] py-3 text-[16px] font-bold">Save</button>
      <button type="button" onClick={del} className="mt-2 w-full py-2 text-[14px] text-red-400">Delete this photo</button>
    </Panel>
  );
}

/* ---------- profile: stats, posts, calendar ---------- */

function Tile({ date, day, onClick }: { date: string; day: DayData; onClick: () => void }) {
  const src = useImage(day.cover ?? "", Boolean(day.cover));
  const n = daysBetween(START, date) + 1;
  return (
    <button type="button" onClick={onClick} className="relative aspect-[3/4] bg-[#161616]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />}
      <span className="absolute bottom-1.5 left-2 text-[13px] font-bold [text-shadow:0_1px_4px_rgba(0,0,0,0.7)]">▷ {n >= 1 ? `Day ${n}` : date.slice(5)}</span>
    </button>
  );
}

function Me({ feed, onPost }: { feed: Feed; onPost: (date: string) => void }) {
  const [view, setView] = useState<"grid" | "cal">("grid");
  const [open, setOpen] = useState<string | null>(null);
  const [slideId, setSlideId] = useState<string | null>(null);
  const dates = Object.keys(feed).sort().reverse();
  const perfect = dates.filter((d) => HABITS.every((h) => feed[d].habits?.[h.id])).length;
  let streak = 0;
  for (let d = feed[todayKey()] ? todayKey() : addDays(todayKey(), -1); feed[d]; d = addDays(d, -1)) streak++;
  const pick = (d: string) => (feed[d] ? setOpen(d) : onPost(d));
  const stat = (n: number, l: string) => <div className="flex-1"><p className="text-[18px] font-bold">{n}</p><p className="text-[13px] text-white/55">{l}</p></div>;
  const icon = (on: boolean) => `flex flex-1 justify-center border-b-2 py-3 ${on ? "border-white text-white" : "border-transparent text-white/40"}`;

  return (
    <div className="mx-auto h-full max-w-[480px] overflow-y-auto">
      <div className="flex flex-col items-center px-4 pt-[calc(env(safe-area-inset-top,0px)+22px)] text-center">
        <p className="mb-5 text-[17px] font-bold">Hugo</p>
        <div className="h-[96px] w-[96px] overflow-hidden rounded-full bg-[#222]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/profile.jpg" alt="" className="h-full w-full object-cover" />
        </div>
        <p className="mt-3 text-[17px] font-bold">@hugo</p>
        <div className="mt-4 flex w-full max-w-[300px]">{stat(streak, "Streak")}{stat(dates.length, "Days")}{stat(perfect, "Perfect")}</div>
      </div>
      <div className="mt-5 flex border-b border-white/10">
        <button type="button" onClick={() => setView("grid")} className={icon(view === "grid")} aria-label="Posts">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M3 4h5v16H3zM10 4h4v16h-4zM16 4h5v16h-5z" /></svg>
        </button>
        <button type="button" onClick={() => setView("cal")} className={icon(view === "cal")} aria-label="Calendar">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
        </button>
      </div>
      {view === "grid" ? (
        dates.length ? <div className="grid grid-cols-3 gap-px">{dates.map((d) => <Tile key={d} date={d} day={feed[d]} onClick={() => setOpen(d)} />)}</div>
          : <p className="px-8 pt-16 text-center text-[15px] text-white/50">Nothing posted yet.</p>
      ) : <CalGrid feed={feed} onPick={pick} />}

      {open && feed[open] && !slideId && <DayPanel date={open} day={feed[open]} onClose={() => setOpen(null)} onSlide={setSlideId} onAdd={() => { const d = open; setOpen(null); onPost(d); }} />}
      {open && feed[open] && slideId && feed[open].slides?.[slideId] && <SlideEdit date={open} id={slideId} slide={feed[open].slides![slideId]} onClose={() => setSlideId(null)} />}
    </div>
  );
}
