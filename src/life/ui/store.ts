"use client";

import { dayAt } from "../rules/days.ts";
import { applyWrites, sameWords, writesFor, type Op } from "../rules/ops.ts";
import type { Story } from "../rules/news.ts";
import type { Tree } from "../rules/types.ts";

/**
 * What the phone holds while the app is open. Everything he does shows at once, is written to the phone straight
 * after, and goes to the server when there is signal. On the phone it is kept locked with the passcode, so there is
 * nothing to read before the right two numbers are in, with or without signal.
 */
export type Phase = "pair" | "lock" | "open";
export type Lock = { busy: boolean; wrong: number; left?: number; until?: number; note?: string };
/** What is typed on the submit page and not sent yet: the journal, and the next day's to-dos. */
export type Draft = { day: string; text: string; mine?: string; todos?: string[]; triple?: boolean[] };
/** `talk` is a recording still on the phone. */
export type Snap = { phase: Phase; tree: Tree; online: boolean; unsent: number; lock: Lock; talk?: boolean };

const FLAG = "life:paired";
const HELD = "life:held";
type Cache = { tree: Tree; out: Op[]; draft?: Draft };

let snap: Snap = { phase: "lock", tree: {}, online: true, unsent: 0, lock: { busy: false, wrong: 0 } };
let base: Tree = {}; // as the server last had it
let out: Op[] = []; // what he did that the server hasn't confirmed
let draft: Draft | undefined;
let pass: string | null = null; // the server's pass: only ever in memory
let digits = ""; // kept only while open, to get a new pass when signal comes back
let key: CryptoKey | null = null;
let salt: Uint8Array<ArrayBuffer> | null = null;
let timer = 0;
let sending = false;
const ears = new Set<() => void>();

const set = (next: Partial<Snap>) => { snap = { ...snap, ...next }; ears.forEach((f) => f()); };
export const subscribe = (f: () => void) => { ears.add(f); return () => void ears.delete(f); };
export const getSnap = () => snap;
export const serverSnap: Snap = snap;

/* ---------- the locked copy on the phone ---------- */

async function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("life", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kept");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction("kept", mode);
      const r = run(t.objectStore("kept"));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  } finally {
    db.close();
  }
}
type Sealed = { salt: Uint8Array<ArrayBuffer>; iv: Uint8Array<ArrayBuffer>; ct: ArrayBuffer };
const kept = () => idb<Sealed | undefined>("readonly", (s) => s.get("cache")).catch(() => undefined);

async function makeKey(code: string, s: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const raw = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: s, iterations: 150_000 }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function unseal(k: CryptoKey, c: Sealed): Promise<Cache | null> {
  try {
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: c.iv }, k, c.ct))) as Cache;
  } catch {
    return null;
  }
}
let saving = Promise.resolve();
function save() {
  const k = key, s = salt, what: Cache = { tree: base, out, draft };
  if (!k || !s) return;
  saving = saving.then(async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(what)));
    await idb("readwrite", (st) => st.put({ salt: s, iv, ct } satisfies Sealed, "cache"));
  }).catch(() => undefined);
}

/* ---------- opening and locking ---------- */

const post = (path: string, body: unknown, more: RequestInit = {}) => fetch(`/api/life/${path}`, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", ...(pass ? { "x-life": pass } : {}) }, body: JSON.stringify(body), ...more });

const remember = () => { try { localStorage.setItem(FLAG, "1"); } catch { /* the server still knows it */ } };

export function begin() {
  let paired = false;
  try { paired = localStorage.getItem(FLAG) === "1"; } catch { /* asked for the code, then */ }
  // No note of it here doesn't mean it isn't paired: only the server knows. The code is asked for if it says no.
  if (!paired) void post("hello", {}).then((r) => (r.ok ? r.json() : null)).then((b: { paired?: boolean } | null) => { if (b?.paired) remember(); else if (b && snap.phase === "lock") set({ phase: "pair" }); }).catch(() => undefined);
  // A newer version has arrived behind this one: take it on the lock screen or as he comes back to the app, never while he is in the middle of something.
  let old = false;
  const typing = () => { const el = document.activeElement; return (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) && el.type !== "checkbox" && Boolean(el.value); };
  const take = (coming = false) => { if ((snap.phase !== "open" || (coming && !typing())) && !snap.lock.busy && !document.hidden) location.reload(); else old = true; };
  navigator.serviceWorker?.addEventListener("message", (e) => {
    const build = (e.data as { build?: string } | null)?.build;
    if (e.data !== "new" && (!build || build === process.env.NEXT_PUBLIC_BUILD)) return;
    // Once for each version, so a page that can't change never goes round in circles.
    if (build) try { if (sessionStorage.getItem("life:build") === build) return; sessionStorage.setItem("life:build", build); } catch { return; }
    take();
  });
  // The phone keeps the app running for days, so coming back to it has to look for a newer version too.
  const look = () => { if (document.hidden) return; if (old) take(true); else navigator.serviceWorker?.controller?.postMessage("check"); };
  document.addEventListener("visibilitychange", look);
  navigator.storage?.persist?.().catch(() => undefined);
  const back = () => { if (snap.phase === "open") void (pass ? sync() : renew()); };
  // Switching to something else doesn't lock it: he asked for the passcode only when the app is opened again. What he did is sent
  // as he leaves, and the newest is fetched as he comes back. Closing the page still drops everything.
  const turn = () => { if (document.hidden && out.length && pass) void post("sync", { ops: out }, { keepalive: true }).catch(() => undefined); else back(); };
  document.addEventListener("visibilitychange", turn);
  window.addEventListener("pagehide", lock);
  window.addEventListener("online", back);
  const every = window.setInterval(() => snap.phase === "open" && (out.length || !document.hidden) && back(), 60_000);
  return () => { document.removeEventListener("visibilitychange", look); document.removeEventListener("visibilitychange", turn); window.removeEventListener("pagehide", lock); window.removeEventListener("online", back); clearInterval(every); };
}

export async function pairWith(code: string): Promise<"ok" | "code" | "offline"> {
  try {
    const name = /iPhone/.test(navigator.userAgent) ? "iPhone" : /iPad/.test(navigator.userAgent) ? "iPad" : /Mac/.test(navigator.userAgent) ? "Mac" : "A device";
    const r = await post("pair", { code, name });
    if (!r.ok) return r.status === 401 ? "code" : "offline";
    remember();
    set({ phase: "lock", lock: { busy: false, wrong: 0 } });
    return "ok";
  } catch {
    return "offline";
  }
}
/** He says this one is already paired (Safari passes the pairing on when the app is added to the Home Screen). */
export const skipPairing = () => set({ phase: "lock", lock: { busy: false, wrong: 0 } });

const view = () => out.reduce((t, op) => { const r = writesFor(t, op, Date.now()); return "writes" in r ? applyWrites(t, r.writes) : t; }, base);
const show = (more: Partial<Snap> = {}) => set({ tree: view(), unsent: out.length, ...more });

/** Wrong tries made without signal are counted on the phone, by the same rule. */
function held(): { n: number; until: number } {
  try { return { n: 0, until: 0, ...JSON.parse(localStorage.getItem(HELD) ?? "{}") }; } catch { return { n: 0, until: 0 }; }
}
const hold = (h: { n: number; until: number } | null) => { try { if (h) localStorage.setItem(HELD, JSON.stringify(h)); else localStorage.removeItem(HELD); } catch { /* nothing to keep it in */ } };

export async function enter(code: string) {
  if (snap.lock.busy) return;
  set({ lock: { ...snap.lock, busy: true, note: undefined } });
  const fail = (l: Partial<Lock>) => set({ lock: { busy: false, wrong: snap.lock.wrong + 1, ...l } });
  const have = await kept();
  const s = have?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const local = makeKey(code, s);
  const cut = new AbortController();
  const t = window.setTimeout(() => cut.abort(), have ? 3500 : 12_000);
  let r: Response | null = null;
  try { r = await post("open", { pass: code }, { signal: cut.signal }); } catch { /* no signal */ }
  clearTimeout(t);
  if (r && r.status < 500) {
    const body = (await r.json().catch(() => ({}))) as { error?: string; left?: number; until?: number; pass?: string; tree?: Tree };
    if (r.status === 401) { forgetDevice(); return; }
    if (r.status === 423) return fail({ until: body.until });
    if (!r.ok || !body.pass) return fail({ left: body.left });
    hold(null);
    remember();
    const k = await local;
    const mine = have ? await unseal(k, have) : null;
    key = k; salt = s; pass = body.pass; digits = code; base = body.tree ?? {}; out = mine?.out ?? []; draft = mine?.draft;
    save();
    show({ phase: "open", online: true, lock: { busy: false, wrong: 0 } });
    if (out.length) void sync();
    settle();
    return;
  }
  // No signal: the right numbers are the ones that open the copy on the phone.
  const h = held();
  if (h.until > Date.now()) return fail({ until: h.until });
  if (!have) return fail({ note: "The first time needs signal." });
  const k = await local;
  const mine = await unseal(k, have);
  if (!mine) {
    const n = (h.until ? 0 : h.n) + 1;
    const until = n >= 5 ? Date.now() + 5 * 60_000 : 0;
    hold({ n, until });
    return fail(until ? { until } : { left: 5 - n });
  }
  hold(null);
  key = k; salt = s; pass = null; digits = code; base = mine.tree; out = mine.out; draft = mine.draft;
  show({ phase: "open", online: false, lock: { busy: false, wrong: 0 } });
  void chase(k);
}
/** Opened from the phone's own copy, which may be last night's: keep asking for the newest until it comes. */
async function chase(mine: CryptoKey) {
  for (let i = 0; i < 6; i++) {
    await renew();
    if (key !== mine || snap.phase !== "open") return;
    if (pass) return settle();
    await new Promise((r) => setTimeout(r, 1500 * 2 ** i));
  }
}

function forgetDevice() {
  wipe();
  try { localStorage.removeItem(FLAG); } catch { /* fine */ }
  set({ phase: "pair", tree: {}, unsent: 0, lock: { busy: false, wrong: 0 } });
}
function wipe() { base = {}; out = []; draft = undefined; pass = null; digits = ""; key = null; known.clear(); salt = null; clearTimeout(timer); }

/** Closing the app locks it: everything is dropped from the page, not just covered. */
export function lock() {
  if (snap.phase !== "open") return;
  if (out.length && pass) void post("sync", { ops: out }, { keepalive: true }).catch(() => undefined);
  wipe();
  set({ phase: "lock", tree: {}, unsent: 0, lock: { busy: false, wrong: 0 } });
}

let renewing: Promise<void> | null = null;
/** Gets a new pass from the server. Asked twice at once, it only asks once. */
const renew = () => (renewing ??= renewNow().finally(() => { renewing = null; }));
async function renewNow() {
  if (!digits) return;
  const r = await post("open", { pass: digits }).catch(() => null);
  if (!r || r.status >= 500) return set({ online: false });
  if (!r.ok) return lock();
  const body = (await r.json()) as { pass: string; tree: Tree };
  if (snap.phase !== "open") return;
  pass = body.pass;
  base = body.tree ?? {};
  show({ online: true });
  save();
  if (out.length) void sync();
}

/* ---------- doing things ---------- */

type NoId<T> = T extends unknown ? Omit<T, "id" | "t"> : never;
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);

/** Does it now, on the phone. Returns why not, when the rules say no. */
export function act(what: NoId<Op>): string | null {
  const op = { ...what, id: uid(), t: Date.now() } as Op;
  const r = writesFor(snap.tree, op, op.t);
  if ("refused" in r) return r.refused;
  if (!Object.keys(r.writes).length) return null;
  // Tomorrow's list may still be half written: what he has just done comes off that too.
  const did = op.do === "todo-tick" && op.on && draft?.day === op.day ? snap.tree.todos?.[op.day]?.[op.slot]?.text : undefined;
  if (did && draft?.todos) {
    const left = draft.todos.map((text, i) => ({ text, triple: Boolean(draft?.triple?.[i]) })).filter((x) => !sameWords(x.text, did));
    draft = { ...draft, todos: left.map((x) => x.text), triple: left.map((x) => x.triple) };
  }
  out = [...out, op];
  set({ tree: applyWrites(snap.tree, r.writes), unsent: out.length });
  save();
  clearTimeout(timer);
  timer = window.setTimeout(() => void (pass ? sync() : renew()), 500);
  return null;
}

async function sync() {
  if (sending || !pass) return;
  sending = true;
  const mine = out;
  const mark = pass;
  try {
    const r = await post("sync", { ops: mine }).catch(() => null);
    if (snap.phase !== "open" || pass !== mark) return;
    if (!r || r.status >= 500) return set({ online: false });
    if (r.status === 401) { pass = null; void renew(); return; }
    if (!r.ok) return;
    const body = (await r.json()) as { tree: Tree };
    if (snap.phase !== "open" || pass !== mark) return;
    const sent = new Set(mine.map((o) => o.id));
    out = out.filter((o) => !sent.has(o.id));
    base = body.tree;
    show({ online: true });
    save();
  } finally {
    sending = false;
    if (out.length && snap.phase === "open" && snap.online && pass) timer = window.setTimeout(() => void sync(), 400);
  }
}

export const getDraft = (day: string) => (draft?.day === day ? draft : undefined);
export function keepDraft(d: Draft) { draft = d.text.trim() || d.mine?.trim() || d.todos?.some((t) => t.trim()) ? d : undefined; save(); }

/* ---------- a recording is kept on the phone until the server has it ---------- */

type Talk = { day: string; secs: number; type: string } & ({ q: number; follow?: string } | { from: number; mine: boolean; heard: boolean });
type About<T> = T extends unknown ? Omit<T, "type"> : never;
/** Taken when he starts talking, so the recording can still be locked away if the phone locks in the middle. His Oxford answer has one place; each recording about his day has its own. */
export function talkKeeper(): (blob: Blob, about: About<Talk>, place?: string) => Promise<boolean> {
  const k = key, s = salt;
  return async (blob, about, place = "talk") => {
    if (!k || !s) return false;
    try {
      const head = new TextEncoder().encode(JSON.stringify({ ...about, type: blob.type.split(";")[0] })), sound = new Uint8Array(await blob.arrayBuffer()), all = new Uint8Array(2 + head.length + sound.length);
      new DataView(all.buffer).setUint16(0, head.length);
      all.set(head, 2);
      all.set(sound, 2 + head.length);
      const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, all);
      await idb("readwrite", (st) => st.put({ salt: s, iv, ct } satisfies Sealed, place));
      if (place === "talk" && snap.phase === "open") set({ talk: true });
      return true;
    } catch { return false; }
  };
}
let carrying: Promise<boolean> | null = null;
/** Sends what is on the phone. True when there is nothing left to send. One kept while others are going waits for them and goes next. */
export const sendTalk = (): Promise<boolean> => carrying ? carrying.then(() => sendTalk()) : (carrying = carry().finally(() => { carrying = null; }));
async function carry(): Promise<boolean> {
  const places = (await idb<IDBValidKey[]>("readonly", (s) => s.getAllKeys()).catch((): IDBValidKey[] => [])).filter((p): p is string => typeof p === "string" && p.startsWith("talk"));
  if (!places.includes("talk") && snap.talk) set({ talk: false });
  let all = true;
  for (const p of places) if (!(await carryOne(p))) all = false;
  return all;
}
async function carryOne(place: string): Promise<boolean> {
  const k = key, answer = place === "talk", held = await idb<Sealed | undefined>("readonly", (s) => s.get(place)).catch(() => undefined), done = async () => { await idb("readwrite", (s) => s.delete(place)).catch(() => undefined); if (answer) set({ talk: false }); return true; };
  if (!held) return true;
  if (!k) return false;
  let all: Uint8Array<ArrayBuffer>;
  // Locked with a passcode that has changed since: nothing can open it any more.
  try { all = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: held.iv }, k, held.ct)); } catch { return done(); }
  if (answer) set({ talk: true });
  const n = new DataView(all.buffer).getUint16(0), about = JSON.parse(new TextDecoder().decode(all.subarray(2, 2 + n))) as Talk;
  const id = await upload(new Blob([all.subarray(2 + n)], { type: about.type }));
  if (!id || snap.phase !== "open" || key !== k) return false;
  if ("q" in about) act({ do: "answer", day: about.day, q: about.q, ...(about.follow ? { follow: about.follow } : {}), file: id, secs: about.secs });
  else act({ do: "talk", day: about.day, file: id, secs: about.secs, from: about.from, mine: about.mine, heard: about.heard });
  return done();
}

/* ---------- the red number on the icon ---------- */

const NO_BADGE = "life:nobadge";
export const canBadge = () => "setAppBadge" in navigator && "Notification" in window;
export const isBadged = () => canBadge() && Notification.permission === "granted" && !localStorage.getItem(NO_BADGE);
/** iPhones only allow it once he has said yes to notifications. It changes while the app is open and stays there after it is shut. */
export function badge(n: number) {
  if (!canBadge()) return;
  void (n && isBadged() ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => undefined);
}
export async function setBadged(on: boolean, n: number): Promise<boolean> {
  if (on) localStorage.removeItem(NO_BADGE); else localStorage.setItem(NO_BADGE, "1");
  if (on && Notification.permission !== "granted") await Notification.requestPermission();
  badge(n);
  return isBadged();
}

/* ---------- alerts ---------- */

/** Checks that alerts really work on this phone, and quietly mends them when he has said yes before. */
export async function mendAlerts(): Promise<"on" | "off" | "broken" | "missing"> {
  if (!("Notification" in window && "PushManager" in window && "serviceWorker" in navigator)) return "missing";
  if (Notification.permission !== "granted") return "off";
  try {
    const k = await ask<{ key: string }>({ want: "push-key" }), reg = await navigator.serviceWorker.ready;
    if (!k) return "broken";
    let sub = await reg.pushManager.getSubscription();
    const mine = sub?.options.applicationServerKey, same = mine && btoa(String.fromCharCode(...new Uint8Array(mine))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === k.key;
    if (sub && mine && !same) { await sub.unsubscribe(); sub = null; }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k.key });
    return (await ask({ want: "push", sub: sub.toJSON() })) ? "on" : "broken";
  } catch { return "broken"; }
}
/** Once the server is really there: send what is waiting on the phone, and make sure alerts still work. */
function settle() { void sendTalk(); void mendAlerts(); }

/** Things in Settings that only the server can answer. */
export async function ask<T>(body: Record<string, unknown>): Promise<T | null> {
  const r = await post("code", body).catch(() => null);
  return r?.ok ? ((await r.json()) as T) : null;
}
export async function askOld<T>(body: Record<string, unknown>): Promise<T | null> {
  const r = await post("old", body).catch(() => null);
  return r?.ok ? ((await r.json()) as T) : null;
}
export type Weather = { now: number; high: number; low: number; code: number; rain: string | null; up: string; down: string };
export async function weather(): Promise<Weather | null> {
  const r = await post("weather", {}).catch(() => null);
  return r?.ok ? ((await r.json()) as Weather) : null;
}
let told: Promise<Story | null> | null = null;
/** Today's article, asked for once each time the app is open. */
export const story = () => (told ??= post("news", {}).then(async (r) => (r.ok ? ((await r.json()) as Story) : null)).catch(() => null).then((s) => { if (!s) told = null; return s; }));
/** Sends one picture or recording. Returns its id, or null without signal. */
export async function upload(file: Blob): Promise<string | null> {
  if (!pass) await renew();
  const r = await fetch("/api/life/photo", { method: "POST", cache: "no-store", headers: { "Content-Type": file.type, ...(pass ? { "x-life": pass } : {}) }, body: file }).catch(() => null);
  return r?.ok ? ((await r.json()) as { id: string }).id : null;
}
const known = new Map<string, { url: string; until: number }>();
/** Addresses for pictures. They run out after ten minutes, so they are asked for again when needed. */
export async function links(ids: string[]): Promise<Record<string, string>> {
  const now = Date.now(), need = ids.filter((i) => (known.get(i)?.until ?? 0) < now);
  if (need.length) {
    // Opened from the copy on the phone because the signal was slow: there is no pass yet, so get one first.
    if (!pass) await renew();
    const r = pass ? await post("links", { ids: need }).catch(() => null) : null;
    if (r?.status === 401) pass = null;
    if (r?.ok) for (const [id, url] of Object.entries(((await r.json()) as { links: Record<string, string> }).links)) known.set(id, { url, until: now + 8 * 60_000 });
  }
  return Object.fromEntries(ids.flatMap((i) => (known.get(i) ? [[i, known.get(i)!.url]] : [])));
}
/** An address that didn't work: the next time it is asked for, it is a new one. */
export const forgetLink = (id: string) => void known.delete(id);
export const today = () => dayAt(Date.now());
