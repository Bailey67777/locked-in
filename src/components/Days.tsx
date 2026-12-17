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
import { daysBetween, parseKey, todayKey } from "@/lib/dates";

const START = "2026-12-18"; // Day 1
const HABITS = [
  { id: "goon", label: "1 goon max" },
  { id: "gooning", label: "No gooning" },
  { id: "exercise", label: "30 min exercise" },
] as const;

type Slide = { t?: string; e?: string; cap?: string };
type DayData = { habits?: Record<string, boolean>; slides?: Record<string, Slide> };
type Feed = Record<string, DayData>;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);
const timeLabel = (s: Slide) => (s.t ? (s.e ? `${s.t} – ${s.e}` : s.t) : "");
const sortedSlides = (d: DayData) =>
  Object.entries(d.slides ?? {})
    .map(([id, s]) => ({ id, ...s }))
    .sort((a, b) => (a.t ?? "99").localeCompare(b.t ?? "99") || a.id.localeCompare(b.id));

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

/* ---------- feed ---------- */

export default function Days() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<{ date: string; id: string } | null>(null);

  useEffect(() => {
    const db = getDb();
    if (!db) { setTimeout(() => setFeed({}), 0); return; }
    return onValue(ref(db, `${DATA_PATH}/feed`), (s) => setFeed((s.val() as Feed) ?? {}));
  }, []);

  const dates = Object.keys(feed ?? {}).sort().reverse();

  const toggle = (date: string, habit: string) => {
    const db = getDb();
    if (!db) return;
    set(ref(db, `${DATA_PATH}/feed/${date}/habits/${habit}`), !feed?.[date]?.habits?.[habit]).catch(() => undefined);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black text-white">
      <div className="mx-auto h-full max-w-[480px] overflow-y-scroll snap-y snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {feed && dates.length === 0 && (
          <div className="flex h-dvh snap-start flex-col items-center justify-center gap-4 px-10 text-center">
            <p className="text-[22px] font-bold">Nothing here yet</p>
            <p className="text-[15px] text-white/60">Tomorrow is Day 1. Tap + tonight and drop in your photos.</p>
          </div>
        )}
        {dates.map((date) => (
          <DaySection key={date} date={date} day={feed![date]} onHabit={(h) => toggle(date, h)} onEdit={(id) => setEditing({ date, id })} />
        ))}
      </div>

      <Link href="/" className="absolute left-3 top-[calc(env(safe-area-inset-top,0px)+22px)] z-20 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-[20px] backdrop-blur" aria-label="Back">‹</Link>
      <button type="button" onClick={() => setAdding(true)} className="absolute right-3 top-[calc(env(safe-area-inset-top,0px)+22px)] z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[24px] leading-none text-black" aria-label="Add photos">+</button>

      {adding && <Upload onClose={() => setAdding(false)} />}
      {editing && feed?.[editing.date]?.slides?.[editing.id] && (
        <Edit date={editing.date} id={editing.id} slide={feed[editing.date].slides![editing.id]} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function DaySection({ date, day, onHabit, onEdit }: { date: string; day: DayData; onHabit: (h: string) => void; onEdit: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [idx, setIdx] = useState(0);
  const slides = sortedSlides(day);
  const n = daysBetween(START, date) + 1;
  const label = parseKey(date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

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
    if (r) r.scrollTo({ left: Math.max(0, Math.min(slides.length, Math.round(r.scrollLeft / r.clientWidth) + d)) * r.clientWidth, behavior: "smooth" });
  };
  const tap = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button,a")) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    go(x < e.currentTarget.clientWidth * 0.3 ? -1 : 1);
  };

  return (
    <section ref={box} className="relative h-dvh snap-start snap-always overflow-hidden" onClick={tap}>
      <div ref={row} onScroll={onScroll} className="flex h-full snap-x snap-mandatory overflow-x-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="relative flex h-full w-full shrink-0 snap-center flex-col items-center justify-center gap-7 bg-gradient-to-b from-[#0d1f12] to-black px-8">
          {n >= 1 ? <p className="font-[family-name:var(--font-hand)] text-[64px] leading-none">Day {n}</p> : null}
          <p className="text-[15px] font-semibold uppercase tracking-[0.18em] text-white/60">{label}</p>
          <ul className="mt-2 flex w-full max-w-[280px] flex-col gap-3">
            {HABITS.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => onHabit(h.id)} className="flex w-full items-center gap-3 rounded-2xl bg-white/10 px-4 py-3.5 text-left text-[17px] font-semibold">
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[14px] ${day.habits?.[h.id] ? "border-[#4ade80] bg-[#4ade80] text-black" : "border-white/40"}`}>{day.habits?.[h.id] ? "✓" : ""}</span>
                  {h.label}
                </button>
              </li>
            ))}
          </ul>
          {slides.length > 0 && <p className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+28px)] text-[13px] text-white/40">tap for the day →</p>}
        </div>
        {slides.map((s) => (
          <Photo key={s.id} id={s.id} slide={s} on={near} onEdit={() => onEdit(s.id)} />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-3 top-[calc(env(safe-area-inset-top,0px)+8px)] flex gap-1">
        {Array.from({ length: slides.length + 1 }, (_, i) => (
          <span key={i} className={`h-[3px] flex-1 rounded-full ${i === idx ? "bg-white" : "bg-white/30"}`} />
        ))}
      </div>
    </section>
  );
}

function Photo({ id, slide, on, onEdit }: { id: string; slide: Slide; on: boolean; onEdit: () => void }) {
  const src = useImage(id, on);
  return (
    <div className="relative h-full w-full shrink-0 snap-center bg-[#111]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
      {timeLabel(slide) && <p className="absolute left-4 top-[calc(env(safe-area-inset-top,0px)+60px)] rounded-full bg-black/45 px-3 py-1 text-[14px] font-bold tabular-nums backdrop-blur">{timeLabel(slide)}</p>}
      {slide.cap && <p className="absolute inset-x-6 bottom-[calc(env(safe-area-inset-bottom,0px)+56px)] text-center text-[24px] font-extrabold leading-tight [text-shadow:0_2px_10px_rgba(0,0,0,0.8)]">{slide.cap}</p>}
      <button type="button" onClick={onEdit} className="absolute bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] right-3 rounded-full bg-black/40 px-3 py-1 text-[12px] text-white/70 backdrop-blur">edit</button>
    </div>
  );
}

/* ---------- sheets ---------- */

const field = "w-full rounded-xl bg-white/10 px-3 py-2.5 text-[16px] text-white outline-none placeholder:text-white/40";

function Panel({ children, onClose, title }: { children: React.ReactNode; onClose: () => void; title: string }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-black/95">
      <div className="mx-auto flex w-full max-w-[480px] items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top,0px)+14px)]">
        <p className="text-[20px] font-bold">{title}</p>
        <button type="button" onClick={onClose} className="rounded-full bg-white/10 px-4 py-1.5 text-[15px]">Close</button>
      </div>
      <div className="mx-auto w-full max-w-[480px] flex-1 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom,0px)+24px)]">{children}</div>
    </div>
  );
}

type Draft = { id: string; src: string; cap: string; t: string; e: string };

function Upload({ onClose }: { onClose: () => void }) {
  const [date, setDate] = useState(todayKey());
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const pick = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    const out: Draft[] = [];
    for (const f of Array.from(files)) {
      try { out.push({ id: uid(), src: await shrink(f), cap: "", t: hm(f.lastModified), e: "" }); } catch { /* skip */ }
    }
    out.sort((a, b) => a.t.localeCompare(b.t));
    setDrafts((d) => [...d, ...out]);
    setBusy(false);
  };
  const upd = (id: string, p: Partial<Draft>) => setDrafts((d) => d.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const save = async () => {
    const db = getDb();
    if (!db) return setErr("No connection to the database.");
    setBusy(true);
    try {
      for (const d of drafts) {
        await set(ref(db, `${DATA_PATH}/feedimg/${d.id}`), d.src);
        const s: Slide = {};
        if (d.t) s.t = d.t;
        if (d.e) s.e = d.e;
        if (d.cap.trim()) s.cap = d.cap.trim();
        await set(ref(db, `${DATA_PATH}/feed/${date}/slides/${d.id}`), s);
      }
      await set(ref(db, `${DATA_PATH}/feed/${date}/habits`), (await get(ref(db, `${DATA_PATH}/feed/${date}/habits`))).val() ?? { goon: false });
      onClose();
    } catch { setErr("Upload failed. Try again."); setBusy(false); }
  };

  return (
    <Panel title="New photos" onClose={onClose}>
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${field} mb-3`} />
      <label className="mb-4 flex cursor-pointer items-center justify-center rounded-xl bg-white py-3 text-[16px] font-bold text-black">
        {busy ? "Working…" : "Choose photos"}
        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      </label>
      <ul className="flex flex-col gap-4">
        {drafts.map((d) => (
          <li key={d.id} className="flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.src} alt="" className="h-28 w-20 shrink-0 rounded-lg object-cover" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <input value={d.cap} onChange={(e) => upd(d.id, { cap: e.target.value })} placeholder="Caption" className={field} />
              <div className="flex items-center gap-2">
                <input type="time" value={d.t} onChange={(e) => upd(d.id, { t: e.target.value })} className={field} />
                <span className="text-white/50">–</span>
                <input type="time" value={d.e} onChange={(e) => upd(d.id, { e: e.target.value })} className={field} />
              </div>
              <button type="button" onClick={() => setDrafts((x) => x.filter((y) => y.id !== d.id))} className="self-start text-[13px] text-white/50">remove</button>
            </div>
          </li>
        ))}
      </ul>
      {err && <p className="mt-3 text-[14px] text-red-400">{err}</p>}
      {drafts.length > 0 && (
        <button type="button" disabled={busy} onClick={save} className="mt-6 w-full rounded-xl bg-[#4ade80] py-3.5 text-[17px] font-bold text-black disabled:opacity-50">
          {busy ? "Posting…" : `Post ${drafts.length} to ${date}`}
        </button>
      )}
    </Panel>
  );
}

function Edit({ date, id, slide, onClose }: { date: string; id: string; slide: Slide; onClose: () => void }) {
  const [cap, setCap] = useState(slide.cap ?? "");
  const [t, setT] = useState(slide.t ?? "");
  const [e, setE] = useState(slide.e ?? "");
  const save = async () => {
    const db = getDb();
    if (db) await set(ref(db, `${DATA_PATH}/feed/${date}/slides/${id}`), { ...(t ? { t } : {}), ...(e ? { e } : {}), ...(cap.trim() ? { cap: cap.trim() } : {}) }).catch(() => undefined);
    onClose();
  };
  const del = async () => {
    const db = getDb();
    if (db) { await remove(ref(db, `${DATA_PATH}/feed/${date}/slides/${id}`)).catch(() => undefined); await remove(ref(db, `${DATA_PATH}/feedimg/${id}`)).catch(() => undefined); }
    onClose();
  };
  return (
    <Panel title="Edit slide" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <input value={cap} onChange={(x) => setCap(x.target.value)} placeholder="Caption" className={field} />
        <div className="flex items-center gap-2">
          <input type="time" value={t} onChange={(x) => setT(x.target.value)} className={field} />
          <span className="text-white/50">–</span>
          <input type="time" value={e} onChange={(x) => setE(x.target.value)} className={field} />
        </div>
        <button type="button" onClick={save} className="rounded-xl bg-[#4ade80] py-3 text-[16px] font-bold text-black">Save</button>
        <button type="button" onClick={del} className="py-2 text-[14px] text-red-400">Delete this photo</button>
      </div>
    </Panel>
  );
}
