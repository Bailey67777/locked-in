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
import { daysBetween, todayKey } from "@/lib/dates";

const START = "2026-12-18"; // Day 1
const HABITS = [
  { id: "goon", label: "1 goon max" },
  { id: "gooning", label: "No gooning" },
  { id: "exercise", label: "30 min exercise" },
] as const;

type Slide = { t?: string; h?: string; cap?: string; p?: "t" | "m" | "b" };
type DayData = { title?: string; cover?: string; habits?: Record<string, boolean>; slides?: Record<string, Slide> };
type Feed = Record<string, DayData>;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);
const clock = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
};
const sortedSlides = (d: DayData) =>
  Object.entries(d.slides ?? {})
    .map(([id, s]) => ({ id, ...s }))
    .sort((a, b) => (a.t ?? "99").localeCompare(b.t ?? "99") || a.id.localeCompare(b.id));
const defaultTitle = (date: string) => {
  const n = daysBetween(START, date) + 1;
  return `${n >= 1 ? `day ${n}` : "day in the life"} of tryna max out my stats`;
};

/** The CapCut / TikTok look: white, semi-bold, thin black outline, centred. */
const ink = (size: number): React.CSSProperties => ({
  color: "#fff", fontSize: size, fontWeight: 600, lineHeight: 1.14, textAlign: "center",
  fontFamily: '"Proxima Nova","SF Pro Display",-apple-system,system-ui,sans-serif',
  WebkitTextStroke: "5px #000", paintOrder: "stroke fill", strokeLinejoin: "round", letterSpacing: "-0.01em",
});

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
    if (db) set(ref(db, `${DATA_PATH}/feed/${date}/habits/${habit}`), !feed?.[date]?.habits?.[habit]).catch(() => undefined);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black text-white">
      <div className="mx-auto h-full max-w-[480px] snap-y snap-mandatory overflow-y-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {feed && dates.length === 0 && (
          <div className="flex h-dvh snap-start items-center justify-center px-10 text-center" style={ink(30)}>Day 1 is tomorrow. Tap + tonight.</div>
        )}
        {dates.map((date) => (
          <DaySection key={date} date={date} day={feed![date]} onHabit={(h) => toggle(date, h)} onEdit={(id) => setEditing({ date, id })} />
        ))}
      </div>
      <Link href="/" className="absolute left-3 top-[calc(env(safe-area-inset-top,0px)+10px)] z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-[20px]" aria-label="Back">‹</Link>
      <button type="button" onClick={() => setAdding(true)} className="absolute right-3 top-[calc(env(safe-area-inset-top,0px)+10px)] z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-[22px] leading-none" aria-label="Add photos">+</button>
      {adding && <Upload feed={feed ?? {}} onClose={() => setAdding(false)} />}
      {editing && feed?.[editing.date] && <Edit date={editing.date} id={editing.id} day={feed[editing.date]} onClose={() => setEditing(null)} />}
    </div>
  );
}

function DaySection({ date, day, onHabit, onEdit }: { date: string; day: DayData; onHabit: (h: string) => void; onEdit: (id: string) => void }) {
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

  return (
    <section ref={box} className="relative h-dvh snap-start snap-always overflow-hidden" onClick={tap}>
      <div ref={row} onScroll={onScroll} className="flex h-full snap-x snap-mandatory overflow-x-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverSrc && <img src={coverSrc} alt="" className="h-full w-full object-cover" draggable={false} />}
          <p className="absolute inset-x-6 top-[40%] -translate-y-1/2" style={ink(34)}>{day.title || defaultTitle(date)}</p>
          <button type="button" onClick={() => onEdit("cover")} className="absolute bottom-12 right-3 rounded-full bg-black/30 px-3 py-1 text-[12px] text-white/70">edit</button>
        </div>
        <div className={pane}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverSrc && <img src={coverSrc} alt="" className="h-full w-full object-cover brightness-[0.55]" draggable={false} />}
          <div className="absolute inset-x-6 top-[40%] flex -translate-y-1/2 flex-col items-center gap-4">
            <p style={ink(34)}>habits</p>
            {HABITS.map((h) => (
              <button key={h.id} type="button" onClick={() => onHabit(h.id)} style={ink(28)}>
                {day.habits?.[h.id] ? "✅" : "⬜"} {h.label}
              </button>
            ))}
          </div>
        </div>
        {slides.map((s, i) => (
          <Photo key={s.id} id={s.id} slide={s} end={slides[i + 1]?.t} on={near} onEdit={() => onEdit(s.id)} pane={pane} />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+14px)] flex justify-center gap-2">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-[7px] w-[7px] rounded-full ${i === idx ? "bg-white" : "bg-white/40"}`} />
        ))}
      </div>
    </section>
  );
}

function Photo({ id, slide, end, on, onEdit, pane }: { id: string; slide: Slide; end?: string; on: boolean; onEdit: () => void; pane: string }) {
  const src = useImage(id, on);
  const time = slide.t ? (end ? `${clock(slide.t)} – ${clock(end)}` : clock(slide.t)) : "";
  const pos = slide.p === "m" ? "top-[40%] -translate-y-1/2" : slide.p === "b" ? "bottom-[12%]" : "top-[9%]";
  return (
    <div className={pane}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />}
      <div className={`absolute inset-x-5 flex flex-col items-center gap-5 ${pos}`}>
        <div style={ink(34)}>{time && <div>{time}</div>}{slide.h && <div>{slide.h}</div>}</div>
        {slide.cap && <p style={ink(27)}>{slide.cap}</p>}
      </div>
      <button type="button" onClick={onEdit} className="absolute bottom-12 right-3 rounded-full bg-black/30 px-3 py-1 text-[12px] text-white/70">edit</button>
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

const POS: Slide["p"][] = ["t", "m", "b"];
const POS_NAME = { t: "Text: top", m: "Text: middle", b: "Text: bottom" };

function Pos({ p, set }: { p: Slide["p"]; set: (p: Slide["p"]) => void }) {
  const cur = p ?? "t";
  return <button type="button" onClick={() => set(POS[(POS.indexOf(cur) + 1) % 3])} className="self-start rounded-full bg-white/10 px-3 py-1 text-[13px]">{POS_NAME[cur]}</button>;
}

type Draft = { id: string; src: string; h: string; cap: string; t: string; p: Slide["p"]; cover: boolean };

function Upload({ feed, onClose }: { feed: Feed; onClose: () => void }) {
  const [date, setDate] = useState(todayKey());
  const [title, setTitle] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const hasCover = Boolean(feed[date]?.cover);

  const pick = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    const out: Draft[] = [];
    for (const f of Array.from(files)) {
      try { out.push({ id: uid(), src: await shrink(f), h: "", cap: "", t: hm(f.lastModified), p: "t", cover: false }); } catch { /* skip */ }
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

  const save = async () => {
    const db = getDb();
    if (!db) return setErr("No connection to the database.");
    setBusy(true);
    try {
      const base = `${DATA_PATH}/feed/${date}`;
      for (const d of drafts) {
        await set(ref(db, `${DATA_PATH}/feedimg/${d.id}`), d.src);
        if (d.cover) { await set(ref(db, `${base}/cover`), d.id); continue; }
        const s: Slide = { p: d.p };
        if (d.t) s.t = d.t;
        if (d.h.trim()) s.h = d.h.trim();
        if (d.cap.trim()) s.cap = d.cap.trim();
        await set(ref(db, `${base}/slides/${d.id}`), s);
      }
      await set(ref(db, `${base}/title`), title.trim() || feed[date]?.title || defaultTitle(date));
      onClose();
    } catch { setErr("Upload failed. Try again."); setBusy(false); }
  };

  return (
    <Panel title="New photos" onClose={onClose}>
      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${field} mb-3`} />
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={feed[date]?.title || defaultTitle(date)} className={`${field} mb-3`} />
      <label className="mb-4 flex cursor-pointer items-center justify-center rounded-xl bg-white py-3 text-[16px] font-bold text-black">
        {busy ? "Working…" : "Choose photos"}
        <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      </label>
      <ul className="flex flex-col gap-4">
        {drafts.map((d) => (
          <li key={d.id} className="flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.src} alt="" className="h-32 w-20 shrink-0 rounded-lg object-cover" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {d.cover ? (
                <p className="py-2 text-[14px] text-[#4ade80]">Cover photo: the title goes on it</p>
              ) : (
                <>
                  <div className="flex gap-2">
                    <input type="time" value={d.t} onChange={(e) => upd(d.id, { t: e.target.value })} className={`${field} w-[7.5rem] shrink-0`} />
                    <input value={d.h} onChange={(e) => upd(d.id, { h: e.target.value })} placeholder="Breakfast" className={field} />
                  </div>
                  <input value={d.cap} onChange={(e) => upd(d.id, { cap: e.target.value })} placeholder="Smaller line under it" className={field} />
                  <Pos p={d.p} set={(p) => upd(d.id, { p })} />
                </>
              )}
              <div className="flex gap-4 text-[13px] text-white/50">
                {!d.cover && <button type="button" onClick={() => upd(d.id, { cover: true })}>make cover</button>}
                <button type="button" onClick={() => setDrafts((x) => x.filter((y) => y.id !== d.id))}>remove</button>
              </div>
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

function Edit({ date, id, day, onClose }: { date: string; id: string; day: DayData; onClose: () => void }) {
  const isCover = id === "cover";
  const slide = day.slides?.[id] ?? {};
  const [title, setTitle] = useState(day.title || defaultTitle(date));
  const [h, setH] = useState(slide.h ?? "");
  const [cap, setCap] = useState(slide.cap ?? "");
  const [t, setT] = useState(slide.t ?? "");
  const [p, setP] = useState<Slide["p"]>(slide.p ?? "t");
  const base = `${DATA_PATH}/feed/${date}`;
  const save = async () => {
    const db = getDb();
    if (db) {
      if (isCover) await set(ref(db, `${base}/title`), title.trim() || defaultTitle(date)).catch(() => undefined);
      else await set(ref(db, `${base}/slides/${id}`), { p, ...(t ? { t } : {}), ...(h.trim() ? { h: h.trim() } : {}), ...(cap.trim() ? { cap: cap.trim() } : {}) }).catch(() => undefined);
    }
    onClose();
  };
  const del = async () => {
    const db = getDb();
    if (db) { await remove(ref(db, `${base}/slides/${id}`)).catch(() => undefined); await remove(ref(db, `${DATA_PATH}/feedimg/${id}`)).catch(() => undefined); }
    onClose();
  };
  return (
    <Panel title={isCover ? "Edit cover" : "Edit slide"} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {isCover ? (
          <input value={title} onChange={(x) => setTitle(x.target.value)} className={field} />
        ) : (
          <>
            <input type="time" value={t} onChange={(x) => setT(x.target.value)} className={field} />
            <input value={h} onChange={(x) => setH(x.target.value)} placeholder="Breakfast" className={field} />
            <input value={cap} onChange={(x) => setCap(x.target.value)} placeholder="Smaller line under it" className={field} />
            <Pos p={p} set={setP} />
          </>
        )}
        <button type="button" onClick={save} className="rounded-xl bg-[#4ade80] py-3 text-[16px] font-bold text-black">Save</button>
        {!isCover && <button type="button" onClick={del} className="py-2 text-[14px] text-red-400">Delete this photo</button>}
      </div>
    </Panel>
  );
}
