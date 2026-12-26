import { addDays, type DayKey } from "./days.ts";
import { habitsOn, isLogged, isTicked, kindOf, progressOn } from "./habits.ts";
import { todosOn } from "./ops.ts";
import type { Tree } from "./types.ts";

/** Too little was put in to say anything fair about the day. */
export function isThin(tree: Tree, day: DayKey): boolean {
  const record = tree.days?.[day];
  if (!isLogged(record)) return true;
  if (record?.submitted) return false;
  return habitsOn(tree, day).filter((h) => isTicked(record, h.id)).length < 3;
}

/**
 * The app's own mark, for mornings Claude hasn't given one. An ordinary day lands around 6 or 7 and above 9.5 is rare.
 * Only counts what he actually put in: a tab he didn't use that day never pulls the mark down.
 */
export function roughScore(tree: Tree, day: DayKey, at: number): number | null {
  if (isThin(tree, day)) return null;
  const p = progressOn(tree, day, at);
  const d = tree.days?.[day];
  const parts: [number, number][] = [[6, p.total ? p.done / p.total : 0], [2, p.topDone ? 1 : 0]];
  const todos = todosOn(tree, day);
  if (todos.length) parts.push([1, todos.filter((t) => t.done).length / todos.length]);
  if (d?.body?.slept) parts.push([1, Math.max(0, Math.min(1, (d.body.slept - 300) / 180))]);
  if (Object.keys(d?.body?.exercise ?? {}).length) parts.push([0.5, 1]);
  const weight = parts.reduce((a, [w]) => a + w, 0);
  const f = parts.reduce((a, [w, v]) => a + w * v, 0) / weight;
  return Math.round(12 * f ** 1.6 * 100) / 100;
}

/** He finds an hour on a school day as much work as this many on a day off, so that is what it counts for. */
export const SCHOOL_HOUR = 2.35;
export function studyCounted(tree: Tree, day: DayKey): number {
  const r = tree.ratings?.[day];
  return (r?.study ?? 0) * ((r?.school ?? kindOf(tree, day) === "school") ? SCHOOL_HOUR : 1);
}

/** The number for the morning, or null when there isn't one to show. */
export function morningScore(tree: Tree, today: DayKey, at: number): number | null {
  const day = addDays(today, -1);
  const claude = tree.ratings?.[day];
  // He put more in after Claude looked: the mark no longer fits the day.
  if (typeof claude?.score === "number" && !isThin(tree, day) && !((tree.days?.[day]?.submitted ?? 0) > claude.at)) return claude.score;
  return roughScore(tree, day, at);
}
