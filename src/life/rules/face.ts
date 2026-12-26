import type { DayKey } from "./days.ts";
import type { Tree } from "./types.ts";

/**
 * Sleep, energy and skin out of 10, worked out from signs Claude counts in the day's face photo, so the same face always
 * gets the same number. Never how good-looking he is.
 *
 * The tired signs are the ones people showed after a night without sleep (Sundelin and others, 2013, pubmed 23997369).
 * A later study couldn't confirm that a photo gives sleep away, so when the hours he slept are known they count for most.
 * Skin uses the five steps doctors grade spots with (0 clear to 4 severe), less a little for redness.
 */
export const SIGNS = ["eyelids", "red_eyes", "puffy_eyes", "dark_circles", "pale", "mouth_down"] as const;
export type Sign = (typeof SIGNS)[number];
/** 0 not there, 1 slight, 2 clear, 3 strong. Left out when the photo doesn't show it. */
export type Signs = Partial<Record<Sign, number>> & { spots?: number; redness?: number };
export type Marks = { sleep?: number; energy?: number; skin?: number };

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const round = (n: number) => Math.round(Math.max(1, Math.min(10, n)) * 10) / 10;
const SKIN = [10, 8.5, 6, 3.5, 1];
/** Eight to ten hours is what an 18-year-old is told to get. Each hour short costs two and a quarter. */
const hoursMark = (mins: number) => Math.max(1, Math.min(10, 10 - 2.25 * Math.max(0, 8 - mins / 60)));

export function faceMarks(s: Signs, slept?: number): Marks {
  const calm = (keys: Sign[], least: number) => { const v = keys.flatMap((k) => (typeof s[k] === "number" ? [s[k]!] : [])); return v.length >= least ? 10 - 3 * mean(v) : undefined; };
  const rested = calm(["eyelids", "red_eyes", "puffy_eyes", "dark_circles"], 3), awake = calm(["eyelids", "pale", "mouth_down"], 2), h = slept ? hoursMark(slept) : undefined;
  const mix = (photo: number | undefined, share: number) => (h === undefined ? photo : photo === undefined ? h : h * share + photo * (1 - share));
  const sleep = mix(rested, 0.7), energy = awake === undefined ? undefined : mix(awake, 0.4), skin = typeof s.spots === "number" ? SKIN[s.spots] - 0.5 * (s.redness ?? 0) : undefined;
  return { ...(sleep !== undefined ? { sleep: round(sleep) } : {}), ...(energy !== undefined ? { energy: round(energy) } : {}), ...(skin !== undefined ? { skin: round(skin) } : {}) };
}

/** The average of every day there is. */
export function faceAverage(tree: Tree, today: DayKey): Marks {
  const all = Object.entries(tree.faces ?? {}).filter(([d]) => d <= today).map(([, f]) => f);
  return Object.fromEntries((["sleep", "energy", "skin"] as const).flatMap((k) => { const v = all.flatMap((f) => (typeof f[k] === "number" ? [f[k]!] : [])); return v.length ? [[k, Math.round(mean(v) * 10) / 10]] : []; }));
}

export const faceMarksOn = (tree: Tree, day: DayKey): Marks | null => { const f = tree.faces?.[day]; return f && (f.sleep ?? f.energy ?? f.skin) !== undefined ? f : null; };
