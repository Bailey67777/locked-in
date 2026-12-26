import { addDays, type DayKey } from "./days.ts";
import { habitsOn, isTicked } from "./habits.ts";
import { iconFor } from "./icons.ts";
import type { DayBody, Tree } from "./types.ts";

/**
 * Face, body and posture out of 10, for the morning. None of them is about how good-looking he is.
 *
 * Face and posture are worked out from signs Claude counts in the day's photos, so the same photo always gets the same
 * number. The tired signs are the ones people showed after a night without sleep (Sundelin and others, 2013, pubmed
 * 23997369); skin uses the five steps doctors grade spots with. Posture is what a front-on photo can show.
 * Body needs the standing photo too: half is how he is holding himself in it, half is how well he looked after it that
 * day. It never counts muscle, fat, weight or size.
 */
export const FACE_SIGNS = ["eyelids", "red_eyes", "puffy_eyes", "dark_circles", "pale", "mouth_down"] as const;
export const POSTURE_SIGNS = ["head_tilt", "head_forward", "shoulders_uneven", "shoulders_rounded", "hips_uneven", "leaning"] as const;
export const BODY_SIGNS = ["slumped", "shoulders_raised", "stiff", "worn_out"] as const;
/** 0 not there, 1 slight, 2 clear, 3 strong. Left out when the photo doesn't show it. */
export type Signs = Partial<Record<(typeof FACE_SIGNS)[number] | (typeof POSTURE_SIGNS)[number] | (typeof BODY_SIGNS)[number] | "spots" | "redness", number>>;

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const round = (n: number) => Math.round(Math.max(1, Math.min(10, n)) * 10) / 10;
const calm = (s: Signs, keys: readonly (keyof Signs)[]) => { const v = keys.flatMap((k) => (typeof s[k] === "number" ? [s[k]!] : [])); return v.length >= 3 ? 10 - 3 * mean(v) : undefined; };
const SKIN = [10, 8.5, 6, 3.5, 1];

export function faceMark(s: Signs): number | undefined {
  const rested = calm(s, FACE_SIGNS), skin = typeof s.spots === "number" ? SKIN[s.spots] - 0.5 * (s.redness ?? 0) : undefined;
  const both = [rested, skin].filter((n): n is number => n !== undefined);
  return both.length ? round(mean(both)) : undefined;
}
export const postureMark = (s: Signs): number | undefined => { const n = calm(s, POSTURE_SIGNS); return n === undefined ? undefined : round(n); };

export const holdMark = (s: Signs): number | undefined => { const n = calm(s, BODY_SIGNS); return n === undefined ? undefined : round(n); };

/** Lifting, moving, water and food from what he ticked, with sleep and steps when they are known. */
export function careMark(tree: Tree, day: DayKey): number | undefined {
  const d = tree.days?.[day], habits = habitsOn(tree, day), parts: [number, number][] = [];
  if (!habits.some((h) => isTicked(d, h.id))) return undefined;
  for (const [icon, weight] of [["weights", 3], ["run", 2], ["water", 1.5], ["burger", 1.5]] as const) {
    const h = habits.find((x) => iconFor(x) === icon);
    if (h) parts.push([weight, isTicked(d, h.id) || (icon === "weights" && Object.keys(d?.body?.exercise ?? {}).length > 0) ? 1 : 0]);
  }
  if (d?.body?.slept) parts.push([2, Math.max(0, Math.min(1, (d.body.slept - 240) / 240))]);
  if (d?.body?.steps) parts.push([1, Math.min(1, d.body.steps / 10_000)]);
  const all = parts.reduce((n, [w]) => n + w, 0);
  return all ? round(1 + (9 * parts.reduce((n, [w, v]) => n + w * v, 0)) / all) : undefined;
}

export type Three = { face?: number; body?: number; posture?: number };
/** The three numbers for the morning after a day. */
export const threeFor = (tree: Tree, today: DayKey): Three => { const day = addDays(today, -1), f = tree.faces?.[day]; const care = careMark(tree, day), body = f?.body === undefined ? undefined : round(care === undefined ? f.body : mean([f.body, care])); return { face: f?.face, body, posture: f?.posture }; };

/** The average of every day that has it. */
export function average(tree: Tree, key: "slept" | "recovery" | "steps", today: DayKey): number | undefined {
  const v = Object.entries(tree.days ?? {}).filter(([k]) => k <= today).flatMap(([, d]) => { const n = (d.body as DayBody | undefined)?.[key]; return typeof n === "number" ? [n] : []; });
  return v.length ? mean(v) : undefined;
}
