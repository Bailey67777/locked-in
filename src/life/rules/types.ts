import type { Story } from "./news.ts";
import type { DayKey } from "./days.ts";
import type { Signs } from "./face.ts";
import type { Kind } from "./tara.ts";

/**
 * Everything Life Right keeps, in the shape it is stored in. The server and the phone hold the same tree, and both
 * change it only through `writesFor` in ops.ts, so the rules can't drift apart.
 *
 * Kept in the database under a name only the server can work out. Pictures are kept apart (see `files`), never here.
 */

export type SubjectId = "maths" | "further" | "physics" | "econ";

export type Habit = { id: string; name: string; icon?: string };
/** A list of habits and the day it starts from. The list that counts for a day is the latest one starting on or before it. */
export type HabitList = { from: DayKey; at: number; list: Habit[] };

export type DayKind = "school" | "rest";

export type PhotoMeta = { id: string; w: number; h: number; at: number; cap?: string };

/** Things about a day that come from the Health and School tabs. All optional: nothing is ever expected of him. */
export type DayBody = {
  /** Minutes asleep the night before. */
  slept?: number;
  /** WHOOP's score for that sleep, 0 to 100. */
  sleepScore?: number;
  /** When he fell asleep the night before, in minutes from midnight: -30 is half past eleven. */
  bed?: number;
  steps?: number;
  /** Resting heart rate. */
  heart?: number;
  /** WHOOP's recovery for the day, 0 to 100. */
  recovery?: number;
  exercise?: Record<string, { what: string; mins: number; at: number }>;
};

/** `from` is when he started it, `at` when it got here. `heard`: it was already written down as he spoke. `wrote`: Claude wrote it down overnight. */
export type DayTalk = { id: string; secs: number; from: number; at: number; mine?: boolean; heard?: boolean; wrote?: number };
export type Day = {
  /** Habit id → when it was ticked (a time), or unticked (the time, negative). The later one wins between two devices. */
  ticks?: Record<string, number>;
  journal?: string;
  journalAt?: number;
  /** What he said just for himself. Nothing Claude is given ever has it: see `withoutPrivate`. */
  private?: string;
  privateAt?: number;
  /** What he said out loud about the day, by file, to play back. The ones marked `mine` are only his: see `withoutPrivate`. */
  talks?: Record<string, DayTalk>;
  /** When he pressed Submit day. */
  submitted?: number;
  /** Only when he said so himself; otherwise it is worked out from the weekday and the holidays. */
  kind?: DayKind;
  /** Days that came from the old app carry the habits they were kept with. */
  list?: Habit[];
  photos?: Record<string, PhotoMeta>;
  body?: DayBody;
};

/** A mark out of 10. No score means there wasn't enough to go on. He only ever sees the number; `why` is for Claude. */
/** `study` is Claude's guess at the hours he studied, from what he wrote, and `by` how they split between subjects. It never changes the mark. */
export type Rating = { score?: number; why?: string; at: number; study?: number; by?: Partial<Record<SubjectId, number>>; school?: boolean };
/** Face, posture and how he holds his body, out of 10, and the signs they were worked out from (see face.ts). */
export type Face = { face?: number; posture?: number; body?: number; signs?: Signs; at: number };

/** Kilos, times, and whether he did it. Kept this small because every lift is loaded each time the app opens. */
export type LiftSet = [number, number, (0 | 1)?];
export type Routine = { name: string; at: number; moves?: { name: string; sets: number }[] };
export type Lift = { routine?: string; name: string; day: DayKey; from: number; to?: number; last?: number; moves?: { name: string; sets?: LiftSet[] }[] };

/** The lines a day's to-dos go on. He writes them the night before, usually five or more; fifteen is the most that fits. */
export const SLOTS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o"] as const;
export type Slot = (typeof SLOTS)[number];
/** `triple` makes it count three times towards the day. `carried`: ticking it took its copy off the next day (see `tickTodo`). */
export type Todo = { text: string; done?: number; triple?: boolean; carried?: boolean };
export type Grade = { subject: SubjectId; grade: string; date: DayKey; label: string; score?: string; timed?: boolean; at: number };
export type Exam = { title: string; date: DayKey; subject?: SubjectId; at?: number };
export type LessonNote = { summary: string; solid?: string[]; open?: string[]; at: number };
export type NotNow = { text: string; at: number; by: "hugo" | "claude" };
export type Place = { lat: number; lon: number; name: string };

export type Settings = {
  place?: Place;
  /** The last day the morning rating was put away, on any device. */
  morningSeen?: DayKey;
  /** Weekdays inside these are rest days. */
  holidays?: Record<string, { from: DayKey; to: DayKey; name?: string }>;
  targets?: Partial<Record<SubjectId, string>>;
  /** When everything was last copied somewhere safe, sent by the Mac. */
  backup?: number;
  /** The day Claude last finished the night's jobs. */
  night?: DayKey;
};

/** The Oxford tab. Weeks are named by their Monday. */
export type Oxford = {
  /** Today's economics article (see news.ts). */
  read?: Story;
  /** What he is working on now, with a day to count down to if it has one. */
  now?: Record<string, { text: string; date?: DayKey; at: number }>;
  /** By the day he said it. `q` is which question it was, and `follow` is there when he answered Claude's follow-up to it instead. */
  answers?: Record<DayKey, { id: string; secs: number; at: number; q?: number; follow?: string; review?: Review }>;
  /** The ten questions Claude wrote last, and what he did with each day's (see tara.ts). */
  set?: TaraSet;
  /** The ten before those, so a phone that was offline when new ones came can still send its answers. */
  prev?: TaraSet;
  /** `secs` is how long he has had them open. `right` counts only once it is done. */
  tara?: Record<DayKey, { set: string; picks: string; right: number; secs?: number; by?: Record<string, [number, number]>; at?: number; done?: number }>;
  /** Questions he got wrong, until he has got each one right twice. */
  missed?: Record<string, Missed>;
  /** This year's TARA dates, once they are out, and when he said he had booked. */
  dates?: { opens?: DayKey; closes?: DayKey; from?: DayKey; to?: DayKey; at: number };
  booked?: number;
  /** What the last questions were about, so Claude doesn't repeat itself. */
  asked?: string[];
};
/** One question: what kind, the passage, the question, five answers, which is right (from 0), why, and a hint he sees at the end with the ones he got wrong. */
export type TaraQ = { k: Kind; p: string; q: string; o: string[]; a: number; w: string; h?: string; t?: string[][]; c?: { bars: [string, number][] } };
/** One he got wrong: `a` is the right answer, `mine` is his. */
export type Missed = { day: DayKey; due: DayKey; step: 0 | 1; a: number; mine: number; q: TaraQ };
export type TaraSet = { id: string; at?: number; qs: TaraQ[] };
/** Something he means to have done by the end of 2027. */
export type Goal = { text: string; at: number; killed?: number };
/** What Claude made of his two minutes, the morning after. */
export type Review = { score: number; said: string; good: string; better: string; next?: string; at: number };

/** A video on its way out. Claude moves it along; only he can approve it, and only he posts it. */
export type Video = {
  channel: string;
  title: string;
  at: number;
  /** `script` is waiting for him to read the words before any voice or picture is made. */
  state: "script" | "making" | "review" | "approved" | "posted";
  pct?: number;
  doing?: string;
  about?: string;
  /** Where to watch it before it goes out. */
  link?: string;
  thumb?: string;
  /** The words, and where each fact comes from: "the fact | https://...". */
  script?: string;
  facts?: string[];
  scriptOk?: number;
  /** What he asked to change, newest last. */
  fix?: Record<string, string>;
};
export type YouTube = {
  channels?: Record<string, { name: string; yt?: string; at: number }>;
  views?: Record<string, Record<DayKey, number>>;
  videos?: Record<string, Video>;
  /** This week's Claude, sent by the Mac. */
  usage?: { pct: number; resets: number; at: number };
};

export type Tree = {
  youtube?: YouTube;
  oxford?: Oxford;
  goals?: Record<string, Goal>;
  faces?: Record<DayKey, Face>;
  gym?: { routines?: Record<string, Routine>; lifts?: Record<string, Lift> };
  habits?: Record<DayKey, HabitList>;
  days?: Record<DayKey, Day>;
  ratings?: Record<DayKey, Rating>;
  todos?: Record<DayKey, Partial<Record<Slot, Todo>>>;
  grades?: Record<string, Grade>;
  exams?: Record<string, Exam>;
  notes?: Record<DayKey, Partial<Record<SubjectId, LessonNote>>>;
  notnow?: Record<string, NotNow>;
  settings?: Settings;
};

/** Path in the tree → what goes there. `null` takes it away. */
export type Writes = Record<string, unknown>;

/** Further Maths is left out until he starts it: put its line back here and it returns everywhere. */
/** The colours are his: maths red, physics blue, economics yellow, everywhere a subject is drawn. */
export const SUBJECTS: { id: SubjectId; name: string; colour: string }[] = [
  { id: "maths", name: "Maths", colour: "var(--maths)" },
  { id: "physics", name: "Physics", colour: "var(--physics)" },
  { id: "econ", name: "Economics", colour: "var(--econ)" },
];
export const subjectName = (id: SubjectId) => SUBJECTS.find((s) => s.id === id)?.name ?? id;
export const isSubject = (v: unknown): v is SubjectId => SUBJECTS.some((s) => s.id === v);
export const GRADES = ["A*", "A", "B", "C", "D", "E", "U"];

export const BRISTOL: Place = { lat: 51.45, lon: -2.59, name: "Bristol" };
