/** Turning talking into words with the phone's own speech recognition: free, and nothing is recorded or kept. */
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
