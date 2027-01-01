import { addDays, dayAt, isDay, isOpen, type DayKey } from "./days.ts";
import { MAX_HABITS, MAX_NAME, canChangeHabits, habitsOn, talksOf } from "./habits.ts";
import { MAX_MOVES, MAX_SETS, minutes, setsDone } from "./gym.ts";
import { EMPTY, TEN, afterAgain, answered, misses, setOf, tally, wrongIn } from "./tara.ts";
import { submitsItself } from "./rate.ts";
import { GRADES, SLOTS, isSubject, type DayKind, type Habit, type Lift, type PhotoMeta, type Place, type Slot, type SubjectId, type Todo, type Tree, type Writes } from "./types.ts";

/**
 * Everything he can do, as small notes: "ticked this, at this time". The phone acts on a note at once and keeps it
 * until the server has it, so nothing waits for signal. The server runs the same rules again before it writes.
 */
export type Op = { id: string; t: number } & (
  | { do: "tick"; day: DayKey; habit: string; on: boolean }
  | { do: "journal"; day: DayKey; text: string; mine?: string }
  | { do: "auto"; day: DayKey }
  /** `talked`: there is a recording, which may still be on its way here. */
  | { do: "submit"; day: DayKey; text: string; mine?: string; kind?: DayKind; talked?: boolean }
  | { do: "talk"; day: DayKey; file: string; secs: number; from: number; mine: boolean; heard: boolean }
  | { do: "todo"; day: DayKey; slot: Slot; text: string }
  | { do: "todo-tick"; day: DayKey; slot: Slot; on: boolean }
  | { do: "todo-triple"; day: DayKey; slot: Slot; on: boolean }
  | { do: "habits"; list: Habit[] }
  | { do: "not-now"; item: string; text: string }
  | { do: "exam"; item: string; title: string; date: DayKey; subject?: SubjectId }
  | { do: "grade"; item: string; label: string; date: DayKey; subject: SubjectId; grade: string; score?: string; timed?: boolean }
  | { do: "routine"; item: string; name: string; moves: { name: string; sets: number }[] }
  | { do: "lift"; item: string; lift: Lift | null }
  | { do: "photo"; day: DayKey; slot: string; photo: PhotoMeta }
  | { do: "drop"; from: "exams" | "grades"; item: string }
  | { do: "now"; item: string; text: string; date?: DayKey }
  | { do: "goal"; item: string; text: string }
  | { do: "kill"; item: string; on: boolean }
  | { do: "tara"; day: DayKey; set: string; picks: string; secs: number; mark: boolean }
  | { do: "again"; item: string; pick: number }
  | { do: "booked"; on: boolean }
  | { do: "answer"; day: DayKey; q: number; follow?: string; file: string; secs: number }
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
/** As many as fit on the kill list. */
export const MAX_GOALS = 10;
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

/** The same words, however he spaced them or used capitals. */
export const sameWords = (a: string, b: string) => clean(a, 200).toLowerCase() === clean(b, 200).toLowerCase();

/**
 * Ticking a to-do. One he had already carried over to the next day is done now, so it comes off that day's list, and goes back
 * if he unticks it. Only at the tick: if he writes the same thing for tomorrow afterwards, he means it, and it stays.
 */
export function tickTodo(tree: Tree, day: DayKey, slot: Slot, on: boolean, at: number): Writes {
  const t = tree.todos?.[day]?.[slot], next = addDays(day, 1), list = todosOn(tree, next), writes: Writes = { [`todos/${day}/${slot}/done`]: on ? at : null };
  if (!t) return {};
  if (on) {
    const copies = list.filter((x) => !x.done && sameWords(x.text, t.text));
    for (const x of copies) writes[`todos/${next}/${x.slot}`] = null;
    if (copies.length) writes[`todos/${day}/${slot}/carried`] = true;
  } else if (t.carried) {
    const free = SLOTS.find((s) => !tree.todos?.[next]?.[s]?.text);
    if (free && !list.some((x) => sameWords(x.text, t.text))) writes[`todos/${next}/${free}`] = { text: t.text, ...(t.triple ? { triple: true } : {}) };
    writes[`todos/${day}/${slot}/carried`] = null;
  }
  return writes;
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
      const mine = typeof op.mine === "string" ? joined(day?.private ?? "", day?.privateAt ?? 0, op.mine.slice(0, MAX_JOURNAL), t) : null;
      if (mine) {
        writes[`days/${op.day}/private`] = mine.text || null;
        writes[`days/${op.day}/privateAt`] = mine.at;
      }
      if (op.do === "submit") {
        if (op.talked !== true && !talksOf(day, false).length && !talksOf(day, true).length && !(next ? next.text : (day?.journal ?? "")).trim() && !(mine ? mine.text : (day?.private ?? "")).trim()) return no("empty");
        writes[`days/${op.day}/submitted`] = t;
        if (op.kind === "school" || op.kind === "rest") writes[`days/${op.day}/kind`] = op.kind;
      }
      return { writes };
    }
    // Kept whenever it gets here: he may have been without signal until after the day closed.
    case "talk": {
      if (!isDay(op.day) || op.day > dayAt(t) || !/^[a-f0-9]{24}$/.test(op.file) || !(op.secs > 0 && op.secs <= 7200) || !Number.isFinite(op.from)) return no("bad");
      return { writes: { [`days/${op.day}/talks/${op.file}`]: { id: op.file, secs: Math.max(1, Math.round(op.secs)), from: Math.min(Math.round(op.from), t), at: t, ...(op.mine !== false ? { mine: true } : {}), ...(op.heard === true ? { heard: true } : {}) } } };
    }
    case "auto": {
      if (!isDay(op.day)) return no("bad");
      const at = submitsItself(tree, op.day, t);
      return at === null ? NOTHING : { writes: { [`days/${op.day}/submitted`]: at } };
    }
    case "todo": {
      if (!isDay(op.day) || !SLOTS.includes(op.slot)) return no("bad");
      if (!canPlan(op.day, t)) return no("closed");
      const text = clean(op.text, 200);
      const was = tree.todos?.[op.day]?.[op.slot];
      if (text === (was?.text ?? "")) return NOTHING;
      return { writes: { [`todos/${op.day}/${op.slot}`]: text ? { text, ...(was?.triple ? { triple: true } : {}) } : null } };
    }
    case "todo-triple": {
      const was = isDay(op.day) && SLOTS.includes(op.slot) ? tree.todos?.[op.day]?.[op.slot] : undefined;
      if (!was?.text) return no("bad");
      if (!canPlan(op.day, t)) return no("closed");
      return Boolean(was.triple) === op.on ? NOTHING : { writes: { [`todos/${op.day}/${op.slot}/triple`]: op.on ? true : null } };
    }
    case "todo-tick": {
      if (!isDay(op.day) || !SLOTS.includes(op.slot) || !tree.todos?.[op.day]?.[op.slot]) return no("bad");
      if (!isOpen(op.day, t)) return no("closed");
      return { writes: tickTodo(tree, op.day, op.slot, op.on, t) };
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
      return { writes: { [`grades/${op.item}`]: { subject: op.subject, grade: op.grade, date: op.date, label: clean(op.label, 120), ...(score ? { score } : {}), ...(op.timed ? { timed: true } : {}), at: t } } };
    }
    case "routine": {
      const name = clean(op.name, 40);
      if (!ID.test(op.item) || !Array.isArray(op.moves) || op.moves.length > MAX_MOVES) return no("bad");
      const moves = op.moves.map((m) => ({ name: clean(m?.name, 60), sets: Math.round(Number(m?.sets)) })).filter((m) => m.name);
      if (moves.some((m) => !(m.sets >= 1 && m.sets <= MAX_SETS))) return no("bad");
      return { writes: { [`gym/routines/${op.item}`]: name ? { name, at: tree.gym?.routines?.[op.item]?.at ?? t, moves } : null } };
    }
    case "lift": {
      if (!ID.test(op.item)) return no("bad");
      const l = op.lift, at = `gym/lifts/${op.item}`;
      if (!l) return tree.gym?.lifts?.[op.item] ? { writes: { [at]: null, [`days/${tree.gym.lifts[op.item].day}/body/exercise/${op.item}`]: null } } : NOTHING;
      const name = clean(l.name, 40), number = (n: unknown, max: number) => typeof n === "number" && n >= 0 && n <= max;
      if (!name || !isDay(l.day) || !number(l.from, t) || (l.to !== undefined && !(l.to >= l.from && l.to <= t + 60_000)) || !Array.isArray(l.moves ?? []) || (l.moves ?? []).length > MAX_MOVES) return no("bad");
      if ((l.moves ?? []).some((m) => !clean(m?.name, 60) || !Array.isArray(m.sets ?? []) || (m.sets ?? []).length > MAX_SETS || (m.sets ?? []).some((s) => !number(s?.[0], 1000) || !number(s?.[1], 1000)))) return no("bad");
      // Once it is finished only the sets he did are kept.
      const moves = (l.moves ?? []).map((m) => ({ name: clean(m.name, 60), sets: (m.sets ?? []).filter((s) => !l.to || s[2]).map((s) => [s[0], s[1], s[2] ? 1 : 0]) })).filter((m) => !l.to || m.sets.length);
      const lift = { name, day: l.day, from: l.from, ...(l.routine && ID.test(l.routine) ? { routine: l.routine } : {}), ...(l.to ? { to: l.to } : { last: t }), moves } as Lift;
      return { writes: { [at]: lift, ...(l.to ? { [`days/${l.day}/body/exercise/${op.item}`]: { what: setsDone(lift) ? `${name}, ${setsDone(lift)} sets` : name, mins: Math.min(600, minutes(lift)), at: t } } : {}) } };
    }
    case "photo": {
      const p = op.photo;
      if (!isDay(op.day) || !/^[a-z0-9-]{1,20}$/.test(op.slot) || !p || !/^[a-z0-9]{8,40}$/.test(p.id) || !(p.w > 0) || !(p.h > 0)) return no("bad");
      return { writes: { [`days/${op.day}/photos/${op.slot}`]: { id: p.id, w: Math.round(p.w), h: Math.round(p.h), at: t } } };
    }
    case "drop":
      if (!ID.test(op.item) || !["exams", "grades"].includes(op.from)) return no("bad");
      return tree[op.from]?.[op.item] ? { writes: { [`${op.from}/${op.item}`]: null } } : NOTHING;
    case "now": {
      const text = clean(op.text, 120);
      if (!ID.test(op.item) || (op.date && !isDay(op.date))) return no("bad");
      return { writes: { [`oxford/now/${op.item}`]: text ? { text, ...(op.date ? { date: op.date } : {}), at: tree.oxford?.now?.[op.item]?.at ?? t } : null } };
    }
    case "goal": {
      const text = clean(op.text, 80), was = tree.goals?.[op.item];
      if (!ID.test(op.item)) return no("bad");
      if (!text) return was ? { writes: { [`goals/${op.item}`]: null } } : NOTHING;
      if (!was && Object.keys(tree.goals ?? {}).length >= MAX_GOALS) return no("bad");
      return { writes: { [`goals/${op.item}`]: { text, at: was?.at ?? t, ...(was?.killed ? { killed: was.killed } : {}) } } };
    }
    case "kill":
      if (!ID.test(op.item) || !tree.goals?.[op.item]) return no("bad");
      return Boolean(tree.goals[op.item].killed) === op.on ? NOTHING : { writes: { [`goals/${op.item}/killed`]: op.on ? t : null } };
    case "tara": {
      // Whichever set the phone was showing: it may have been offline when Claude's new ones came.
      const set = setOf(tree, op.set), now = tree.oxford?.tara?.[op.day];
      if (!isDay(op.day) || op.day !== dayAt(t) || !set || typeof op.picks !== "string" || !/^[0-4-]{10}$/.test(op.picks) || !Number.isInteger(op.secs) || op.secs < 0 || op.secs > 86_400) return no("bad");
      // Once it is marked he has seen the answers, so it stays as it is.
      if (now?.done) return NOTHING;
      const rec = { set: set.id, picks: op.picks, secs: op.secs, right: 0, at: t };
      if (!op.mark) return !now && op.picks === EMPTY && !op.secs ? NOTHING : { writes: { [`oxford/tara/${op.day}`]: rec } };
      if (answered(op.picks) < TEN) return no("empty");
      return { writes: { [`oxford/tara/${op.day}`]: { ...rec, right: TEN - wrongIn(set.qs, op.picks).length, by: tally(set.qs, op.picks), done: t }, ...misses(tree, set, op.picks, op.day) } };
    }
    case "again": {
      const m = tree.oxford?.missed?.[op.item];
      if (!ID.test(op.item) || !Number.isInteger(op.pick) || op.pick < 0 || op.pick > 7) return no("bad");
      if (!m || m.due > dayAt(t)) return NOTHING;
      const next = afterAgain(m, op.pick, dayAt(t));
      return { writes: { [`oxford/missed/${op.item}`]: next && { ...m, ...next } } };
    }
    case "booked":
      return { writes: { "oxford/booked": op.on ? t : null } };
    case "answer":
      if (!isDay(op.day) || op.day > dayAt(t) || !Number.isInteger(op.q) || op.q < 0 || op.q > 9999 || !/^[a-f0-9]{24}$/.test(op.file) || !(op.secs > 0 && op.secs <= 130)) return no("bad");
      return { writes: { [`oxford/answers/${op.day}`]: { id: op.file, secs: Math.round(op.secs), q: op.q, ...(clean(op.follow, 200) ? { follow: clean(op.follow, 200) } : {}), at: t } } };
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
      if (op.do === "approve") return v.state === "review" ? { writes: { [`${at}/state`]: "approved", [`${at}/fix`]: null } } : v.state === "script" ? { writes: { [`${at}/state`]: "making", [`${at}/scriptOk`]: t, [`${at}/doing`]: "Script approved", [`${at}/fix`]: null } } : NOTHING;
      // Once it is out, the words are on YouTube: no need to load them every time the app opens.
      if (op.do === "posted") return v.state === "approved" ? { writes: { [`${at}/state`]: "posted", [`${at}/script`]: null, [`${at}/facts`]: null } } : NOTHING;
      const text = typeof op.text === "string" ? op.text.trim().slice(0, 2000) : "";
      if (!text) return no("empty");
      return { writes: { [`${at}/state`]: "making", [`${at}/pct`]: v.state === "script" ? Math.min(25, v.pct ?? 25) : 80, [`${at}/doing`]: "Your changes next", [`${at}/fix/${t}`]: text } };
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
