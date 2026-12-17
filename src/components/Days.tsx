"use client";

/**
 * Days: my own private TikTok. One vertical swipe per day (newest first), each day a photo-mode slideshow you tap or
 * swipe through: a title slide with the day number and the three habits, then the photos with a time range and a caption.
 * Slide details live at feed/<date>; the (resized) photos live apart at feedimg/<id> so the feed itself stays tiny.
 */
import { get, onValue, ref, remove, set } from "firebase/database";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DATA_PATH, getDb } from "@/lib/firebase";
import { addDays, daysBetween, keyFromDate, parseKey, todayKey } from "@/lib/dates";

let START = "2026-12-18"; // Day 1 (changeable in Settings)
const HABITS = [
  { id: "gooning", label: "No Gooning" },
  { id: "goon", label: "1 Goon Max" },
  { id: "exercise", label: "30 Minutes Exercise" },
] as const;
const ALL_HABITS = { gooning: true, goon: true, exercise: true };
const BAR = "calc(54px + env(safe-area-inset-bottom,0px))";

type Slide = { t?: string; e?: string; h?: string; cap?: string; y?: number };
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

/** The CapCut / TikTok look: white, semi-bold, thin black outline, centred. k scales it for small previews. */
const ink = (size: number, k = 1): React.CSSProperties => ({
  color: "#fff", fontSize: size * k, fontWeight: 600, lineHeight: 1.14, textAlign: "center",
  fontFamily: '"Proxima Nova","SF Pro Display",-apple-system,system-ui,sans-serif',
  WebkitTextStroke: `${5 * k}px #000`, paintOrder: "stroke fill", strokeLinejoin: "round", letterSpacing: "-0.01em",
});

/** The text on a photo, centred at y% of the height. With onY it can be dragged up and down. */
function SlideText({ y, k = 1, time, h, cap, title, onY }: { y: number; k?: number; time?: string; h?: string; cap?: string; title?: string; onY?: (y: number) => void }) {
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
      style={{ top: `${y}%`, transform: "translateY(-50%)", padding: `0 ${20 * k}px`, gap: 18 * k, touchAction: onY ? "none" : undefined, cursor: onY ? "grab" : undefined }}
    >
      {title ? <p style={ink(34, k)}>{title}</p> : (time || h) ? <div style={ink(34, k)}>{time && <div>{time}</div>}{h && <div>{h}</div>}</div> : null}
      {cap && <p style={ink(27, k)}>{cap}</p>}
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

type Tab = "fyp" | "cal" | "stats" | "set";

const TABS: { id: Tab; label: string }[] = [
  { id: "fyp", label: "FYP" },
  { id: "cal", label: "Calendar" },
  { id: "stats", label: "Stats" },
  { id: "set", label: "Settings" },
];

export default function Days() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [tab, setTab] = useState<Tab>("fyp");
  const [posting, setPosting] = useState<string | null>(null); // the date being posted to
  const [, bump] = useState(0);

  useEffect(() => {
    const db = getDb();
    if (!db) { setTimeout(() => setFeed({}), 0); return; }
    const offs = [
      onValue(ref(db, `${DATA_PATH}/feed`), (s) => setFeed((s.val() as Feed) ?? {})),
      onValue(ref(db, `${DATA_PATH}/feedcfg/start`), (s) => { if (typeof s.val() === "string") { START = s.val(); bump((n) => n + 1); } }),
    ];
    return () => offs.forEach((o) => o());
  }, []);

  const f = feed ?? {};
  return (
    <div className="fixed inset-0 z-50 bg-black text-white">
      <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ bottom: BAR }}>
        {tab === "fyp" && <Fyp feed={f} ready={feed !== null} />}
        {tab === "cal" && <Calendar feed={f} onPost={setPosting} />}
        {tab === "stats" && <Stats feed={f} />}
        {tab === "set" && <Settings feed={f} />}
      </div>

      <nav className="absolute inset-x-0 bottom-0 flex items-start justify-around bg-black px-2 pt-1.5" style={{ height: BAR }}>
        {TABS.slice(0, 2).map((t) => <TabBtn key={t.id} on={tab === t.id} label={t.label} onClick={() => setTab(t.id)} />)}
        <button type="button" onClick={() => setPosting(todayKey())} aria-label="Post new video" className="relative mt-0.5 h-8 w-[50px] rounded-[10px] bg-[#25f4ee]">
          <span className="absolute inset-y-0 right-0 w-[46px] rounded-[10px] bg-[#fe2c55]" />
          <span className="absolute inset-y-0 left-[3px] right-[3px] flex items-center justify-center rounded-[9px] bg-white text-[24px] leading-none text-black">+</span>
        </button>
        {TABS.slice(2).map((t) => <TabBtn key={t.id} on={tab === t.id} label={t.label} onClick={() => setTab(t.id)} />)}
      </nav>

      {posting && <Post feed={f} initialDate={posting} onClose={() => setPosting(null)} />}
    </div>
  );
}

function TabBtn({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={`w-16 pt-1.5 text-[11px] font-semibold ${on ? "text-white" : "text-white/50"}`}>{label}</button>;
}

/* ---------- FYP ---------- */

function Fyp({ feed, ready }: { feed: Feed; ready: boolean }) {
  const dates = Object.keys(feed).sort().reverse();
  return (
    <div className="mx-auto h-full max-w-[480px] snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {ready && dates.length === 0 && <div className="flex h-full snap-start items-center justify-center px-10 text-center" style={ink(30)}>Day 1 is tomorrow. Tap + tonight.</div>}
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
  const pane = "relative h-full w-full shrink-0 snap-center overflow-hidden bg-[#111]";
  const circle = "pointer-events-auto flex h-10 w-[54px] items-center justify-center rounded-full bg-black/45 text-[22px] backdrop-blur";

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
          <div className="absolute inset-x-6 top-[40%] flex -translate-y-1/2 flex-col items-center gap-4">
            <p style={ink(34)}>habits</p>
            {HABITS.map((h) => <p key={h.id} style={ink(28)}>{day.habits?.[h.id] ? "✅" : "⬜"} {h.label}</p>)}
          </div>
        </div>
        {slides.map((s, i) => <Photo key={s.id} id={s.id} slide={s} end={s.e || slides[i + 1]?.t} on={near} pane={pane} />)}
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between">
        <span className={`${circle} ${idx === 0 ? "invisible" : ""}`}><button type="button" onClick={() => go(-1)} aria-label="Previous">‹</button></span>
        <span className="flex gap-2 rounded-full bg-black/45 px-4 py-3 backdrop-blur">
          {Array.from({ length: total }, (_, i) => <span key={i} className={`h-[7px] w-[7px] rounded-full ${i === idx ? "bg-white" : "bg-white/40"}`} />)}
        </span>
        <span className={`${circle} ${idx === total - 1 ? "invisible" : ""}`}><button type="button" onClick={() => go(1)} aria-label="Next">›</button></span>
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
      <SlideText y={slide.y ?? 15} time={range(slide.t, end)} h={slide.h} cap={slide.cap} />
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
    <div className="relative shrink-0 overflow-hidden rounded-lg bg-[#111]" style={{ width: 375 * k, height: 667 * k }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />
      {children}
    </div>
  );
}

/* ---------- post ---------- */

type Draft = { id: string; src: string; h: string; cap: string; t: string; e: string; y: number; cover: boolean };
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
      try { out.push({ id: uid(), src: await shrink(f), h: "", cap: "", t: hm(f.lastModified), e: "", y: 15, cover: false }); } catch { /* skip */ }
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
        if (d.e) s.e = d.e;
        if (d.h.trim()) s.h = d.h.trim();
        if (d.cap.trim()) s.cap = d.cap.trim();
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
          const end = d.e || sorted[i + 1]?.t;
          return (
            <li key={d.id} className="flex gap-3">
              <Frame src={d.src} k={K}>
                {d.cover ? <SlideText y={ty} k={K} title={shownTitle} onY={setTy} /> : <SlideText y={d.y} k={K} time={range(d.t, end)} h={d.h} cap={d.cap} onY={(y) => upd(d.id, { y })} />}
              </Frame>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {d.cover ? (
                  <p className="text-[14px] text-[#4ade80]">Cover photo. Drag the title where you want it.</p>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5">
                      <input type="time" value={d.t} onChange={(e) => upd(d.id, { t: e.target.value })} className={`${field} px-2`} />
                      <span className="text-white/50">–</span>
                      <input type="time" value={d.e} onChange={(e) => upd(d.id, { e: e.target.value })} className={`${field} px-2`} />
                    </div>
                    <input value={d.h} onChange={(e) => upd(d.id, { h: e.target.value })} placeholder="Breakfast" className={field} />
                    <input value={d.cap} onChange={(e) => upd(d.id, { cap: e.target.value })} placeholder="Smaller line under it" className={field} />
                    <p className="text-[12px] text-white/40">Drag the text on the photo to move it. Leave the second time empty to end at the next photo.</p>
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

function Calendar({ feed, onPost }: { feed: Feed; onPost: (date: string) => void }) {
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [open, setOpen] = useState<string | null>(null);
  const [slideId, setSlideId] = useState<string | null>(null);
  const first = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => keyFromDate(new Date(month.getFullYear(), month.getMonth(), i + 1)))];
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="mx-auto h-full max-w-[480px] overflow-y-auto px-4 pt-[calc(env(safe-area-inset-top,0px)+16px)]">
      <div className="mb-4 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className="h-9 w-9 rounded-full bg-white/10 text-[20px]">‹</button>
        <p className="text-[18px] font-bold">{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
        <button type="button" onClick={() => shift(1)} className="h-9 w-9 rounded-full bg-white/10 text-[20px]">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <p key={i} className="pb-1 text-[12px] text-white/40">{d}</p>)}
        {cells.map((d, i) => d ? (
          <button key={d} type="button" onClick={() => feed[d] ? setOpen(d) : onPost(d)} className={`flex aspect-square flex-col items-center justify-center rounded-xl text-[15px] ${feed[d] ? "bg-[#fe2c55] font-bold" : "bg-white/[0.06] text-white/70"} ${d === todayKey() ? "ring-2 ring-white" : ""}`}>
            {Number(d.slice(8))}
            {feed[d] && <span className="text-[9px] font-semibold opacity-80">day {Math.max(0, daysBetween(START, d) + 1) || ""}</span>}
          </button>
        ) : <span key={i} />)}
      </div>
      <p className="mt-4 text-center text-[13px] text-white/40">Tap a posted day to edit it. Tap an empty day to post to it.</p>

      {open && feed[open] && !slideId && <DayPanel date={open} day={feed[open]} onClose={() => setOpen(null)} onSlide={setSlideId} onAdd={() => { const d = open; setOpen(null); onPost(d); }} />}
      {open && feed[open] && slideId && feed[open].slides?.[slideId] && <SlideEdit date={open} id={slideId} slide={feed[open].slides![slideId]} onClose={() => setSlideId(null)} />}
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
              <span className="font-bold tabular-nums">{s.t ? clock(s.t) : "–"}</span> {s.h || s.cap || "photo"}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onAdd} className="mt-4 w-full rounded-xl bg-white py-3 text-[16px] font-bold text-black">Add photos to this day</button>
      <button type="button" onClick={del} className="mt-3 w-full py-2 text-[14px] text-red-400">Delete this day</button>
    </Panel>
  );
}

function SlideEdit({ date, id, slide, onClose }: { date: string; id: string; slide: Slide; onClose: () => void }) {
  const [h, setH] = useState(slide.h ?? "");
  const [cap, setCap] = useState(slide.cap ?? "");
  const [t, setT] = useState(slide.t ?? "");
  const [e, setE] = useState(slide.e ?? "");
  const [y, setY] = useState(slide.y ?? 15);
  const src = useImage(id, true);
  const db = getDb();
  const save = async () => {
    if (db) await set(ref(db, `${DATA_PATH}/feed/${date}/slides/${id}`), { y: Math.round(y), ...(t ? { t } : {}), ...(e ? { e } : {}), ...(h.trim() ? { h: h.trim() } : {}), ...(cap.trim() ? { cap: cap.trim() } : {}) }).catch(() => undefined);
    onClose();
  };
  const del = async () => {
    if (db) { await remove(ref(db, `${DATA_PATH}/feed/${date}/slides/${id}`)).catch(() => undefined); await remove(ref(db, `${DATA_PATH}/feedimg/${id}`)).catch(() => undefined); }
    onClose();
  };
  return (
    <Panel title="Edit photo" onClose={onClose}>
      <div className="flex gap-3">
        {src && <Frame src={src} k={K}><SlideText y={y} k={K} time={range(t, e)} h={h} cap={cap} onY={setY} /></Frame>}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <input type="time" value={t} onChange={(x) => setT(x.target.value)} className={`${field} px-2`} />
            <span className="text-white/50">–</span>
            <input type="time" value={e} onChange={(x) => setE(x.target.value)} className={`${field} px-2`} />
          </div>
          <input value={h} onChange={(x) => setH(x.target.value)} placeholder="Breakfast" className={field} />
          <input value={cap} onChange={(x) => setCap(x.target.value)} placeholder="Smaller line under it" className={field} />
          <p className="text-[12px] text-white/40">Drag the text to move it.</p>
        </div>
      </div>
      <button type="button" onClick={save} className="mt-5 w-full rounded-xl bg-[#fe2c55] py-3 text-[16px] font-bold">Save</button>
      <button type="button" onClick={del} className="mt-2 w-full py-2 text-[14px] text-red-400">Delete this photo</button>
    </Panel>
  );
}

/* ---------- stats + settings ---------- */

function Stats({ feed }: { feed: Feed }) {
  const dates = Object.keys(feed);
  const perfect = dates.filter((d) => HABITS.every((h) => feed[d].habits?.[h.id])).length;
  let streak = 0;
  for (let d = feed[todayKey()] ? todayKey() : addDays(todayKey(), -1); feed[d]; d = addDays(d, -1)) streak++;
  const row = (n: number | string, l: string) => (
    <div className="rounded-2xl bg-white/10 px-5 py-4"><p className="text-[34px] font-bold leading-none">{n}</p><p className="mt-1 text-[14px] text-white/60">{l}</p></div>
  );
  return (
    <div className="mx-auto flex h-full max-w-[480px] flex-col gap-3 px-4 pt-[calc(env(safe-area-inset-top,0px)+24px)]">
      {row(streak, "day streak")}
      {row(dates.length, "days posted")}
      {row(perfect, "days with all three habits")}
    </div>
  );
}

function Settings({ feed }: { feed: Feed }) {
  const [start, setStart] = useState(START);
  const photos = Object.values(feed).reduce((n, d) => n + Object.keys(d.slides ?? {}).length + (d.cover ? 1 : 0), 0);
  const save = (v: string) => {
    setStart(v);
    const db = getDb();
    if (db && /^\d{4}-\d{2}-\d{2}$/.test(v)) set(ref(db, `${DATA_PATH}/feedcfg/start`), v).catch(() => undefined);
  };
  return (
    <div className="mx-auto h-full max-w-[480px] px-4 pt-[calc(env(safe-area-inset-top,0px)+24px)]">
      <p className="text-[22px] font-bold">Settings</p>
      <p className="mb-1 mt-6 text-[13px] text-white/50">Day 1 is</p>
      <input type="date" value={start} onChange={(e) => save(e.target.value)} className={field} />
      <p className="mt-6 text-[14px] text-white/50">{Object.keys(feed).length} days · {photos} photos. To edit a day, open it from the Calendar.</p>
      <Link href="/journal" className="mt-8 block text-[13px] text-white/30">Old journal</Link>
    </div>
  );
}
