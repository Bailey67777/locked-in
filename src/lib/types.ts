export type HabitDef = {
  id: string;
  name: string;
  emoji?: string; // e.g. "🌅"
  color?: string; // hex, e.g. "#1a6fd1"
  time?: string; // "HH:MM" — when in the day it happens; used for ordering
  sound?: string; // id from sounds.ts
  /** A video from the edit bank that plays full screen when this habit is ticked. */
  editId?: string;
  /** Must-do habit: it has to be ticked for the day to unlock the reward video. */
  keystone?: boolean;
};

export type DayHabit = { id: string; name: string; done: boolean };

export type Todo = {
  id: string;
  text: string;
  done: boolean;
  /** Set when this item is one of your habits: its look, sound, streak and must-do rule come from the habit. */
  habitId?: string;
  /** An edit from the bank that plays full screen when this item is ticked. */
  editId?: string;
  /** Chosen while writing the day; otherwise a habit's own emoji/colour, or one picked from the id. */
  emoji?: string;
  color?: string; // hex
};

/** A video in the edit bank. The video is stored in pieces under /edits/<id>; this is its label. */
export type EditMeta = {
  id: string;
  name: string;
  dur: number; // seconds
  bytes: number;
  chunks: number;
  mime: string;
  at: number; // uploaded
  usedAt?: number; // last attached to an item, for sorting the bank
  thumb?: string; // small JPEG data URL
};

/** 1–10, or 0 when not set yet. */
export type Ratings = { day: number; health: number; happy: number };

/** One block in the (no longer shown) day plan. Kept so old data survives. */
export type PlanItem = {
  id: string;
  title: string;
  start: string; // "HH:MM"
  mins: number;
  color?: string;
  emoji?: string;
  done: boolean;
};

export type TierId = "t80" | "t50" | "t25" | "t0";

/** Written when the day is submitted (finalised). */
export type Submission = {
  at: number;
  pct: number;
  tier: TierId;
  keystoneMissed: boolean;
  /** Only set when the day earned the reward video: false until it has been played. */
  watched?: boolean;
};

/** AES-GCM ciphertext + IV, both base64. Only ever produced on the device. */
export type EncryptedText = { iv: string; ct: string };

/** End-of-day active recall, one box per subject (Maths covers Further Maths). Not encrypted. */
export type AcademicJournal = { econ: string; maths: string; physics: string };

export type QSubject = "maths" | "physics" | "econ";

/** Your answers to the three questions Claude set for that day. */
export type Answers = Partial<Record<QSubject, string>>;

/**
 * The label for a day's vlog. The video itself is stored in pieces under /vlogs/<date>/<at>;
 * this only says how to put it back together.
 */
export type VlogMeta = {
  v: 1;
  at: number; // when it was recorded (also names the folder the pieces live in)
  dur: number; // seconds
  bytes: number; // size of the video
  chunks: number; // how many pieces
  mime: string; // e.g. "video/mp4"
};

/** One voice-journal recording. The audio is stored in pieces under /voice/<date>/<id>; this is its label. */
export type VoiceMeta = {
  at: number; // when it was recorded
  dur: number; // seconds
  bytes: number;
  chunks: number;
  mime: string; // e.g. "audio/mp4"
};

export type DayRecord = {
  date: string; // YYYY-MM-DD
  habits: DayHabit[]; // which habits were on the day and whether they got done (worked out from `todos` once `list` is set)
  todos: Todo[];
  /** The day's To Do is one written list: `todos` holds everything, habits included. Older days kept habits apart. */
  list?: boolean;
  ratings: Ratings;
  /** The personal journal (plain text). */
  journal?: string;
  /** Legacy plaintext active recall (the old second journal). Shown with the journal, folded into it on the next save. */
  recall?: string;
  /** Legacy: journal entries from when the journal had a passphrase. Converted to `journal` once unlocked. */
  journalEnc?: EncryptedText;
  academic?: AcademicJournal;
  answers?: Answers;
  song?: string; // song of the day
  screenMinutes?: number; // phone screen time, typed in by hand
  /** Last night's sleep score (0–100), typed in on the book's left page. */
  sleep?: number;
  steps?: number; // typed in, out of 10,000
  plan?: PlanItem[];
  submitted?: Submission;
  thumb?: string; // tiny JPEG data URL shown on the calendar
  vlog?: VlogMeta; // the day's video diary (stored separately, fetched only to play)
  voice?: Record<string, VoiceMeta>; // voice journal recordings, by id
  /** Habits whose edit has been watched today (its play button goes once it has). */
  watched?: Record<string, true>;
  updatedAt?: number;
};

export type Countdown = {
  id: string;
  title: string;
  at: string; // local "YYYY-MM-DDTHH:MM"
  color: string;
  emoji?: string;
};

export type Reminders = {
  /** Browser notifications while the app is open (desktop / Android). */
  browser: boolean;
  /** Phone push through the free ntfy app. Off unless a topic is set and this is on. */
  ntfy: boolean;
  ntfyTopic: string;
  /** Evening nudge to submit the day, "HH:MM". */
  submitTime: string;
};

export type Settings = {
  name: string;
  habits: HabitDef[];
  soundsOn: boolean;
  dayCompleteSound: string;
  todoSound: string;
  /** Lucky dip: every tick plays a random sound instead of the habit's own one. */
  randomSounds: boolean;
  /** Old Countdowns tab data. No longer shown, kept so nothing is lost. */
  countdowns: Countdown[];
  reminders: Reminders;
  /** First A-level exam, "YYYY-MM-DD". Drives the Today countdown and the Study graph. */
  examDate?: string;
  /** Set once the minimalist version has swapped in the ten habits. */
  v3?: boolean;
  /** Set once the habits got sounds, no times and the must-do on top. */
  v4?: boolean;
  /** Set once the four extra habits were added (fourteen in all). */
  v5?: boolean;
  /** Set once the run restarted on the 15th: fifteen habits, Tech Off moved to 9:15PM. */
  v6?: boolean;
  /** Stats and the calendar count from this day ("YYYY-MM-DD"). Earlier days are hidden, not deleted. */
  startDate?: string;
  /** The habit list from before that swap, kept so nothing is lost. */
  habitsArchive?: HabitDef[];
};

/* ---------- Study: written by the nightly Claude task ---------- */

export type Subject = "maths" | "further" | "physics" | "econ";

export type Question = { subject: QSubject; topic: string; question: string; why?: string };
export type DayQuestions = Partial<Record<QSubject, Question>> & { setAt?: number };

export type Feedback = { mark: string; comment: string; correctAnswer?: string; at?: number };
export type DayFeedback = Partial<Record<QSubject, Feedback>>;

/** A grade estimate: 0 = U, 1 = E, 2 = D, 3 = C, 4 = B, 5 = A, 6 = A*. Decimals allowed. */
export type GradePoint = { grade: number; reason: string; at?: number };

export type ReadingItem = { title: string; source: string; url: string; why: string };
export type EconDay = { concept?: { title: string; explanation: string }; reading?: ReadingItem[]; at?: number };

export type StudyData = {
  questions: Record<string, DayQuestions>; // by date
  feedback: Record<string, DayFeedback>; // by date
  grades: Record<Subject, Record<string, GradePoint>>; // subject → date → point
  hours: Record<string, Partial<Record<Subject, number>>>; // weekStart (Monday, YYYY-MM-DD) → subject → hours
  econ: Record<string, EconDay>; // by date
  sync: { lastRead?: number; lastWrite?: number };
};

/** Parameters needed to unlock the journal on any device. Contains no secrets. */
export type JournalCrypto = {
  v: 1;
  salt: string; // base64
  iterations: number;
  verifier: EncryptedText; // a known phrase, encrypted: proves a passphrase is right
  updatedAt: number;
};

export type AppData = {
  settings: Settings;
  days: Record<string, DayRecord>;
  study: StudyData;
  journalCrypto: JournalCrypto | null;
};
