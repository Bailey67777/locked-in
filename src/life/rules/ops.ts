import { addDays, dayAt, isDay, isOpen, type DayKey } from "./days.ts";
import { MAX_HABITS, MAX_NAME, canChangeHabits, habitsOn } from "./habits.ts";
import { SLOTS, type DayKind, type Habit, type Place, type Slot, type Todo, type Tree, type Writes } from "./types.ts";

/**
 * Everything he can do, as small notes: "ticked this, at this time". The phone acts on a note at once and keeps it
 * until the server has it, so nothing waits for signal. The server runs the same rules again before it writes.
 */
export type Op = { id: string; t: number } & (
  | { do: "tick"; day: DayKey; habit: string; on: boolean }
  | { do: "journal"; day: DayKey; text: string }
  | { do: "submit"; day: DayKey; text: string; kind?: DayKind }
  | { do: "todo"; day: DayKey; slot: Slot; text: string }
  | { do: "todo-tick"; day: DayKey; slot: Slot; on: boolean }
  | { do: "habits"; list: Habit[] }
  | { do: "not-now"; item: string; text: string }
  | { do: "seen"; day: DayKey }
  | { do: "place"; place: Place }
);

export type Refusal = "closed" | "no-habit" | "empty" | "not-the-first" | "bad";
export type Outcome = { writes: Writes } | { refused: Refusal };

export const MAX_JOURNAL = 20_000;
/** A phone that has been off the network longer than this can't bring old notes back in. */
const OLDEST = 30 * 86_400_000;

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const NOTHING: Outcome = { writes: {} };
const no = (refused: Refusal): Outcome => ({ refused });

/** A day's to-dos, in the order he wrote them. */
export function todosOn(tree: Tree, day: DayKey): (Todo & { slot: Slot })[] {
  return SLOTS.flatMap((slot) => {
    const t = tree.todos?.[day]?.[slot];
    return t?.text ? [{ slot, ...t }] : [];
  });
}

/** He writes to-dos for today (or a day still open) and for tomorrow, and no further ahead. */
const canPlan = (day: DayKey, at: number) => isOpen(day, at) || day === addDays(dayAt(at), 1);

/** Two devices wrote about the same day without knowing: keep the later words, and never lose the earlier ones. */
function joined(now: string, nowAt: number, text: string, at: number): { text: string; at: number } | null {
  const a = now.trim();
  const b = text.trim();
  if (a === b) return null;
  if (at >= nowAt) return { text: b, at };
  return !b || a.includes(b) ? null : { text: `${a}\n\n${b}`, at: nowAt };
}

export function writesFor(tree: Tree, op: Op, now: number): Outcome {
  if (!op || typeof op !== "object" || !ID.test(op.id) || !Number.isFinite(op.t) || op.t < now - OLDEST) return no("bad");
  // A phone whose clock runs fast can't write from the future.
  const t = Math.min(Math.round(op.t), now);

  switch (op.do) {
    case "tick": {
      if (!isDay(op.day) || !ID.test(op.habit)) return no("bad");
      if (!isOpen(op.day, t)) return no("closed");
      if (!habitsOn(tree, op.day).some((h) => h.id === op.habit)) return no("no-habit");
      const was = tree.days?.[op.day]?.ticks?.[op.habit] ?? 0;
      // The same as it already is, or older than what is there: nothing to do.
      if (was > 0 === op.on || Math.abs(was) > t) return NOTHING;
      return { writes: { [`days/${op.day}/ticks/${op.habit}`]: op.on ? t : -t } };
    }
    case "journal":
    case "submit": {
      if (!isDay(op.day) || typeof op.text !== "string") return no("bad");
      if (!isOpen(op.day, t)) return no("closed");
      const day = tree.days?.[op.day];
      const writes: Writes = {};
      const next = joined(day?.journal ?? "", day?.journalAt ?? 0, op.text.slice(0, MAX_JOURNAL), t);
      if (next) {
        writes[`days/${op.day}/journal`] = next.text || null;
        writes[`days/${op.day}/journalAt`] = next.at;
      }
      if (op.do === "submit") {
        if (!(next ? next.text : (day?.journal ?? "")).trim()) return no("empty");
        writes[`days/${op.day}/submitted`] = t;
        if (op.kind === "school" || op.kind === "rest") writes[`days/${op.day}/kind`] = op.kind;
      }
      return { writes };
    }
    case "todo": {
      if (!isDay(op.day) || !SLOTS.includes(op.slot)) return no("bad");
      if (!canPlan(op.day, t)) return no("closed");
      const text = clean(op.text, 200);
      const was = tree.todos?.[op.day]?.[op.slot];
      if (text === (was?.text ?? "")) return NOTHING;
      return { writes: { [`todos/${op.day}/${op.slot}`]: text ? { text } : null } };
    }
    case "todo-tick": {
      if (!isDay(op.day) || !SLOTS.includes(op.slot) || !tree.todos?.[op.day]?.[op.slot]) return no("bad");
      if (!isOpen(op.day, t)) return no("closed");
      return { writes: { [`todos/${op.day}/${op.slot}/done`]: op.on ? t : null } };
    }
    case "habits": {
      if (!Array.isArray(op.list)) return no("bad");
      if (!canChangeHabits(tree, t)) return no("not-the-first");
      const list = op.list.map((h) => ({ id: String(h?.id ?? ""), name: clean(h?.name, MAX_NAME), ...(typeof h?.icon === "string" && /^[a-z]{2,16}$/.test(h.icon) ? { icon: h.icon } : {}) })).filter((h) => h.name);
      if (!list.length) return no("empty");
      if (list.length > MAX_HABITS || list.some((h) => !ID.test(h.id)) || new Set(list.map((h) => h.id)).size !== list.length) return no("bad");
      const today = dayAt(t);
      return { writes: { [`habits/${today}`]: { from: today, at: t, list } } };
    }
    case "not-now": {
      if (!ID.test(op.item)) return no("bad");
      const text = clean(op.text, 300);
      if (!text) return tree.notnow?.[op.item] ? { writes: { [`notnow/${op.item}`]: null } } : NOTHING;
      return { writes: { [`notnow/${op.item}`]: { text, at: tree.notnow?.[op.item]?.at ?? t, by: tree.notnow?.[op.item]?.by ?? "hugo" } } };
    }
    case "seen": {
      if (!isDay(op.day)) return no("bad");
      return (tree.settings?.morningSeen ?? "") >= op.day ? NOTHING : { writes: { "settings/morningSeen": op.day } };
    }
    case "place": {
      const { lat, lon } = op.place ?? {};
      if (typeof lat !== "number" || typeof lon !== "number" || Math.abs(lat) > 90 || Math.abs(lon) > 180) return no("bad");
      // To the nearest ten kilometres or so: enough for the sun and the weather, and no more than that.
      return { writes: { "settings/place": { lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10, name: clean(op.place.name, 40) || "Here" } } };
    }
    default:
      return no("bad");
  }
}

/** The tree with some writes made. Never changes the one it is given, and shares every part that didn't change. */
export function applyWrites(tree: Tree, writes: Writes): Tree {
  let out = tree as Record<string, unknown>;
  for (const [path, value] of Object.entries(writes)) out = setIn(out, path.split("/"), value);
  return out as Tree;
}

function setIn(node: unknown, path: string[], value: unknown): Record<string, unknown> {
  const here = (node && typeof node === "object" ? node : {}) as Record<string, unknown>;
  const [head, ...rest] = path;
  const next = rest.length ? setIn(here[head], rest, value) : value;
  const out = { ...here };
  // The database keeps no empty branches, so neither does this.
  if (next === null || next === undefined || (typeof next === "object" && !Array.isArray(next) && !Object.keys(next as object).length)) delete out[head];
  else out[head] = next;
  return out;
}
