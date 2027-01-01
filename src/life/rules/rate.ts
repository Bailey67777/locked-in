import { addDays, autoAt, type DayKey } from "./days.ts";
import { habitsOn, isLogged, isTicked, progressOn, talksOf } from "./habits.ts";
import { SUBJECTS, type Tree } from "./types.ts";

/** Too little was put in to say anything fair about the day. */
export function isThin(tree: Tree, day: DayKey): boolean {
  const record = tree.days?.[day];
  if (!isLogged(record)) return true;
  if (record?.submitted || record?.journal?.trim() || talksOf(record, false).length) return false;
  return habitsOn(tree, day).filter((h) => isTicked(record, h.id)).length < 3;
}

/** From ten at night a day with enough in it submits itself, as if he had done it at ten. Null when it has nothing to do. */
export const submitsItself = (tree: Tree, day: DayKey, now: number): number | null => (now >= autoAt(day) && !tree.days?.[day]?.submitted && !isThin(tree, day) ? autoAt(day) : null);

/**
 * The app's own mark, for mornings Claude hasn't given one. Out of 10: an ordinary day lands around 5 or 6 and above 8.5 is rare.
 * Only counts what he actually put in: a tab he didn't use that day never pulls the mark down.
 */
export function roughScore(tree: Tree, day: DayKey, at: number): number | null {
  if (isThin(tree, day)) return null;
  const p = progressOn(tree, day, at);
  const d = tree.days?.[day];
  const parts: [number, number][] = [[7, p.share], [2, p.topDone ? 1 : 0]];
  if (d?.body?.slept) parts.push([1, Math.max(0, Math.min(1, (d.body.slept - 300) / 180))]);
  if (Object.keys(d?.body?.exercise ?? {}).length) parts.push([0.5, 1]);
  const weight = parts.reduce((a, [w]) => a + w, 0);
  const f = parts.reduce((a, [w, v]) => a + w * v, 0) / weight;
  return Math.round(10 * f ** 1.6 * 100) / 100;
}

/** Claude's guess at the hours he studied, one number for each subject, then whatever wasn't for any of them. */
export function studied(tree: Tree, day: DayKey): number[] {
  const r = tree.ratings?.[day], by = SUBJECTS.map((s) => r?.by?.[s.id] ?? 0);
  return [...by, Math.max(0, (r?.study ?? 0) - by.reduce((a, b) => a + b, 0))];
}

/** The number for the morning, or null when there isn't one to show. */
export function morningScore(tree: Tree, today: DayKey, at: number): number | null {
  const day = addDays(today, -1);
  const claude = tree.ratings?.[day];
  // He put more in after Claude looked: the mark no longer fits the day.
  if (typeof claude?.score === "number" && !isThin(tree, day) && !((tree.days?.[day]?.submitted ?? 0) > claude.at)) return claude.score;
  return roughScore(tree, day, at);
}
