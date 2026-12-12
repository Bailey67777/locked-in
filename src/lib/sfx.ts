/**
 * The sounds of the book: real recordings (public/sounds, all public domain). Pages and leather from Kenney's RPG
 * audio; the pen from Wikimedia Commons ("Writing with inkpen" for the running loop, "Writing-pen-paper-various
 * marks and lines" for single strokes). One-offs are pitched so no two turns sound quite the same.
 * Every call must come from a tap or a key press (the browser only lets audio start then).
 */
import { audio } from "./sounds";

const NAMES = [
  "flip1",
  "flip2",
  "flip3",
  "close",
  "land",
  "leather",
  "creak",
  "cloth",
  "click",
  "writing",
  "tick",
  "strike",
] as const;
type Name = (typeof NAMES)[number];

let on = true;
/** Follows the Sounds switch in Settings. */
export function setSfxOn(v: boolean) {
  on = v;
}

const files = new Map<Name, Promise<ArrayBuffer>>();
const buffers = new Map<Name, AudioBuffer>();
const decoding = new Map<Name, Promise<AudioBuffer | null>>();

function fetched(name: Name) {
  let f = files.get(name);
  if (!f) {
    f = fetch(`/sounds/${name}.mp3`).then((r) => {
      if (!r.ok) throw new Error(name);
      return r.arrayBuffer();
    });
    // a failed fetch is tried again next time
    f.catch(() => files.delete(name));
    files.set(name, f);
  }
  return f;
}

/** Fetch the recordings ahead of time, so the first tap isn't silent. */
export function loadSfx() {
  for (const n of NAMES) fetched(n).catch(() => undefined);
}

function decoded(c: AudioContext, name: Name): Promise<AudioBuffer | null> {
  let d = decoding.get(name);
  if (!d) {
    d = fetched(name)
      .then((raw) => c.decodeAudioData(raw.slice(0)))
      .then((b) => {
        buffers.set(name, b);
        return b;
      })
      .catch(() => {
        decoding.delete(name);
        return null;
      });
    decoding.set(name, d);
  }
  return d;
}

let room: { input: GainNode } | null = null;
/** Everything goes through one bus with a little compression, so layers sit together. */
function bus(c: AudioContext) {
  if (!room) {
    const input = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.attack.value = 0.004;
    input.gain.value = 0.9;
    input.connect(comp).connect(c.destination);
    room = { input };
  }
  return room.input;
}

type Opts = {
  gain?: number;
  at?: number;
  from?: number;
  dur?: number;
  rate?: number;
  /** low-pass, to soften */
  tone?: number;
};

const vary = (by: number) => 1 + (Math.random() * 2 - 1) * by;

function play(name: Name, o: Opts = {}) {
  if (!on) return;
  const c = audio();
  if (!c) return;
  const asked = c.currentTime;
  const start = (buf: AudioBuffer) => {
    // decoding took so long that the moment has passed
    if (c.currentTime - asked > 0.4) return;
    const src = c.createBufferSource();
    const g = c.createGain();
    src.buffer = buf;
    src.playbackRate.value = (o.rate ?? 1) * vary(0.035);
    const t = Math.max(c.currentTime, asked + (o.at ?? 0));
    const from = Math.min(o.from ?? 0, Math.max(0, buf.duration - 0.05));
    const dur = Math.min(o.dur ?? buf.duration - from, buf.duration - from);
    const peak = o.gain ?? 0.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.setValueAtTime(peak, t + Math.max(0.013, dur - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.03, dur));
    let out: AudioNode = src;
    if (o.tone) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.tone;
      out = out.connect(f);
    }
    out.connect(g).connect(bus(c));
    src.start(t, from, dur + 0.02);
  };
  const ready = buffers.get(name);
  if (ready) start(ready);
  else decoded(c, name).then((b) => b && start(b));
}

const any = <T>(list: readonly T[]) =>
  list[Math.floor(Math.random() * list.length)];

/**
 * The pen on the paper while he types: the recording plays on, unbroken, from somewhere in the middle, and lifts
 * off a moment after the last key. (Cutting it into a blip per key sounded like a machine.)
 */
let pen: { src: AudioBufferSourceNode; gain: GainNode; up: number } | null = null;
function scribble(level: number) {
  if (!on) return;
  const c = audio();
  if (!c) return;
  const buf = buffers.get("writing");
  if (!buf) {
    void decoded(c, "writing");
    return;
  }
  if (!pen) {
    const src = c.createBufferSource();
    const gain = c.createGain();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = 0.05;
    src.loopEnd = buf.duration - 0.05;
    gain.gain.value = 0.0001;
    src.connect(gain).connect(bus(c));
    src.start(0, Math.random() * (buf.duration - 1));
    pen = { src, gain, up: 0 };
  }
  pen.gain.gain.cancelScheduledValues(c.currentTime);
  pen.gain.gain.setTargetAtTime(level, c.currentTime, 0.025);
  window.clearTimeout(pen.up);
  pen.up = window.setTimeout(() => {
    if (!pen) return;
    const { src, gain } = pen;
    pen = null;
    gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.06);
    src.stop(c.currentTime + 0.4);
  }, 320);
}

export const sfx = {
  /** The cover: leather taken in the hand, the first leaves, and the board landing softly on the grass. */
  open() {
    play("leather", { gain: 0.75 });
    play("creak", { at: 0.1, gain: 0.05, rate: 0.8, tone: 1400 });
    play("cloth", { at: 0.25, gain: 0.3, rate: 0.75 });
    play("flip1", { at: 0.45, gain: 0.6 });
    play("flip3", { at: 0.62, gain: 0.3, rate: 0.85 });
    play("land", { at: 1.02, gain: 0.4, tone: 1800, rate: 0.8 });
  },
  /** Shutting it, timed to the swing: the board lifts, the leaves settle, then one deep, padded thud. */
  shut() {
    play("leather", { gain: 0.45, rate: 0.9 });
    play("flip2", { at: 0.18, gain: 0.45 });
    play("flip3", { at: 0.34, gain: 0.3, rate: 0.8 });
    play("cloth", { at: 0.55, gain: 0.3, rate: 0.7 });
    play("close", { at: 0.98, gain: 0.9, rate: 0.68, tone: 2200 });
    play("land", { at: 1.0, gain: 0.75, rate: 0.6, tone: 900 });
    play("cloth", { at: 1.06, gain: 0.14, rate: 0.9, dur: 0.25 });
  },
  /** A leaf going over. */
  flip() {
    play(any(["flip1", "flip2", "flip3"] as const), { gain: 0.7 });
    play("cloth", { gain: 0.09, rate: 1.4, dur: 0.3 });
  },
  /** A box ticked: the two strokes of a tick. */
  tick() {
    play("tick", { gain: 0.7 });
  },
  /** Unticked, or rubbed out. */
  untick() {
    play("strike", { gain: 0.35, rate: 0.85 });
  },
  /** Something struck off the list: one long line, then the page tapped. */
  strike() {
    play("strike", { gain: 0.8 });
    play("cloth", { at: 0.3, gain: 0.1, rate: 1.6, dur: 0.16 });
  },
  /** While typing: the pen follows the words. */
  write() {
    scribble(0.75);
  },
  /** While deleting, more lightly. */
  rub() {
    scribble(0.35);
  },
  /** A button or a day on the calendar. */
  tap() {
    play("click", { gain: 0.22, rate: 1.25, tone: 4200 });
    play("cloth", { gain: 0.07, rate: 1.8, dur: 0.12 });
  },
};
