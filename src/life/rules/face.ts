import { addDays, daysBetween, mondayOf, type DayKey } from "./days.ts";
import type { DayBody, Tree } from "./types.ts";

/**
 * Face, body and posture. Never about how good-looking he is, and never muscle, fat, weight or size.
 *
 * Claude counts signs in one photo a week and the app works out a number from them, so the same photo always gets the
 * same one. He never sees the number: one photo is too rough for that. He sees the week against his own usual, in words.
 * The tired signs come from Sundelin and others (2013, ten people); a study of 181 people (Holding, 2019) didn't back
 * them up, so they are only good for "more or less than usual".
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

/** Marked once a week, on the newest photo of the week that ends on a Sunday, and kept under that Sunday. */
export const weekOf = (day: DayKey): DayKey => addDays(mondayOf(day), 6);
/** The week Claude can still mark: the last one that has ended, for three days after. Its newest photo, face or standing. */
export function weekPhoto(tree: Tree, today: DayKey, which: "face" | "body"): { sunday: DayKey; day?: DayKey; id?: string } | null {
  const sunday = addDays(mondayOf(today), -1);
  if (daysBetween(sunday, today) > 3) return null;
  for (let day = sunday, i = 0; i < 7; day = addDays(day, -1), i++) { const p = tree.days?.[day]?.photos, f = p?.[which] ?? p?.[`${which}-front`]; if (f) return { sunday, day, id: f.id }; }
  return { sunday };
}

const SAYS = { face: ["More tired than usual", "More rested than usual"], body: ["More tense than usual", "Looser than usual"], posture: ["Less straight than usual", "Straighter than usual"] } as const;
export type Words = { what: "Face" | "Body" | "Posture"; say: string };
/** On a Monday morning, last week against his own usual, in words. Nothing until there are two weeks to compare it with. */
export function weekWords(tree: Tree, today: DayKey): Words[] {
  const sunday = addDays(today, -1), it = tree.faces?.[sunday];
  if (mondayOf(today) !== today || !it) return [];
  const before = Object.entries(tree.faces ?? {}).filter(([d]) => d < sunday).sort((a, b) => a[0].localeCompare(b[0])).slice(-8).map(([, f]) => f);
  return (["face", "body", "posture"] as const).flatMap((k): Words[] => {
    const now = it[k], old = before.flatMap((f) => (typeof f[k] === "number" ? [f[k]!] : []));
    if (now === undefined) return [];
    const what = (k[0].toUpperCase() + k.slice(1)) as Words["what"];
    if (old.length < 2) return [{ what, say: "Learning your usual" }];
    const off = now - mean(old);
    return [{ what, say: Math.abs(off) < 0.8 ? "Same as usual" : SAYS[k][off > 0 ? 1 : 0] }];
  });
}

/** This week's sleep, and when he usually falls asleep: the middle of the last four weeks, and how far a normal night is from it. */
export function sleepNow(tree: Tree, today: DayKey): { slept?: number; bed?: number; moves?: number } {
  const last = (n: number, k: "slept" | "bed") => Array.from({ length: n }, (_, i) => tree.days?.[addDays(today, -i)]?.body?.[k]).filter((v): v is number => typeof v === "number");
  const slept = last(7, "slept"), beds = last(28, "bed").sort((a, b) => a - b), bed = beds.length ? beds[Math.floor(beds.length / 2)] : undefined;
  return { ...(slept.length ? { slept: mean(slept) } : {}), ...(bed !== undefined && beds.length > 2 ? { bed, moves: Math.round(mean(beds.map((b) => Math.abs(b - bed))) / 5) * 5 } : {}) };
}

/** The average of every day that has it. */
export function average(tree: Tree, key: "recovery" | "steps", today: DayKey): number | undefined {
  const v = Object.entries(tree.days ?? {}).filter(([k]) => k <= today).flatMap(([, d]) => { const n = (d.body as DayBody | undefined)?.[key]; return typeof n === "number" ? [n] : []; });
  return v.length ? mean(v) : undefined;
}
