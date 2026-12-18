"use client";

/**
 * Days: my own private TikTok. A day is a swipe-through photo slideshow: title, the fifteen habits, the photos (time,
 * activity, optional bullet points) and a recap with the nightly rating. Slides live at feed/<date>; the (resized)
 * photos live apart at feedimg/<id>. Habit ticks are also written to days/<date>/habits, where the nightly rating
 * routine already looks, and the rating comes back from hub/ratings/<date>.
 */
import { get, onValue, ref, remove, set } from "firebase/database";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { DEFAULT_HABITS, EXTRA_HABITS, FIFTEENTH_HABIT } from "@/lib/defaults";
import { DATA_PATH, getDb } from "@/lib/firebase";
import { addDays, daysBetween, keyFromDate, parseKey, todayKey } from "@/lib/dates";

const START = "2026-12-18"; // Day 1
const BAR = "calc(54px + env(safe-area-inset-bottom,0px))";
const PIN = "55";

type Habit = { id: string; name: string };
const FALLBACK_HABITS: Habit[] = [...DEFAULT_HABITS, ...EXTRA_HABITS, FIFTEENTH_HABIT].map((h) => ({ id: h.id, name: h.name }));
const NO_GOON = "sc-nogoon";

type Slide = { t?: string; e?: string; one?: boolean; h?: string; d?: string[]; y?: number };
type Sound = { title: string; artist: string; url: string; art?: string };
type DayData = { title?: string; ty?: number; cover?: string; hd?: string[]; sound?: Sound; slides?: Record<string, Slide> };
type Feed = Record<string, DayData>;

const Ctx = createContext<{ habits: Habit[]; ratings: Record<string, number> }>({ habits: FALLBACK_HABITS, ratings: {} });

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
/** Red at 0 to green at 12. */
const rateColor = (score: number) => `hsl(${Math.round(Math.max(0, Math.min(12, score)) * 10)} 85% 52%)`;
const streakAt = (date: string, feed: Feed) => { let n = 0; for (let d = date; feed[d]; d = addDays(d, -1)) n++; return n; };

/** Writes a day's habit ticks where the nightly rating routine reads them (days/<date>/habits) and where the feed does. */
async function saveHabits(date: string, habits: Habit[], done: Set<string>) {
  const db = getDb();
  if (!db) return;
  await set(ref(db, `${DATA_PATH}/feed/${date}/hd`), habits.filter((h) => done.has(h.id)).map((h) => h.id)).catch(() => undefined);
  await set(ref(db, `${DATA_PATH}/days/${date}/habits`), habits.map((h) => ({ id: h.id, name: h.name, done: done.has(h.id) }))).catch(() => undefined);
}

/** The TikTok caption look: white, semi-bold, thin black outline, centred. Sizes are cqw, so a small preview matches the feed. */
const FONT = 'var(--font-tiktok), "TikTok Sans", "Proxima Nova", -apple-system, system-ui, sans-serif';
const ink = (size = 6.1): React.CSSProperties => ({
  color: "#fff", fontSize: `${size}cqw`, fontWeight: 600, lineHeight: 1.14, textAlign: "center", fontFamily: FONT,
  WebkitTextStroke: `${(size * 0.18).toFixed(2)}cqw #000`, paintOrder: "stroke fill", strokeLinejoin: "round",
});

/** The text on a photo, centred at y% of the height. With onY it can be dragged up and down. */
function SlideText({ y, time, h, d, title, onY }: { y: number; time?: string; h?: string; d?: string[]; title?: string; onY?: (y: number) => void }) {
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
      {d && d.length > 0 && <div style={ink(4.7)}>{d.map((x, i) => <div key={i}>• {x}</div>)}</div>}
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

/* ---------- the lock ---------- */

let player: HTMLAudioElement | null = null;
const getPlayer = () => (player ??= new Audio());
/** Called from a tap, so the browser lets the feed play sound afterwards. */
function unlockAudio() {
  try {
    const a = getPlayer();
    a.muted = true;
    a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
    a.play().then(() => a.pause()).catch(() => undefined);
    a.muted = false;
  } catch { /* no sound is fine */ }
}

function Lock({ onOpen }: { onOpen: () => void }) {
  const [code, setCode] = useState("");
  const [shake, setShake] = useState(false);
  const press = (n: string) => {
    unlockAudio();
    const next = code + n;
    if (next.length < PIN.length) return setCode(next);
    if (next === PIN) return onOpen();
    setCode("");
    setShake(true);
    setTimeout(() => setShake(false), 400);
  };
  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-black text-white" style={{ fontFamily: FONT }}>
      <p className="mb-6 text-[18px] font-bold">Enter passcode</p>
      <div className={`mb-10 flex gap-4 ${shake ? "animate-pulse" : ""}`}>
        {Array.from({ length: PIN.length }, (_, i) => <span key={i} className={`h-4 w-4 rounded-full border-2 border-white ${i < code.length ? "bg-white" : ""}`} />)}
      </div>
      <div className="grid grid-cols-3 gap-5">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((k, i) => k === "" ? <span key={i} /> : (
          <button key={i} type="button" onClick={() => (k === "⌫" ? setCode(code.slice(0, -1)) : press(k))} className="flex h-[74px] w-[74px] items-center justify-center rounded-full bg-white/10 text-[30px] font-semibold active:bg-white/25">{k}</button>
        ))}
      </div>
    </div>
  );
}

/* ---------- app ---------- */

type Tab = "fyp" | "me";

export default function Days() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // Lock again after he has been away for a while.
    let away = 0;
    const onVis = () => {
      if (document.hidden) away = Date.now();
      else if (away && Date.now() - away > 30_000) setOpen(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  return open ? <App /> : <Lock onOpen={() => setOpen(true)} />;
}

function App() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [habits, setHabits] = useState<Habit[]>(FALLBACK_HABITS);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [tab, setTab] = useState<Tab>("fyp");
  const [posting, setPosting] = useState<string | null>(null); // the date being posted to

  useEffect(() => {
    const db = getDb();
    if (!db) { setTimeout(() => setFeed({}), 0); return; }
    const offs = [
      onValue(ref(db, `${DATA_PATH}/feed`), (s) => setFeed((s.val() as Feed) ?? {})),
      onValue(ref(db, `${DATA_PATH}/settings/habits`), (s) => {
        const list = Object.values((s.val() ?? {}) as Record<string, { id?: string; name?: string }>)
          .filter((h) => h && typeof h.id === "string" && h.id)
          .map((h) => ({ id: h.id as string, name: String(h.name ?? "").trim() || "(unnamed)" }));
        if (list.length) setHabits(list);
      }),
      onValue(ref(db, `${DATA_PATH}/hub/ratings`), (s) => {
        const out: Record<string, number> = {};
        for (const [d, v] of Object.entries((s.val() ?? {}) as Record<string, { score?: number }>)) if (typeof v?.score === "number") out[d] = v.score;
        setRatings(out);
      }),
    ];
    return () => offs.forEach((o) => o());
  }, []);

  const f = feed ?? {};
  const btn = (on: boolean) => `flex-1 pt-2 text-[12px] font-bold ${on ? "text-white" : "text-white/55"}`;
  return (
    <Ctx.Provider value={{ habits, ratings }}>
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
    </Ctx.Provider>
  );
}

/* ---------- FYP ---------- */

function Fyp({ feed, ready }: { feed: Feed; ready: boolean }) {
  const [seed] = useState(() => Math.random());
  const [active, setActive] = useState<string | null>(null);
  const hash = (d: string) => { let h = seed * 1e9; for (const c of d) h = (h * 31 + c.charCodeAt(0)) % 1000003; return h; };
  const dates = Object.keys(feed).sort((a, b) => hash(a) - hash(b)); // a fresh shuffle every time the app opens
  const url = active ? feed[active]?.sound?.url : undefined;

  useEffect(() => {
    const a = getPlayer();
    if (!url) { a.pause(); return; }
    let live = true;
    soundSrc(url).then((src) => {
      if (!live) return;
      if (a.src !== src) a.src = src;
      a.loop = true;
      a.muted = false;
      a.play().catch(() => undefined);
    }).catch(() => undefined);
    return () => { live = false; a.pause(); };
  }, [url]);

  return (
    <div className="mx-auto h-full max-w-[480px] snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {ready && dates.length === 0 && <div className="flex h-full snap-start items-center justify-center px-10 text-center" style={{ ...ink(7), WebkitTextStroke: "0" }}>Day 1 is tomorrow. Tap + tonight.</div>}
      {dates.map((date) => <DaySection key={date} date={date} day={feed[date]} feed={feed} onActive={setActive} />)}
    </div>
  );
}

function DaySection({ date, day, feed, onActive }: { date: string; day: DayData; feed: Feed; onActive: (d: string) => void }) {
  const { habits, ratings } = useContext(Ctx);
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [idx, setIdx] = useState(0);
  const slides = sortedSlides(day);
  const total = slides.length + 3;
  const coverSrc = useImage(day.cover ?? "", near && Boolean(day.cover));
  const done = new Set(day.hd ?? []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const near = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "100% 0px" });
    const on = new IntersectionObserver(([e]) => e.isIntersecting && onActive(date), { threshold: 0.6 });
    near.observe(el);
    on.observe(el);
    return () => { near.disconnect(); on.disconnect(); };
  }, [date, onActive]);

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
  const dim = (on: boolean) => `h-full w-full object-cover ${on ? "brightness-[0.5]" : ""}`;
  const rating = ratings[date];
  const goon = done.has(NO_GOON);
  const line = (ok: boolean, text: string) => <p style={ink(5.4)}>{ok ? "✅" : "❌"} {text}</p>;

  return (
    <section ref={box} className="relative h-full snap-start snap-always overflow-hidden" onClick={tap}>
      <div ref={row} onScroll={onScroll} className="flex h-full snap-x snap-mandatory overflow-x-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverSrc && <img src={coverSrc} alt="" className={dim(false)} draggable={false} />}
          <SlideText y={day.ty ?? 40} title={day.title || defaultTitle(date)} />
        </div>
        <div className={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverSrc && <img src={coverSrc} alt="" className={dim(true)} draggable={false} />}
          <div className="absolute inset-x-5 top-1/2 flex -translate-y-1/2 flex-col items-center gap-[1.4cqw]">
            <p style={{ ...ink(6.1), marginBottom: "1.5cqw" }}>habits · {habits.filter((h) => done.has(h.id)).length}/{habits.length}</p>
            {habits.map((h) => <p key={h.id} style={ink(4.3)}>{done.has(h.id) ? "✅" : "⬜"} {h.name}</p>)}
          </div>
        </div>
        {slides.map((s, i) => <Photo key={s.id} id={s.id} slide={s} end={s.one ? undefined : s.e || slides[i + 1]?.t} on={near} pane={pane} />)}
        <div className={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverSrc && <img src={coverSrc} alt="" className={dim(true)} draggable={false} />}
          <div className="absolute inset-x-5 top-1/2 flex -translate-y-1/2 flex-col items-center gap-[3cqw]">
            <div className="text-center">
              <p style={{ ...ink(18), color: rating === undefined ? "#fff" : rateColor(rating) }}>{rating === undefined ? "—" : rating.toFixed(2)}</p>
              <p style={ink(5.4)}>{rating === undefined ? "rated tonight at 1am" : "day rating out of 12"}</p>
            </div>
            {line(goon, goon ? "no gooning" : "gooned")}
            {line(done.size >= habits.length && habits.length > 0, `${habits.filter((h) => done.has(h.id)).length}/${habits.length} habits`)}
            <p style={ink(5.4)}>📸 {slides.length} moment{slides.length === 1 ? "" : "s"}</p>
            <p style={ink(5.4)}>🔥 {streakAt(date, feed)} day streak</p>
          </div>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center gap-2">
        {day.sound && <span className="max-w-[80%] truncate rounded-full bg-black/45 px-3 py-1 text-[12px] font-semibold backdrop-blur">♫ {day.sound.title} · {day.sound.artist}</span>}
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
      <SlideText y={slide.y ?? 15} time={range(slide.t, end)} h={slide.h} d={slide.d} />
    </div>
  );
}

/* ---------- panels ---------- */

const field = "w-full rounded-xl bg-white/10 px-3 py-2.5 text-[16px] text-white outline-none placeholder:text-white/40";

function Panel({ children, onClose, title, z = 30 }: { children: React.ReactNode; onClose: () => void; title: string; z?: number }) {
  return (
    <div className="absolute inset-0 flex flex-col bg-black" style={{ zIndex: z }}>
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

function HabitPick({ habits, done, onToggle }: { habits: Habit[]; done: Set<string>; onToggle: (id: string) => void }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {habits.map((h) => (
        <li key={h.id}>
          <button type="button" onClick={() => onToggle(h.id)} className="flex w-full items-center gap-3 rounded-xl bg-white/10 px-3 py-2 text-left text-[15px] font-semibold">
            {done.has(h.id) ? "✅" : "⬜"} {h.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
const flip = (s: Set<string>, id: string) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; };
const lines = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);

/** Pulls the sound out of a video or audio file the browser can decode and shrinks it to a small mono WAV (max 60s). */
async function extractAudio(file: File): Promise<string> {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  try {
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    const rate = 22050;
    const secs = Math.min(60, buf.duration);
    const off = new OfflineAudioContext(1, Math.max(1, Math.floor(secs * rate)), rate);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start(0);
    const pcm = (await off.startRendering()).getChannelData(0);
    const wav = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const w = (o: number, t: string) => [...t].forEach((c, i) => wav.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); wav.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt "); wav.setUint32(16, 16, true);
    wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, rate, true); wav.setUint32(28, rate * 2, true);
    wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); w(36, "data"); wav.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
    const bytes = new Uint8Array(wav.buffer);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:audio/wav;base64,${btoa(bin)}`;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

const audCache = new Map<string, string>();
/** A sound's playable address: uploaded ones ("aud:<id>") are fetched from the database first. */
async function soundSrc(url: string): Promise<string> {
  if (!url.startsWith("aud:")) return url;
  const id = url.slice(4);
  const hit = audCache.get(id);
  if (hit) return hit;
  const db = getDb();
  const snap = db ? await get(ref(db, `${DATA_PATH}/feedaud/${id}`)) : null;
  const v = snap?.val();
  if (typeof v !== "string") throw new Error("missing");
  audCache.set(id, v);
  return v;
}

/* ---------- sounds (the iTunes catalogue: every song, with 30 second previews) ---------- */

function SoundPicker({ onPick, onClose }: { onPick: (s: Sound) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Sound[]>([]);
  const [busy, setBusy] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState("");
  const [upMsg, setUpMsg] = useState("");
  const upload = async (file: File | undefined) => {
    if (!file) return;
    const db = getDb();
    if (!db) return setUpMsg("No connection to the database.");
    setUpMsg("Extracting the sound…");
    try {
      const data = await extractAudio(file);
      const id = uid();
      await set(ref(db, `${DATA_PATH}/feedaud/${id}`), data);
      audCache.set(id, data);
      onPick({ title: file.name.replace(/\.[^.]+$/, "") || "My sound", artist: "My upload", url: `aud:${id}` });
    } catch {
      setUpMsg("Couldn't read the sound from that file. Try an mp4, mov, m4a or mp3.");
    }
  };

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setTimeout(() => setRows([]), 0); return; }
    const id = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=25&country=GB`);
        const j = (await r.json()) as { results?: { trackName: string; artistName: string; previewUrl?: string; artworkUrl60?: string }[] };
        setRows((j.results ?? []).filter((x) => x.previewUrl).map((x) => ({ title: x.trackName, artist: x.artistName, url: x.previewUrl!, art: x.artworkUrl60 })));
      } catch { setRows([]); }
      setBusy(false);
    }, 350);
    return () => clearTimeout(id);
  }, [q]);
  useEffect(() => () => audio.current?.pause(), []);

  const preview = (url: string) => {
    audio.current ??= new Audio();
    const a = audio.current;
    if (playing === url) { a.pause(); setPlaying(""); return; }
    a.src = url;
    a.play().catch(() => undefined);
    a.onended = () => setPlaying("");
    setPlaying(url);
  };

  return (
    <Panel title="Add sound" onClose={onClose} z={40}>
      <label className="mb-3 flex cursor-pointer items-center justify-center rounded-xl bg-white py-3 text-[16px] font-bold text-black">
        Upload a video or song
        <input type="file" accept="video/*,audio/*" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {upMsg && <p className="mb-3 text-center text-[14px] text-white/60">{upMsg}</p>}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any song or artist" className={field} />
      {busy && <p className="mt-4 text-center text-[14px] text-white/50">Searching…</p>}
      <ul className="mt-3 flex flex-col">
        {rows.map((r) => (
          <li key={r.url} className="flex items-center gap-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {r.art ? <img src={r.art} alt="" className="h-12 w-12 rounded-md" /> : <span className="h-12 w-12 rounded-md bg-white/10" />}
            <button type="button" onClick={() => preview(r.url)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[14px]">{playing === r.url ? "❚❚" : "▶"}</button>
            <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold">{r.title}</p><p className="truncate text-[13px] text-white/50">{r.artist}</p></div>
            <button type="button" onClick={() => onPick(r)} className="shrink-0 rounded-full bg-[#fe2c55] px-4 py-1.5 text-[13px] font-bold">Use</button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* ---------- post ---------- */

type Draft = { id: string; src: string; h: string; d: string; t: string; e: string; one: boolean; y: number; cover: boolean };
const K = 0.42;

function Post({ feed, initialDate, onClose }: { feed: Feed; initialDate: string; onClose: () => void }) {
  const { habits } = useContext(Ctx);
  const [date, setDate] = useState(initialDate);
  const [title, setTitle] = useState("");
  const [ty, setTy] = useState(40);
  const [done, setDone] = useState<Set<string>>(() => (feed[initialDate]?.hd ? new Set(feed[initialDate].hd) : new Set(habits.map((h) => h.id))));
  const [sound, setSound] = useState<Sound | null>(feed[initialDate]?.sound ?? null);
  const [pickSound, setPickSound] = useState(false);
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
      try { out.push({ id: uid(), src: await shrink(f), h: "", d: "", t: hm(f.lastModified), e: "", one: false, y: 15, cover: false }); } catch { /* skip */ }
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
        if (lines(d.d).length) s.d = lines(d.d);
        await set(ref(db, `${base}/slides/${d.id}`), s);
      }
      await set(ref(db, `${base}/title`), shownTitle);
      if (sound) await set(ref(db, `${base}/sound`), sound);
      await saveHabits(date, habits, done);
      onClose();
    } catch { setErr("Upload failed. Try again."); setBusy(false); }
  };

  return (
    <Panel title="New post" onClose={onClose}>
      <input type="date" value={date} onChange={(e) => { setDate(e.target.value); if (feed[e.target.value]?.hd) setDone(new Set(feed[e.target.value].hd)); if (feed[e.target.value]?.sound) setSound(feed[e.target.value].sound!); }} className={field} />
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={shownTitle} className={`${field} mt-3`} />
      <button type="button" onClick={() => setPickSound(true)} className="mt-3 flex w-full items-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-left text-[15px] font-semibold">
        ♫ <span className="min-w-0 flex-1 truncate">{sound ? `${sound.title} · ${sound.artist}` : "Add sound"}</span>
        {sound && <span onClick={(e) => { e.stopPropagation(); setSound(null); }} className="px-2 text-white/50">✕</span>}
      </button>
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
                {d.cover ? <SlideText y={ty} title={shownTitle} onY={setTy} /> : <SlideText y={d.y} time={range(d.t, end)} h={d.h} d={lines(d.d)} onY={(y) => upd(d.id, { y })} />}
              </Frame>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                {d.cover ? (
                  <p className="text-[14px] text-[#4ade80]">Cover photo. Drag the title where you want it.</p>
                ) : (
                  <>
                    <TimeRow t={d.t} e={d.e} one={d.one} onT={(t) => upd(d.id, { t })} onE={(e) => upd(d.id, { e })} onOne={(one) => upd(d.id, { one })} />
                    <input value={d.h} onChange={(e) => upd(d.id, { h: e.target.value })} placeholder="Breakfast" className={field} />
                    <textarea value={d.d} onChange={(e) => upd(d.id, { d: e.target.value })} rows={2} placeholder="Optional bullet points, one per line" className={`${field} resize-none text-[14px]`} />
                    <p className="text-[12px] text-white/40">Drag the text on the photo to move it.</p>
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
          <p className="mb-2 mt-6 text-[14px] font-bold">Habits ({done.size}/{habits.length}). Untick what you missed.</p>
          <HabitPick habits={habits} done={done} onToggle={(id) => setDone((s) => flip(s, id))} />
          {err && <p className="mt-3 text-[14px] text-red-400">{err}</p>}
          <button type="button" disabled={busy} onClick={save} className="mt-5 w-full rounded-xl bg-[#fe2c55] py-3.5 text-[17px] font-bold disabled:opacity-50">
            {busy ? "Posting…" : "Post"}
          </button>
        </>
      )}
      {pickSound && <SoundPicker onPick={(s) => { setSound(s); setPickSound(false); }} onClose={() => setPickSound(false)} />}
    </Panel>
  );
}

/* ---------- editing a day (from Stats) ---------- */

function DayPanel({ date, day, onClose, onSlide, onAdd }: { date: string; day: DayData; onClose: () => void; onSlide: (id: string) => void; onAdd: () => void }) {
  const { habits } = useContext(Ctx);
  const base = `${DATA_PATH}/feed/${date}`;
  const [title, setTitle] = useState(day.title || defaultTitle(date));
  const db = getDb();
  const done = new Set(day.hd ?? []);
  const del = async () => {
    if (!db || !window.confirm("Delete this whole day and its photos? This can't be undone.")) return;
    for (const id of [...Object.keys(day.slides ?? {}), ...(day.cover ? [day.cover] : [])]) await remove(ref(db, `${DATA_PATH}/feedimg/${id}`)).catch(() => undefined);
    await remove(ref(db, base)).catch(() => undefined);
    await remove(ref(db, `${DATA_PATH}/days/${date}/habits`)).catch(() => undefined);
    onClose();
  };
  return (
    <Panel title={parseKey(date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} onClose={onClose}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => db && set(ref(db, `${base}/title`), title.trim() || defaultTitle(date)).catch(() => undefined)} className={field} />
      <div className="my-4"><HabitPick habits={habits} done={done} onToggle={(id) => saveHabits(date, habits, flip(done, id))} /></div>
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
  const [d, setD] = useState((slide.d ?? []).join("\n"));
  const [t, setT] = useState(slide.t ?? "");
  const [e, setE] = useState(slide.e ?? "");
  const [one, setOne] = useState(Boolean(slide.one));
  const [y, setY] = useState(slide.y ?? 15);
  const src = useImage(id, true);
  const db = getDb();
  const save = async () => {
    if (db) await set(ref(db, `${DATA_PATH}/feed/${date}/slides/${id}`), { y: Math.round(y), ...(t ? { t } : {}), ...(one ? { one: true } : e ? { e } : {}), ...(h.trim() ? { h: h.trim() } : {}), ...(lines(d).length ? { d: lines(d) } : {}) }).catch(() => undefined);
    onClose();
  };
  const del = async () => {
    if (db) { await remove(ref(db, `${DATA_PATH}/feed/${date}/slides/${id}`)).catch(() => undefined); await remove(ref(db, `${DATA_PATH}/feedimg/${id}`)).catch(() => undefined); }
    onClose();
  };
  return (
    <Panel title="Edit photo" onClose={onClose}>
      <div className="flex gap-3">
        {src && <Frame src={src} k={K}><SlideText y={y} time={range(t, one ? undefined : e)} h={h} d={lines(d)} onY={setY} /></Frame>}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <TimeRow t={t} e={e} one={one} onT={setT} onE={setE} onOne={setOne} />
          <input value={h} onChange={(x) => setH(x.target.value)} placeholder="Breakfast" className={field} />
          <textarea value={d} onChange={(x) => setD(x.target.value)} rows={3} placeholder="Optional bullet points, one per line" className={`${field} resize-none text-[14px]`} />
          <p className="text-[12px] text-white/40">Drag the text to move it.</p>
        </div>
      </div>
      <button type="button" onClick={save} className="mt-5 w-full rounded-xl bg-[#fe2c55] py-3 text-[16px] font-bold">Save</button>
      <button type="button" onClick={del} className="mt-2 w-full py-2 text-[14px] text-red-400">Delete this photo</button>
    </Panel>
  );
}

/* ---------- profile: stats, posts, calendar ---------- */

function CalGrid({ feed, onPick }: { feed: Feed; onPick: (date: string) => void }) {
  const { habits, ratings } = useContext(Ctx);
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const first = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => keyFromDate(new Date(month.getFullYear(), month.getMonth(), i + 1)))];
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  void habits;
  return (
    <div className="px-4 pt-4">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className="h-9 w-9 rounded-full bg-white/10 text-[20px]">‹</button>
        <p className="text-[16px] font-bold">{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
        <button type="button" onClick={() => shift(1)} className="h-9 w-9 rounded-full bg-white/10 text-[20px]">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <p key={i} className="pb-1 text-[12px] text-white/40">{d}</p>)}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const posted = feed[d];
          const r = ratings[d];
          const bg = r !== undefined ? rateColor(r) : posted ? "#3a3a3a" : "rgba(255,255,255,0.06)";
          const gooned = posted && !(posted.hd ?? []).includes(NO_GOON);
          return (
            <button key={d} type="button" onClick={() => onPick(d)} className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-lg text-[15px] ${posted ? "font-bold text-black" : "text-white/70"} ${posted && r === undefined ? "!text-white" : ""} ${d === todayKey() ? "ring-2 ring-white" : ""}`} style={{ background: bg }}>
              {Number(d.slice(8))}
              {gooned && <span className="absolute inset-0 flex items-center justify-center text-[34px] font-light leading-none text-black/70">✕</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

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
  const { habits } = useContext(Ctx);
  const [view, setView] = useState<"grid" | "cal">("grid");
  const [open, setOpen] = useState<string | null>(null);
  const [slideId, setSlideId] = useState<string | null>(null);
  const dates = Object.keys(feed).sort().reverse();
  const perfect = dates.filter((d) => habits.length > 0 && habits.every((h) => (feed[d].hd ?? []).includes(h.id))).length;
  const streak = streakAt(feed[todayKey()] ? todayKey() : addDays(todayKey(), -1), feed);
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
