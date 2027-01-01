/** Turning talking into words with the phone's own speech recognition: free. And keeping the sound itself, so he can play it back. */
type Result = { isFinal: boolean; 0: { transcript: string } };
type Rec = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((e: { results: ArrayLike<Result> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null; onspeechstart: (() => void) | null; start(): void; stop(): void; abort(): void };
const Ctor = () => { const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };
export const canTalk = () => typeof window !== "undefined" && Boolean(Ctor());

/**
 * Starts listening. `onText` gets everything heard so far each time. Some iPhones stop hearing after the first go and
 * say nothing about it, so if there is silence for a while `onDeaf` is called and the keyboard's microphone takes over.
 */
export function listen(onText: (t: string) => void, onEnd: () => void, onDeaf: () => void): () => void {
  const C = Ctor();
  if (!C) { onDeaf(); return () => undefined; }
  const r = new C();
  let heard = false, over = false;
  const finish = (deaf: boolean) => { if (over) return; over = true; clearTimeout(watch); r.onresult = r.onerror = r.onend = r.onspeechstart = null; if (deaf) { try { r.abort(); } catch { /* already gone */ } onDeaf(); } else onEnd(); };
  const watch = window.setTimeout(() => !heard && finish(true), 9000);
  r.lang = "en-GB";
  r.continuous = true;
  r.interimResults = true;
  r.onspeechstart = () => { heard = true; };
  r.onresult = (e) => { heard = true; onText(Array.from(e.results, (x) => x[0].transcript.trim()).filter(Boolean).join(" ")); };
  r.onerror = (e) => finish(!heard || /not-allowed|capture/.test(e.error));
  r.onend = () => finish(!heard);
  try { r.start(); } catch { finish(true); }
  return () => { if (over) return; if (!heard) { over = true; clearTimeout(watch); try { r.abort(); } catch { /* gone */ } onEnd(); return; } try { r.stop(); } catch { /* gone */ } window.setTimeout(() => finish(false), 1200); };
}

/**
 * iPhones, and Safari everywhere, switch a recording to silence the moment speech recognition starts (WebKit bug 321436), so there
 * it is one or the other. He asked to hear himself again, so the sound wins, and Claude writes his part down overnight.
 */
export const canDoBoth = () => canTalk() && !("GestureEvent" in window);

/** The server takes three megabytes at a time. A long talk is kept as a few recordings in a row. */
const FULL = 2_400_000;
export type Taped = { blob: Blob; secs: number; from: number; mine: boolean };
export type Tape = { /** From this moment it is a new recording, for him or for Claude. */ turn: (mine: boolean) => void; stop: () => void };
/** Records until it is stopped. Null when the microphone is off. `onKept` gets each recording, and `onEnd` comes when the phone takes the microphone away. */
export async function tape(mine: boolean, onKept: (t: Taped) => void, onEnd: () => void): Promise<Tape | null> {
  if (typeof MediaRecorder === "undefined") return null;
  const stream = await navigator.mediaDevices?.getUserMedia({ audio: true }).catch(() => null);
  if (!stream) return null;
  const type = ["audio/mp4", "audio/webm"].find((x) => MediaRecorder.isTypeSupported(x));
  const awake = navigator.wakeLock?.request("screen").catch(() => null);
  let live = true, whose = mine, now: MediaRecorder;
  const over = () => { stream.getTracks().forEach((x) => x.stop()); void awake?.then((a) => a?.release()).catch(() => undefined); };
  const begin = () => {
    const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 }), parts: Blob[] = [], from = Date.now(), his = whose;
    let size = 0;
    r.ondataavailable = (e) => { parts.push(e.data); size += e.data.size; if (live && r === now && r.state === "recording" && size > FULL) { r.stop(); begin(); } };
    r.onstop = () => {
      onKept({ blob: new Blob(parts, { type: r.mimeType.split(";")[0] }), secs: (Date.now() - from) / 1000, from, mine: his });
      if (r !== now) return;
      over();
      if (live) { live = false; onEnd(); }
    };
    now = r;
    r.start(1000);
  };
  try { begin(); } catch { over(); return null; }
  return {
    turn: (to) => { if (!live || to === whose) return; whose = to; const was = now; was.stop(); begin(); },
    stop: () => { if (!live) return; live = false; if (now.state !== "inactive") now.stop(); else over(); },
  };
}
