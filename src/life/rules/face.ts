import { addDays, daysBetween, mondayOf, type DayKey } from "./days.ts";
import { habitsOn, isLogged, isTicked } from "./habits.ts";
import type { DayBody, Tree } from "./types.ts";

/**
 * Face, body and posture. Never about how good-looking he is, and never muscle, fat, weight or size.
 *
 * Claude counts signs in one photo a week and the app works out a number from them, so the same photo always gets the
 * same one. He asked for hard numbers out of 10, so one clear sign costs a lot. Face is how tired it looks, posture is how
 * straight he stands, and body is what he did for it yesterday. None of them is a mark for his looks, and spots don't count.
 * The tired signs come from Sundelin and others (2013, ten people); a study of 181 people (Holding, 2019) didn't back
 * them up, so the face one is rough.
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

/** Hard on purpose: every sign costs, and the worst one costs again. */
function hard(s: Signs | undefined, keys: readonly (keyof Signs)[]): number | null {
  const v = keys.flatMap((k) => (typeof s?.[k] === "number" ? [s[k]!] : []));
  return v.length >= 3 ? round(10 - 4 * mean(v) - [0, 0.3, 1, 2][Math.max(...v)]) : null;
}
/** The habits that are about his body, by what they are called. */
const FOR_BODY = /gym|lift|goy|water|hydrat|fascia|mobility|stretch|\bsteps\b|red light|sleep|protein/i;
export type Mark = { what: "Face" | "Body" | "Posture"; score: number | null; missing: string };
/** Every morning, out of 10. Body is yesterday's. Face and posture come from his last marked week, and change on Mondays. */
export function morningMarks(tree: Tree, today: DayKey): Mark[] {
  const last = addDays(mondayOf(today), -1), before = addDays(today, -1);
  const newest = (keys: readonly (keyof Signs)[]) => Object.entries(tree.faces ?? {}).filter(([d]) => d <= last && daysBetween(d, today) <= 14).sort((a, b) => b[0].localeCompare(a[0])).map(([, f]) => hard(f.signs, keys)).find((n) => n !== null) ?? null;
  const list = habitsOn(tree, before).filter((h) => FOR_BODY.test(h.name)), did = list.filter((h) => isTicked(tree.days?.[before], h.id)).length;
  return [
    { what: "Face", score: newest(FACE_SIGNS), missing: "No photo" },
    { what: "Body", score: list.length && isLogged(tree.days?.[before]) ? Math.round((did / list.length) * 100) / 10 : null, missing: "Not logged" },
    { what: "Posture", score: newest(POSTURE_SIGNS), missing: "No photo" },
  ];
}

/** How long a night he needs, in minutes: eight and a half hours, for someone his age who trains. */
const NEEDS = 510;
/**
 * Last night, kept under the day he woke up: the minutes he slept, and a score for it. Never an older night. The score is
 * WHOOP's when there is one. Otherwise it is worked out the way WHOOP does it, from what Apple Health has: slept out of needed.
 */
export const lastNight = (tree: Tree, today: DayKey): { slept?: number; score?: number } => { const b = tree.days?.[today]?.body; return { slept: b?.slept, score: b?.sleepScore ?? (b?.slept ? Math.min(100, Math.round((b.slept / NEEDS) * 100)) : undefined) }; };
/** His newest resting heart rate from Apple Health, if there is one from the last week. */
export const restingHeart = (tree: Tree, today: DayKey): number | undefined => Array.from({ length: 7 }, (_, i) => tree.days?.[addDays(today, -i)]?.body?.heart).find((n) => n !== undefined);

/** The average of every day that has it. */
export function average(tree: Tree, key: "recovery" | "steps", today: DayKey): number | undefined {
  const v = Object.entries(tree.days ?? {}).filter(([k]) => k <= today).flatMap(([, d]) => { const n = (d.body as DayBody | undefined)?.[key]; return typeof n === "number" ? [n] : []; });
  return v.length ? mean(v) : undefined;
}
