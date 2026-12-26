/** Each tick plays the next note up, so finishing all fifteen finishes the tune. Quiet when the phone is on silent. */
const KEY = "life:quiet";
let ctx: AudioContext | null = null;
export const isQuiet = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
export const setQuiet = (q: boolean) => { try { localStorage.setItem(KEY, q ? "1" : "0"); } catch { /* stays as it was */ } };
const SCALE = [0, 2, 4, 7, 9];
const freq = (n: number) => 261.63 * 2 ** ((SCALE[n % 5] + 12 * Math.floor(n / 5)) / 12);

function note(f: number, at: number, gain: number, long: number) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  for (const [m, g, d] of [[1, 1, long], [3.93, 0.22, 0.06]]) {
    const o = ctx.createOscillator(), a = ctx.createGain();
    o.frequency.value = f * m;
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(gain * g, t + 0.004);
    a.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(a).connect(ctx.destination);
    o.start(t);
    o.stop(t + d + 0.05);
  }
}
/** `n` is how many are done now, `all` whether that is every one. */
export function chime(n: number, all = false) {
  if (isQuiet()) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    note(freq(Math.max(0, n - 1)), 0, 0.16, 0.5);
    if (all) [0, 2, 4, 5, 7, 9].forEach((k, i) => note(freq(k + 5), 0.16 + i * 0.09, 0.13, 1.4));
  } catch { /* no sound here */ }
}
/** A hit on the kill list, lower each time. The last one is the heavy one. */
export function thud(n: number, last = false) {
  if (isQuiet()) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const t = ctx.currentTime, o = ctx.createOscillator(), a = ctx.createGain(), long = last ? 1.1 : 0.2;
    o.type = last ? "sawtooth" : "sine";
    o.frequency.setValueAtTime(last ? 130 : 190 - n * 18, t);
    o.frequency.exponentialRampToValueAtTime(last ? 28 : 55, t + long * 0.8);
    a.gain.setValueAtTime(last ? 0.5 : 0.4, t);
    a.gain.exponentialRampToValueAtTime(0.0001, t + long);
    const soft = ctx.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = last ? 420 : 900;
    o.connect(soft).connect(a).connect(ctx.destination);
    o.start(t);
    o.stop(t + long + 0.05);
  } catch { /* no sound here */ }
}
