import { START, addDays, dayAt, isOpen, isWeekend, type DayKey } from "./days.ts";
import type { Day, DayKind, Habit, HabitList, Tree } from "./types.ts";

export const MAX_HABITS = 10;
export const MAX_NAME = 60;

const lists = (tree: Tree): HabitList[] => Object.values(tree.habits ?? {}).sort((a, b) => a.from.localeCompare(b.from));

/** The habits that count on a day. The first one is the top habit. */
export function habitsOn(tree: Tree, day: DayKey): Habit[] {
  const own = tree.days?.[day]?.list;
  if (own?.length) return own;
  let found: Habit[] = [];
  for (const l of lists(tree)) if (l.from <= day) found = l.list ?? [];
  return found;
}

/** The newest list, whenever it starts. This is the one he edits. */
export const latestHabits = (tree: Tree): Habit[] => lists(tree).at(-1)?.list ?? [];

/** He can change his habits freely until the year starts, and after that only on the 1st. Setting them up the first time is always fine. */
export function canChangeHabits(tree: Tree, at: number): boolean {
  const today = dayAt(at);
  return !latestHabits(tree).length || today < START || today.endsWith("-01");
}
/** The next day the habits open up. */
export function nextChange(at: number): DayKey {
  let d = addDays(dayAt(at), 1);
  while (!d.endsWith("-01")) d = addDays(d, 1);
  return d;
}

export const isTicked = (day: Day | undefined, habit: string) => (day?.ticks?.[habit] ?? 0) > 0;

/** Did he put anything in at all? A day with nothing stays white, and is never called 0%. */
export function isLogged(day: Day | undefined): boolean {
  if (!day) return false;
  return Boolean(day.submitted) || Boolean(day.journal?.trim()) || Object.values(day.ticks ?? {}).some((t) => t > 0);
}

/**
 * How a day looks on the calendar.
 *   ahead    hasn't happened yet
 *   open     still being lived (or yesterday, before midday)
 *   blank    over, and he didn't log it: left white, like a page he didn't write on
 *   done     logged
 */
export type DayLook = "ahead" | "open" | "blank" | "done";
/** 0 nothing ticked · 1 under 40% · 2 under 60% · 3 under 80% · 4 under 100% · 5 everything */
export type Step = 0 | 1 | 2 | 3 | 4 | 5;

export type Progress = { done: number; total: number; pct: number; step: Step; topDone: boolean; logged: boolean; look: DayLook; crown: boolean; back: boolean; submitted: boolean };

export function stepOf(done: number, total: number): Step {
  if (!done || !total) return 0;
  if (done >= total) return 5;
  const p = done / total;
  return p < 0.4 ? 1 : p < 0.6 ? 2 : p < 0.8 ? 3 : 4;
}

export function progressOn(tree: Tree, day: DayKey, at: number): Progress {
  const record = tree.days?.[day];
  const habits = habitsOn(tree, day);
  // A day is his habits and his to-dos together: the colour, the rings and the count all go by both.
  const todos = Object.values(tree.todos?.[day] ?? {}).filter((t) => t?.text), ticked = todos.filter((t) => t.done).length;
  const done = habits.filter((h) => isTicked(record, h.id)).length + ticked;
  const total = habits.length + todos.length;
  const topDone = habits.length > 0 && isTicked(record, habits[0].id);
  const logged = isLogged(record) || ticked > 0;
  const today = dayAt(at);
  const submitted = Boolean(record?.submitted);
  const look: DayLook = day > today ? "ahead" : logged ? "done" : isOpen(day, at) ? "open" : "blank";
  // The crown goes on days he kept his top habit, and a day he came back to it after missing it gets a mark of its own.
  const before = addDays(day, -1), back = topDone && before >= START && habitsOn(tree, before).length > 0 && !isTicked(tree.days?.[before], habitsOn(tree, before)[0].id);
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0, step: stepOf(done, total), topDone, logged, look, crown: topDone, back, submitted };
}

/** A school day or a rest day: what he said, or else weekends and holidays are rest. */
export function kindOf(tree: Tree, day: DayKey): DayKind {
  const said = tree.days?.[day]?.kind;
  if (said) return said;
  if (isWeekend(day)) return "rest";
  return Object.values(tree.settings?.holidays ?? {}).some((h) => h && h.from <= day && day <= h.to) ? "rest" : "school";
}
