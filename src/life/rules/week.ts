import { START, addDays, type DayKey } from "./days.ts";
import { habitsOn, isTicked, weights } from "./habits.ts";
import type { Tree } from "./types.ts";

export type Split = { day: DayKey; habits: number; ofHabits: number; todos: number; ofTodos: number; /** The same with the triples counted: how tall and how long things are drawn. */ w: ReturnType<typeof weights> };

/** What he did of each on one day. */
export function splitOn(tree: Tree, day: DayKey): Split {
  const list = habitsOn(tree, day), todos = Object.values(tree.todos?.[day] ?? {}).filter((t) => t?.text);
  return { day, habits: list.filter((h) => isTicked(tree.days?.[day], h.id)).length, ofHabits: list.length, todos: todos.filter((t) => t.done).length, ofTodos: todos.length, w: weights(tree, day) };
}

/** The last seven days, today last. The app starts on 1 January 2027, and anything before that is practice, so it stays empty. */
export const weekOf = (tree: Tree, today: DayKey): Split[] =>
  Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((day) => (day < START && today >= START ? { day, habits: 0, ofHabits: 0, todos: 0, ofTodos: 0, w: { habits: 0, ofHabits: 0, todos: 0, ofTodos: 0 } } : splitOn(tree, day)));
