import { addDays, dateAt } from "./days.ts";
import { sunTimes } from "./sun.ts";
import { BRISTOL, type Place } from "./types.ts";

/**
 * The four looks, and everything between them. The colours follow the real sun: each scene below is pinned to a
 * number of minutes before or after sunrise or sunset, and the page sits wherever the clock is between two of them.
 * Writing flips between dark and light in one step, never through grey, so it can be read at any minute of the day.
 */
export type LookName = "sunrise" | "day" | "sunset" | "night";
export type LookChoice = LookName | "auto";

type Scene = {
  /** The page from top to bottom. The first one also colours the iPhone's status bar. */
  sky: [string, string, string];
  ink: string;
  mute: string;
  card: string;
  /** Lines between rows, and the empty part of the rings. */
  line: string;
  track: string;
  /** The empty tick. */
  ring: string;
  dark: boolean;
};

const DAY: Scene = { sky: ["#eef1f6", "#eef1f6", "#eef1f6"], ink: "#0a0f1c", mute: "#5b6579", card: "#ffffff", line: "#eceff5", track: "#dbe0ea", ring: "#aab4c6", dark: false };
const SUNRISE: Scene = { sky: ["#cfd6ff", "#ffdcd9", "#ffe9d6"], ink: "#17122c", mute: "#5d5170", card: "#fffaf8", line: "#f4e9ea", track: "#e6d3da", ring: "#bba9bd", dark: false };
const DAWN: Scene = { sky: ["#141a45", "#3a2f6b", "#643c68"], ink: "#ffffff", mute: "#d3c9e6", card: "#2a2558", line: "#3b3470", track: "#4a4280", ring: "#8f84bd", dark: true };
const GOLD: Scene = { sky: ["#dfe7fb", "#ffeccb", "#ffdfb4"], ink: "#1c1508", mute: "#645741", card: "#fffcf5", line: "#f3ead9", track: "#ead9bb", ring: "#bfae8c", dark: false };
const SUNSET: Scene = { sky: ["#1a1546", "#51225f", "#8f3a55"], ink: "#ffffff", mute: "#e8cfe0", card: "#33194f", line: "#4a2a68", track: "#5c3a75", ring: "#a184b4", dark: true };
const DUSK: Scene = { sky: ["#0d1030", "#241a4c", "#432650"], ink: "#f6f3ff", mute: "#bfb6d8", card: "#1b173f", line: "#2c2655", track: "#383063", ring: "#776da3", dark: true };
const NIGHT: Scene = { sky: ["#060b18", "#060b18", "#0a1226"], ink: "#eef3ff", mute: "#8d9ab8", card: "#0e1528", line: "#1a2440", track: "#1f2b49", ring: "#46567e", dark: true };

export const LOOKS: Record<LookName, Scene> = { sunrise: SUNRISE, day: DAY, sunset: SUNSET, night: NIGHT };

const MORNING: [number, Scene][] = [[-80, NIGHT], [-35, DAWN], [-5, SUNRISE], [35, SUNRISE], [95, DAY]];
const EVENING: [number, Scene][] = [[-100, DAY], [-40, GOLD], [-8, SUNSET], [22, SUNSET], [50, DUSK], [85, NIGHT]];

const toLab = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const toHex = ([L, a, b]: number[]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return "#" + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((c) => Math.round(255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))).toString(16).padStart(2, "0")).join("");
};
const mix = (a: string, b: string, t: number) => { const x = toLab(a), y = toLab(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };

function between(a: Scene, b: Scene, t: number): Scene {
  if (a.dark !== b.dark) return t < 0.5 ? a : b;
  const m = (k: "ink" | "mute" | "card" | "line" | "track" | "ring") => mix(a[k], b[k], t);
  return { sky: [0, 1, 2].map((i) => mix(a.sky[i], b.sky[i], t)) as Scene["sky"], ink: m("ink"), mute: m("mute"), card: m("card"), line: m("line"), track: m("track"), ring: m("ring"), dark: a.dark };
}

function along(scenes: [number, Scene][], min: number): Scene {
  if (min <= scenes[0][0]) return scenes[0][1];
  for (let i = 1; i < scenes.length; i++) {
    const [to, b] = scenes[i];
    const [from, a] = scenes[i - 1];
    if (min <= to) return between(a, b, (min - from) / (to - from));
  }
  return scenes[scenes.length - 1][1];
}

export type Sky = { scene: Scene; name: LookName; /** 0 at sunrise, 1 at sunset. Outside that it is night. */ sun: number | null; /** 0 at sunset, 1 at the next sunrise. */ night: number | null };

export function skyAt(ms: number, place: Place = BRISTOL, choice: LookChoice = "auto"): Sky {
  const date = dateAt(ms);
  const t = sunTimes(date, place.lat, place.lon) ?? sunTimes(date, BRISTOL.lat, BRISTOL.lon)!;
  const up = ms >= t.rise && ms <= t.set;
  const min = (from: number) => (ms - from) / 60_000;
  const middle = (t.rise + t.set) / 2;
  let night: number | null = null;
  if (!up) {
    const start = ms < t.rise ? sunTimes(addDays(date, -1), place.lat, place.lon)?.set ?? t.set - 86_400_000 : t.set;
    const end = ms < t.rise ? t.rise : sunTimes(addDays(date, 1), place.lat, place.lon)?.rise ?? t.rise + 86_400_000;
    night = (ms - start) / (end - start);
  }
  const auto = ms < middle ? along(MORNING, min(t.rise)) : along(EVENING, min(t.set));
  const r = min(t.rise), s = min(t.set);
  const natural: LookName = r > -20 && r < 65 ? "sunrise" : s > -24 && s < 36 ? "sunset" : r >= 65 && s <= -24 ? "day" : "night";
  const name = choice === "auto" ? natural : choice;
  return { scene: choice === "auto" ? auto : LOOKS[choice], name, sun: up ? (ms - t.rise) / (t.set - t.rise) : null, night };
}

/** The scene as CSS variables. */
export function lookVars(scene: Scene): Record<string, string> {
  return { "--sky0": scene.sky[0], "--sky1": scene.sky[1], "--sky2": scene.sky[2], "--ink": scene.ink, "--mute": scene.mute, "--card": scene.card, "--line": scene.line, "--track": scene.track, "--ring": scene.ring };
}

/** The calendar: white for nothing, up to neon for all of them. The same in every look. */
export const RAMP = ["#ffffff", "#e6ffe0", "#c0ffb3", "#97ff82", "#6cff4e", "#39ff14"];
