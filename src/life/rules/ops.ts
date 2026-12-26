import { addDays, dayAt, isDay, isOpen, mondayOf, type DayKey } from "./days.ts";
import { MAX_HABITS, MAX_NAME, canChangeHabits, habitsOn } from "./habits.ts";
import { PROOF } from "./oxford.ts";
import { GRADES, SLOTS, isSubject, type DayKind, type Habit, type PhotoMeta, type Place, type Slot, type SubjectId, type Todo, type Tree, type Writes } from "./types.ts";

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
  | { do: "exam"; item: string; title: string; date: DayKey; subject?: SubjectId }
  | { do: "grade"; item: string; label: string; date: DayKey; subject: SubjectId; grade: string; score?: string }
  | { do: "feel"; day: DayKey; what: "sleep" | "energy" | "skin"; n: 0 | 1 | 2 | 3 }
  | { do: "water"; day: DayKey; n: number }
  | { do: "moved"; day: DayKey; item: string; what: string; mins: number }
  | { do: "visit"; item: string; title: string; date: DayKey; time?: string }
  | { do: "photo"; day: DayKey; slot: string; photo: PhotoMeta }
  | { do: "drop"; from: "exams" | "grades" | "visits"; item: string }
  | { do: "project"; week: DayKey; text: string; done: boolean }
  | { do: "read"; item: string; title: string; argued: string; disagree: string }
  | { do: "proof"; item: string; kind: string; text: string; date: DayKey }
  | { do: "answer"; week: DayKey; file: string; secs: number }
  | { do: "channel"; item: string; name: string }
  | { do: "approve"; video: string }
  | { do: "change"; video: string; text: string }
  | { do: "posted"; video: string }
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
    case "exam": {
      const title = clean(op.title, 120);
      if (!ID.test(op.item) || !title || !isDay(op.date) || (op.subject && !isSubject(op.subject))) return no("bad");
      return { writes: { [`exams/${op.item}`]: { title, date: op.date, ...(op.subject ? { subject: op.subject } : {}), at: t } } };
    }
    case "grade": {
      const score = clean(op.score, 40);
      if (!ID.test(op.item) || !isDay(op.date) || !isSubject(op.subject) || (op.grade ? !GRADES.includes(op.grade) : !score)) return no("bad");
      return { writes: { [`grades/${op.item}`]: { subject: op.subject, grade: op.grade, date: op.date, label: clean(op.label, 120), ...(score ? { score } : {}), at: t } } };
    }
    case "feel":
      if (!isDay(op.day) || !["sleep", "energy", "skin"].includes(op.what) || ![0, 1, 2, 3].includes(op.n)) return no("bad");
      return isOpen(op.day, t) ? { writes: { [`days/${op.day}/body/${op.what}`]: op.n || null } } : no("closed");
    case "water":
      if (!isDay(op.day) || !Number.isInteger(op.n) || op.n < 0 || op.n > 30) return no("bad");
      return isOpen(op.day, t) ? { writes: { [`days/${op.day}/body/water`]: op.n || null } } : no("closed");
    case "moved": {
      const what = clean(op.what, 60);
      if (!isDay(op.day) || !ID.test(op.item) || !Number.isInteger(op.mins) || op.mins < 0 || op.mins > 600) return no("bad");
      if (!isOpen(op.day, t)) return no("closed");
      return { writes: { [`days/${op.day}/body/exercise/${op.item}`]: what && op.mins ? { what, mins: op.mins, at: t } : null } };
    }
    case "visit": {
      const title = clean(op.title, 120);
      if (!ID.test(op.item) || !title || !isDay(op.date) || (op.time && !/^\d{2}:\d{2}$/.test(op.time))) return no("bad");
      return { writes: { [`visits/${op.item}`]: { title, date: op.date, ...(op.time ? { time: op.time } : {}) } } };
    }
    case "photo": {
      const p = op.photo;
      if (!isDay(op.day) || !/^[a-z0-9-]{1,20}$/.test(op.slot) || !p || !/^[a-z0-9]{8,40}$/.test(p.id) || !(p.w > 0) || !(p.h > 0)) return no("bad");
      return { writes: { [`days/${op.day}/photos/${op.slot}`]: { id: p.id, w: Math.round(p.w), h: Math.round(p.h), at: t } } };
    }
    case "drop":
      if (!ID.test(op.item) || !["exams", "grades", "visits"].includes(op.from)) return no("bad");
      return tree[op.from]?.[op.item] ? { writes: { [`${op.from}/${op.item}`]: null } } : NOTHING;
    case "project": {
      const text = clean(op.text, 200);
      if (!isDay(op.week) || mondayOf(op.week) !== op.week) return no("bad");
      return { writes: { [`oxford/projects/${op.week}`]: text ? { text, ...(op.done ? { done: t } : {}) } : null } };
    }
    case "read": {
      const title = clean(op.title, 200), long = (s: unknown) => (typeof s === "string" ? s.trim().slice(0, 4000) : "");
      if (!ID.test(op.item)) return no("bad");
      const argued = long(op.argued), disagree = long(op.disagree);
      return { writes: { [`oxford/reads/${op.item}`]: title ? { title, ...(argued ? { argued } : {}), ...(disagree ? { disagree } : {}), at: tree.oxford?.reads?.[op.item]?.at ?? t } : null } };
    }
    case "proof": {
      const text = clean(op.text, 300);
      if (!ID.test(op.item) || !isDay(op.date) || !(PROOF as readonly string[]).includes(op.kind)) return no("bad");
      return { writes: { [`oxford/proof/${op.item}`]: text ? { kind: op.kind, text, date: op.date } : null } };
    }
    case "answer":
      if (!isDay(op.week) || mondayOf(op.week) !== op.week || !/^[a-f0-9]{24}$/.test(op.file) || !(op.secs > 0 && op.secs <= 130)) return no("bad");
      return { writes: { [`oxford/answers/${op.week}`]: { id: op.file, secs: Math.round(op.secs), at: t } } };
    case "channel": {
      const name = clean(op.name, 60);
      if (!ID.test(op.item) || !name) return no("bad");
      return { writes: tree.youtube?.channels?.[op.item] ? { [`youtube/channels/${op.item}/name`]: name } : { [`youtube/channels/${op.item}`]: { name, at: t } } };
    }
    case "approve":
    case "change":
    case "posted": {
      const v = tree.youtube?.videos?.[op.video], at = `youtube/videos/${op.video}`;
      if (!ID.test(op.video) || !v) return no("bad");
      if (op.do === "approve") return v.state === "review" ? { writes: { [`${at}/state`]: "approved", [`${at}/fix`]: null } } : NOTHING;
      if (op.do === "posted") return v.state === "approved" ? { writes: { [`${at}/state`]: "posted" } } : NOTHING;
      const text = typeof op.text === "string" ? op.text.trim().slice(0, 2000) : "";
      if (!text) return no("empty");
      return { writes: { [`${at}/state`]: "making", [`${at}/pct`]: 80, [`${at}/doing`]: "Your changes next", [`${at}/fix/${t}`]: text } };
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
