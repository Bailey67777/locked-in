import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { addDays, clock24, dateName, dayAt, inDays, isDay, isOpen, longName, type DayKey } from "../rules/days.ts";
import { habitsOn, isTicked, kindOf, progressOn } from "../rules/habits.ts";
import { todosOn } from "../rules/ops.ts";
import { BODY_SIGNS, FACE_SIGNS, POSTURE_SIGNS, faceMark, holdMark, postureMark, weekPhoto, type Signs } from "../rules/face.ts";
import { isThin } from "../rules/rate.ts";
import { GRADES, SUBJECTS, isSubject, subjectName, type SubjectId, type TaraQ, type Tree, type Writes } from "../rules/types.ts";
import { secret } from "./db";
import { asked, toMark } from "../rules/oxford.ts";
import { KINDS, SOLVING, TEN, THINKING, BATCH, PART, setIsFresh, testNeeds, weakSpots, type Kind } from "../rules/tara.ts";
import { readFile } from "./files";
import { load, write } from "./store";

/**
 * What Claude can see and do from claude.ai, through the link he already added there. The address and the names of the
 * tools are the ones the old app had, so his chats keep working. It can read his journal (he wants it in the mark for
 * the day). Of his photos it can open two, once a week: the newest face one and the newest standing one from the week
 * that has just ended, because he asked for both to be marked (26 December 2026). Every other photo stays out of reach, on purpose.
 */
export const safeEqual = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/** The same token as before, so the link in claude.ai stays the same. To replace a leaked link, set CONNECTOR_VERSION. */
export function connectorToken(): string | null {
  try {
    return createHmac("sha256", secret()).update(`hugo-connector-token:${process.env.CONNECTOR_VERSION || "1"}`).digest("hex");
  } catch {
    return null;
  }
}

export const INSTRUCTIONS = [
  "This is Life Right, Hugo's own app: his ten habits, his day, his schoolwork. He is an A-level student: Maths, Physics and Economics (Further Maths comes later), aiming for an A* in all of them.",
  "When he runs /today or starts talking about his day or what he did at school, call get_day first so he doesn't have to repeat himself.",
  "What he says is dictated, so read past transcription slips.",
  "When a subject has been worked through, call save_lesson_notes once for that subject.",
  "Never write to-dos for him, anywhere: he picks his own the night before.",
  "Never comment on his face, body or looks. The one thing he asked for is signs counted from last week's photos, and the app turns those into a few words itself.",
  "Only open his photos or his recorded answer when running as his morning task, or when he asks.",
  "If he asks for something to be built or added that isn't in the app, put it on his Not now list with add_not_now.",
  "When asked to rate a day (or when running as his morning routine), read get_day for the day just gone and get_progress for your earlier marks, then call rate_day once with a number out of 10 to two decimal places.",
  'Dates are YYYY-MM-DD and "today" is the day in London, which turns at four in the morning.',
].join(" ");

const DATE = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$", description: "YYYY-MM-DD, London. Defaults to today." };
const SUBJECT = { type: "string", enum: SUBJECTS.map((s) => s.id), description: "maths, physics or econ (Economics)." };

const tool = (name: string, title: string, description: string, properties: Record<string, unknown> = {}, required: string[] = [], hints: { read?: boolean; again?: boolean } = {}) => ({
  name,
  title,
  description,
  inputSchema: { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false },
  annotations: { title, readOnlyHint: Boolean(hints.read), destructiveHint: false, idempotentHint: Boolean(hints.read || hints.again), openWorldHint: false },
});

const signs = (all: Record<string, string>) => Object.fromEntries(Object.entries(all).map(([k, d]) => [k, { type: "integer", minimum: 0, maximum: 3, description: `${d} 0 not there, 1 slight, 2 clear, 3 strong.` }]));
export const TOOLS = [
  tool("get_day", "Read Hugo's day", "One day in a single read: whether it was a school day or a rest day, his habits (the first is his top habit), what he wrote in his journal, to-dos, sleep and exercise if he logged any, notes you saved, your mark for the day, upcoming exams, grades and targets.", { date: DATE }, [], { read: true }),
  tool("save_lesson_notes", "Save lesson notes", "Save your notes on one subject for one day. Call once per subject after working it through with him. Saving again for the same day and subject replaces the earlier notes.", {
    date: DATE,
    subject: SUBJECT,
    summary: { type: "string", maxLength: 1200, description: "What was covered, in precise terms, in 1 to 3 sentences." },
    solid: { type: "array", items: { type: "string", maxLength: 400 }, maxItems: 8, description: "Points he now has." },
    open: { type: "array", items: { type: "string", maxLength: 400 }, maxItems: 8, description: "Points still shaky or unresolved." },
  }, ["subject", "summary"], { again: true }),
  tool("rate_day", "Rate a day", "Give one finished day a single mark out of 10, to two decimal places (for example 6.80). It is the first thing he sees the next morning, as just the number, so the number has to carry your whole judgement. Read get_day for that date first, and get_progress for your earlier marks so you stay consistent. Take everything into account: his habits, his top habit (missing it should cost a lot), the journal, to-dos done, exercise, sleep, and whether it was a school day or a rest day, which is held to less. Something he didn't log is unknown, not bad: never mark him down for it. Be honest and exact: an ordinary day is around 6 to 7, 9.5 and above is rare and earned, and never round to a whole or half number out of politeness. If too little was logged the app keeps no mark at all, so never give a tiny one. Rating the same day again replaces the mark.", {
    date: { ...DATE, description: "YYYY-MM-DD, London. Defaults to yesterday. A day can only be rated once it is over." },
    score: { type: "number", minimum: 0, maximum: 10, description: "Out of 10, two decimal places." },
    why: { type: "string", maxLength: 300, description: "One line on what decided it, for your own later reference. He does not see this." },
    study_hours: { type: "number", minimum: 0, maximum: 16, description: "Your guess at the hours he studied that day, to the nearest half, from his journal, habits and to-dos. All of it, whatever it was for. Leave it out if nothing says. It must not change the score." },
    maths_hours: { type: "number", minimum: 0, maximum: 16, description: "How many of those hours were Maths, to the nearest half. The graph on his Academics tab colours each subject, so split them whenever his words say what he worked on. If they don't, leave these three out: never guess the split." },
    physics_hours: { type: "number", minimum: 0, maximum: 16, description: "The same for Physics." },
    economics_hours: { type: "number", minimum: 0, maximum: 16, description: "The same for Economics." },
    school: { type: "boolean", description: "true if he had school that day, false on a weekend, in the holidays or any day off." },
  }, ["score"], { again: true }),
  tool("get_progress", "Read Hugo's progress", "The last N days ending today: habits done, top habit kept, your marks, every grade against its target, and exams.", { days: { type: "integer", minimum: 1, maximum: 120, description: "How many days back, counting today. Defaults to 14." } }, [], { read: true }),
  tool("add_grade", "Add a grade", "Record a grade Hugo got on a test, mock or piece of work. Adds a new entry each time.", {
    subject: SUBJECT,
    grade: { type: "string", enum: GRADES, description: "A-level letter grade." },
    date: { ...DATE, description: "The day he got it. Defaults to today. Not in the future." },
    label: { type: "string", maxLength: 120, description: 'What it was, e.g. "Mechanics end-of-topic test".' },
    score: { type: "string", maxLength: 40, description: 'The raw mark if he gave one, e.g. "34/50".' },
    timed: { type: "boolean", description: "true if it was a whole paper done against the clock. His average counts those." },
  }, ["subject", "grade"]),
  tool("set_exam", "Set an exam", "Add an exam or test, or change one that has the same title (matched ignoring case). Leave `date` out to remove the one with that title.", {
    title: { type: "string", maxLength: 120, description: 'Its name, e.g. "Physics Paper 1".' },
    date: { ...DATE, description: "YYYY-MM-DD. Omit to remove it." },
    subject: SUBJECT,
  }, ["title"], { again: true }),
  tool("list_todos", "Read to-dos", "His to-dos for today and tomorrow, with the id each needs for complete_todo.", {}, [], { read: true }),
  tool("complete_todo", "Tick a to-do", "Tick one of today's to-dos off, or untick it with done=false. Ids come from list_todos.", { id: { type: "string" }, done: { type: "boolean", description: "Defaults to true." } }, ["id"], { again: true }),
  tool("get_face_photo", "Open last week's face photo", "The newest face photo from the week that ended on Sunday, if it hasn't been marked, for rate_face. Only for three days after that Sunday. No other photo can be opened.", {}, [], { read: true }),
  tool("rate_face", "Count the signs in last week's face photo", "Say how strong each sign is in the photo get_face_photo gave you, and the app works out the number. Count only what you can really see. Leave a sign out if the light, blur or angle hides it. Never judge how good-looking he is, and never write about his face.", {
    ...signs({ eyelids: "Upper lids hanging lower over the eyes than when wide awake.", red_eyes: "Redness in the whites of the eyes.", puffy_eyes: "Swelling round the eyes.", dark_circles: "Darker skin under the eyes, not a shadow from the light.", pale: "Skin paler than its usual colour.", mouth_down: "Corners of the mouth hanging down.", redness: "Redness of the skin away from spots." }),
    spots: { type: "integer", minimum: 0, maximum: 4, description: "0 clear. 1 almost clear: a rare blackhead and at most one small red spot. 2 mild: some blackheads and a few red spots. 3 moderate: many blackheads and several red spots. 4 severe: covered in red spots." },
  }, [], { again: true }),
  tool("get_posture_photo", "Open last week's standing photo", "The newest front-on standing photo from the week that ended on Sunday, if it hasn't been marked, for counting signs with rate_posture and nothing else. No other can be opened.", {}, [], { read: true }),
  tool("rate_posture", "Count the signs in last week's standing photo", "Say how strong each sign is in the photo get_posture_photo gave you. The app works out posture from the first six and body from the last four. Look only at how he stands and holds himself. Never judge or mention muscle, fat, build, weight, size or looks. Leave out what the photo doesn't show.", signs({ head_tilt: "Head tipped to one side.", head_forward: "Head held forward of the shoulders.", shoulders_uneven: "One shoulder higher than the other.", shoulders_rounded: "Shoulders rolled forward.", hips_uneven: "One hip higher than the other.", leaning: "Weight leaning to one side.", slumped: "Upper body sunk down rather than standing tall.", shoulders_raised: "Shoulders held up towards the ears.", stiff: "Arms or hands held stiff or clenched rather than loose.", worn_out: "Standing as if worn out: heavy, sagging, hardly holding himself up." }), [], { again: true }),
  tool("get_answer", "Get his spoken answer", "The oldest two-minute answer from the last three days that hasn't been marked yet: the question, and the recording as audio. Call it again after marking one, in case there is another.", {}, [], { read: true }),
  tool("mark_answer", "Mark his spoken answer", "Save your mark for the answer get_answer gave you. He reads it the next morning.", {
    date: { ...DATE, description: "The date get_answer named, YYYY-MM-DD." },
    score: { type: "integer", minimum: 0, maximum: 10, description: "Out of 10, as an Oxford tutor would mark the thinking, not the accent or the polish." },
    said: { type: "string", maxLength: 4000, description: "What he said, written out." },
    good: { type: "string", maxLength: 300, description: "The best thing about it, to him, in one or two short plain sentences." },
    better: { type: "string", maxLength: 300, description: "The one thing that would make it better, to him, in one or two short plain sentences." },
    next: { type: "string", maxLength: 160, description: "The follow-up a tutor would ask next: one short question that presses on the weakest point of what he really said. He answers it out loud the next day. Leave it out if the question he answered was itself a follow-up." },
  }, ["date", "score", "said", "good", "better"], { again: true }),
  tool("get_night", "See what tonight needs", "The list of what is still to do for him tonight, including anything missed in the last three days: days to rate, last week's photos, answers to mark, whether to write TARA questions, and whether to look up this year's TARA dates. Start the nightly task here.", {}, [], { read: true }),
  tool("finish_night", "Say the night's jobs are done", "Call once at the very end of the nightly task, when every job has been done or tried. The app tells him if this hasn't happened.", {}, [], { again: true }),
  tool("set_tara_dates", "Save this year's TARA dates", "The 2027 dates for the TARA, read from https://esat-tmua.ac.uk/deadlines/ today. Only dates that are on that page for tests taken in autumn 2027. Never guess, and never use last year's.", {
    booking_opens: { ...DATE, description: "The day test booking opens." }, booking_closes: { ...DATE, description: "The last day to book." }, test_from: { ...DATE, description: "The first day of the October test window." }, test_to: { ...DATE, description: "The last day of it." },
  }, ["booking_opens", "booking_closes", "test_from", "test_to"], { again: true }),
  tool("get_tara", "See if ten new questions are needed", "Whether he needs ten new TARA questions, how he has done on each kind lately, and what the last ones were about.", {}, [], { read: true }),
  tool("save_tara", "Save ten TARA questions", "Save tomorrow's ten questions in the style of the TARA: five critical thinking, five problem solving, mixed up. Only when get_tara says new ones are needed. Each has one right answer out of five that you have worked out twice, needs no calculator and no knowledge of a subject, and is your own, never copied from a paper or website.", {
    questions: { type: "array", minItems: TEN, maxItems: TEN, items: { type: "object", additionalProperties: false, required: ["kind", "passage", "question", "options", "answer", "why", "hint", "about"], properties: {
      kind: { type: "string", enum: [...THINKING, ...SOLVING], description: `Critical thinking: ${THINKING.join(", ")}. Problem solving: ${SOLVING.join(", ")}. similar means matching information given in two forms.` },
      passage: { type: "string", maxLength: 620, description: "The argument or the facts. For critical thinking 70 to 95 words, like the real test, with something in it that isn't needed. For problem solving up to 70." },
      table: { type: "array", maxItems: 7, items: { type: "array", minItems: 2, maxItems: 5, items: { type: "string", maxLength: 24 } }, description: "A small table, first row the headings. At least two of the problem solving questions need a table or a chart." },
      chart: { type: "array", minItems: 2, maxItems: 7, items: { type: "object", additionalProperties: false, required: ["label", "value"], properties: { label: { type: "string", maxLength: 8 }, value: { type: "number", minimum: 0 } } }, description: "A bar chart, drawn with each bar's value on top." },
      question: { type: "string", maxLength: 140 },
      options: { type: "array", minItems: 5, maxItems: 5, items: { type: "string", maxLength: 110 }, description: "Numbers go in order, smallest first. In words, keep all five about as long as each other: the right one must not stand out as the longest." },
      answer: { type: "integer", minimum: 0, maximum: 4, description: "Which option is right, counting from 0." },
      why: { type: "string", maxLength: 240, description: "Why it is right, in one or two short plain sentences. Never call an option by a letter or number." },
      hint: { type: "string", maxLength: 110, description: "What he sees if he presses Hint: one short nudge towards the method or the thing to look at, best as a question. It must not give the answer away or rule out an option by name." },
      about: { type: "string", maxLength: 50, description: "What it is about, in a few words, so later ones don't repeat it." },
    } } },
  }, ["questions"], { again: true }),
  tool("save_test", "Save questions for a whole TARA test", `Save ${BATCH} questions towards his next whole test: all critical thinking or all problem solving, whichever get_night says. Only when get_night says they are needed, and once a night. The same rules and checks as save_tara, without hints.`, {
    questions: { type: "array", minItems: BATCH, maxItems: BATCH, items: { type: "object", additionalProperties: false, required: ["kind", "passage", "question", "options", "answer", "why", "about"], properties: {
      kind: { type: "string", enum: [...THINKING, ...SOLVING], description: `Critical thinking: ${THINKING.join(", ")}. Problem solving: ${SOLVING.join(", ")}. similar means matching information given in two forms.` },
      passage: { type: "string", maxLength: 620, description: "The argument or the facts. For critical thinking 70 to 95 words, like the real test, with something in it that isn't needed. For problem solving up to 70." },
      table: { type: "array", maxItems: 7, items: { type: "array", minItems: 2, maxItems: 5, items: { type: "string", maxLength: 24 } }, description: "A small table, first row the headings. At least two of the problem solving questions need a table or a chart." },
      chart: { type: "array", minItems: 2, maxItems: 7, items: { type: "object", additionalProperties: false, required: ["label", "value"], properties: { label: { type: "string", maxLength: 8 }, value: { type: "number", minimum: 0 } } }, description: "A bar chart, drawn with each bar's value on top." },
      question: { type: "string", maxLength: 140 },
      options: { type: "array", minItems: 5, maxItems: 5, items: { type: "string", maxLength: 110 }, description: "Numbers go in order, smallest first. In words, keep all five about as long as each other: the right one must not stand out as the longest." },
      answer: { type: "integer", minimum: 0, maximum: 4, description: "Which option is right, counting from 0." },
      why: { type: "string", maxLength: 240, description: "Why it is right, in one or two short plain sentences. Never call an option by a letter or number." },
      about: { type: "string", maxLength: 50, description: "What it is about, in a few words, so later ones don't repeat it." },
    } } },
  }, ["questions"], { again: true }),
  tool("add_not_now", "Add to the Not now list", "Life Right is his only app until 1 January 2028. Ideas for new features, apps or trackers go on this list instead of being built. He looks at it on the 1st of each month.", { idea: { type: "string", maxLength: 300, description: "The idea, in a short line." } }, ["idea"]),
];

/** A problem Claude can fix by calling again: its words are sent back as they are. */
class Fix extends Error {}

/** Reads questions Claude wrote, and sends back the first thing wrong with them. */
function readQuestions(given: unknown[], hints: boolean): { qs: TaraQ[]; about: string[] } {
  const about: string[] = [];
  const qs = (given as Args[]).map((v, i): TaraQ => {
    const at = `Question ${i + 1}: `, text = (k: string, max: number) => { const s = typeof v?.[k] === "string" ? line(v[k] as string) : ""; if (!s || s.length > max) throw new Fix(`${at}${k} must be 1 to ${max} characters.`); return s; };
    if (![...THINKING, ...SOLVING].includes(v?.kind as Kind)) throw new Fix(`${at}kind must be one of: ${[...THINKING, ...SOLVING].join(", ")}.`);
    const o = Array.isArray(v.options) ? v.options.map((x) => (typeof x === "string" ? line(x) : "")) : [];
    if (o.length !== 5 || o.some((x) => !x || x.length > 110) || new Set(o.map((x) => x.toLowerCase())).size !== 5) throw new Fix(`${at}options must be five different answers, 110 characters each at most.`);
    if (!Number.isInteger(v.answer) || (v.answer as number) < 0 || (v.answer as number) > 4) throw new Fix(`${at}answer must be 0 to 4.`);
    about.push(text("about", 50));
    const p = text("passage", 620), size = p.split(" ").length;
    if (THINKING.includes(v.kind as Kind) ? size < 60 || size > 105 : size > 80) throw new Fix(`${at}the passage is ${size} words. Critical thinking needs 70 to 95, problem solving at most 70.`);
    const rows = v.table as unknown, bars = v.chart as unknown;
    if (rows !== undefined && !(Array.isArray(rows) && rows.length >= 2 && rows.length <= 7 && rows.every((r) => Array.isArray(r) && r.length === rows[0].length && r.length >= 2 && r.length <= 5 && r.every((x) => typeof x === "string" && x.length <= 24)))) throw new Fix(`${at}table must be 2 to 7 rows of the same 2 to 5 short texts.`);
    if (bars !== undefined && !(Array.isArray(bars) && bars.length >= 2 && bars.length <= 7 && bars.every((b) => typeof b?.label === "string" && b.label.length <= 8 && typeof b.value === "number" && b.value >= 0 && Number.isFinite(b.value)))) throw new Fix(`${at}chart must be 2 to 7 bars, each with a short label and a value.`);
    const h = hints ? text("hint", 110) : "", right = o[v.answer as number].toLowerCase();
    if (right.length > 2 && h.toLowerCase().includes(right)) throw new Fix(`${at}the hint gives the answer away.`);
    return { k: v.kind as Kind, p, q: text("question", 140), o, a: v.answer as number, w: text("why", 240), ...(h ? { h } : {}), ...(rows ? { t: rows as string[][] } : {}), ...(bars ? { c: { bars: (bars as { label: string; value: number }[]).map((b): [string, number] => [b.label, b.value]) } } : {}) };
  });
  return { qs, about };
}

type Args = Record<string, unknown>;
type Ctx = { tree: Tree; now: number; today: DayKey };

const line = (s: string) => s.replace(/\s+/g, " ").trim();
const uid = () => randomBytes(8).toString("hex");
const hours = (min: number) => `${Math.floor(min / 60)}h ${min % 60}m`;

function dateOf(args: Args, otherwise: DayKey): DayKey {
  if (args.date === undefined || args.date === null || args.date === "") return otherwise;
  if (!isDay(args.date)) throw new Fix("date must be a real date written YYYY-MM-DD.");
  return args.date;
}
function subjectOf(args: Args): SubjectId {
  if (!isSubject(args.subject)) throw new Fix(`subject must be one of: ${SUBJECTS.map((s) => s.id).join(", ")}.`);
  return args.subject;
}
function words(args: Args, key: string, max: number, needed = false): string {
  const v = args[key];
  if (v !== undefined && v !== null && typeof v !== "string") throw new Fix(`${key} must be text.`);
  const s = line(v ?? "");
  if (needed && !s) throw new Fix(`${key} is required.`);
  return s.slice(0, max);
}

const exams = (tree: Tree, from: DayKey) => Object.values(tree.exams ?? {}).filter((e) => e.date >= from).sort((a, b) => a.date.localeCompare(b.date)).map((e) => `- ${e.title}${e.subject ? ` (${subjectName(e.subject)})` : ""}: ${e.date}, ${inDays(from, e.date)}`);
const grades = (tree: Tree) => SUBJECTS.map(({ id, name }) => {
  const all = Object.values(tree.grades ?? {}).filter((g) => g.subject === id).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
  return `- ${name}: ${all.length ? all.slice(-6).map((g) => [g.grade, g.score && `(${g.score})`, g.label, g.date].filter(Boolean).join(" ")).join("; ") : "none yet"}. Target ${tree.settings?.targets?.[id] ?? "A*"}.`;
});
const orNone = (l: string[]) => (l.length ? l : ["None."]);

/** The app isn't told when school breaks up, so an ordinary weekday must not be passed off as a school day. */
const known = (tree: Tree, day: DayKey) => Boolean(tree.days?.[day]?.kind) || kindOf(tree, day) === "rest";
const dayWords = (tree: Tree, day: DayKey) => (known(tree, day) ? `A ${kindOf(tree, day)} day.` : "A weekday. The app doesn't know the school holidays: if this date is in them (Christmas, half-term, Easter, summer) or is a bank holiday, count it as a rest day, otherwise as a school day.");

function getDay(args: Args, { tree, now, today }: Ctx): string {
  const day = dateOf(args, today);
  const d = tree.days?.[day] ?? {};
  const p = progressOn(tree, day, now);
  const habits = habitsOn(tree, day);
  const names = (on: boolean) => habits.filter((h) => isTicked(d, h.id) === on).map((h) => h.name).join(", ") || "none";
  const out = [`# ${longName(day)} ${day.slice(0, 4)}${day === today ? " (today, still going)" : ""}`, `${dayWords(tree, day)} ${d.submitted ? `He submitted it at ${clock24(d.submitted)} on ${dateName(dayAt(d.submitted))}.` : "He hasn't submitted it."}`, "", `## Habits: ${habits.filter((h) => isTicked(d, h.id)).length} of ${habits.length}`];
  if (!p.logged) out.push("Nothing was logged on this day.");
  else if (habits.length) out.push(`Top habit, ${habits[0].name}: ${p.topDone ? "kept" : "not ticked"}.`, `Done: ${names(true)}`, `Not ticked: ${names(false)}`);
  out.push("", "## Journal", d.journal?.trim() ? d.journal.trim().split("\n").map((l) => `> ${l}`).join("\n") : "Nothing written.");
  out.push("", "## To-dos", ...orNone(todosOn(tree, day).map((t) => `- [${t.done ? "x" : " "}] ${t.text}`)));
  const b = d.body ?? {};
  const facts = [b.slept && `slept ${hours(b.slept)}`, b.heart && `resting heart rate ${b.heart}`, b.steps && `${b.steps} steps`, ...Object.values(b.exercise ?? {}).map((e) => `${e.what} for ${e.mins} minutes`)].filter(Boolean);
  if (facts.length) out.push("", "## Health", facts.join(", "));
  const notes = Object.entries(tree.notes?.[day] ?? {});
  if (notes.length) out.push("", "## Notes you saved", ...notes.flatMap(([s, n]) => (n ? [`### ${subjectName(s as SubjectId)}`, n.summary, ...(n.solid?.length ? [`Solid: ${n.solid.join("; ")}`] : []), ...(n.open?.length ? [`Open: ${n.open.join("; ")}`] : [])] : [])));
  const r = tree.ratings?.[day];
  out.push("", "## Your mark", isThin(tree, day) && day < today ? "Not enough was logged to rate this day." : typeof r?.score === "number" ? `${r.score.toFixed(2)} out of 10${r.why ? `: ${r.why}` : ""}` : "None yet.");
  out.push("", `## Exams and tests coming up${day < today ? ` (counted from ${day})` : ""}`, ...orNone(exams(tree, day)), "", "## Grades", ...grades(tree));
  return out.join("\n");
}

function getProgress(args: Args, { tree, now, today }: Ctx): string {
  const days = args.days ?? 14;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 120) throw new Fix("days must be a whole number from 1 to 120.");
  const all = Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
  const rows = all.flatMap((day) => {
    const p = progressOn(tree, day, now);
    if (!p.logged) return [];
    const r = tree.ratings?.[day];
    return [`- ${day}: ${p.done} of ${p.total} habits and to-dos, top habit ${p.topDone ? "kept" : "not ticked"}, ${known(tree, day) ? `${kindOf(tree, day)} day` : "weekday"}${typeof r?.score === "number" ? `, rated ${r.score.toFixed(2)}` : ""}`];
  });
  const marks = all.filter((d) => !isThin(tree, d)).map((d) => tree.ratings?.[d]?.score).filter((s): s is number => typeof s === "number");
  const quiet = all.length - rows.length;
  return [`# Last ${days} days, to ${today}`, marks.length ? `Your marks: ${marks.length}, average ${(marks.reduce((a, b) => a + b, 0) / marks.length).toFixed(2)} out of 10.` : "No marks in this time.", "", ...orNone(rows), ...(quiet ? [`(${quiet} with nothing logged left out.)`] : []), "", "## Grades", ...grades(tree), "", "## Exams and tests", ...orNone(exams(tree, today))].join("\n");
}

type Part = { type: "text"; text: string } | { type: "image" | "audio"; data: string; mimeType: string };
/** The only files Claude can open: last week's newest two photos, and an answer waiting for its mark. */
async function open(name: string, { tree, today }: Ctx): Promise<Part[]> {
  const with_ = async (id: string, kind: "image" | "audio", text: string): Promise<Part[]> => {
    const f = await readFile(id);
    if (!f?.type.startsWith(`${kind}/`)) throw new Fix("That file isn't there any more.");
    return [{ type: "text", text }, { type: kind, data: f.bytes.toString("base64"), mimeType: f.type }];
  };
  if (name !== "get_answer") {
    const face = name === "get_face_photo", w = weekPhoto(tree, today, face ? "face" : "body");
    if (!w) return [{ type: "text", text: "Photos are only marked in the three days after a Sunday. Nothing to do today." }];
    if (tree.faces?.[w.sunday]?.[face ? "face" : "posture"] !== undefined) return [{ type: "text", text: `The week to ${w.sunday} is already marked.` }];
    return w.id ? with_(w.id, "image", `His ${face ? "face" : "standing"} photo from ${w.day}, for the week to ${w.sunday}.`) : [{ type: "text", text: `He took no ${face ? "face" : "standing"} photo in the week to ${w.sunday}.` }];
  }
  const next = toMark(tree, today);
  return next ? with_(next.id, "audio", `Date ${next.day}. ${next.secs} seconds. The question: ${asked(next)}`) : [{ type: "text", text: "No answer is waiting to be marked." }];
}

/** What a tool wants to say, and what it wants written. */
function act(name: string, args: Args, ctx: Ctx): { say: string; writes?: Writes } {
  const { tree, now, today } = ctx;
  switch (name) {
    case "get_day":
      return { say: getDay(args, ctx) };
    case "get_progress":
      return { say: getProgress(args, ctx) };
    case "rate_day": {
      const day = dateOf(args, addDays(today, -1));
      if (day >= today) throw new Fix(`A day can only be rated once it is over. Today is ${today}.`);
      if (typeof args.score !== "number" || !(args.score >= 0 && args.score <= 10)) throw new Fix("score must be a number from 0 to 10, with two decimal places.");
      if (isThin(tree, day)) return { say: `Too little was logged on ${day} to rate it, so no mark was kept. That's fine: don't try again and don't give a small one.` };
      const why = words(args, "why", 300);
      const score = Math.round(args.score * 100) / 100;
      const h = args.study_hours;
      if (h !== undefined && !(typeof h === "number" && h >= 0 && h <= 16)) throw new Fix("study_hours must be a number from 0 to 16, or left out.");
      const by: Partial<Record<SubjectId, number>> = {};
      for (const [k, id] of [["maths_hours", "maths"], ["physics_hours", "physics"], ["economics_hours", "econ"]] as const) {
        const n = args[k];
        if (n === undefined) continue;
        if (!(typeof n === "number" && n >= 0 && n <= 16)) throw new Fix(`${k} must be a number from 0 to 16, or left out.`);
        if (n) by[id] = Math.round(n * 2) / 2;
      }
      const split = Object.values(by).reduce((a, b) => a + b, 0), total = typeof h === "number" ? Math.max(split, Math.round(h * 2) / 2) : split;
      if (total > 16) throw new Fix("That is more than 16 hours in one day. Check the subjects.");
      const study = typeof h === "number" || split ? total : undefined;
      return { say: `Rated ${day}: ${score.toFixed(2)} out of 10.`, writes: { [`ratings/${day}`]: { score, at: now, ...(why ? { why } : {}), ...(study !== undefined ? { study } : {}), ...(split ? { by } : {}), ...(typeof args.school === "boolean" ? { school: args.school } : {}) } } };
    }
    case "rate_face":
    case "rate_posture": {
      const face = name === "rate_face", w = weekPhoto(tree, today, face ? "face" : "body"), day = w?.sunday ?? "", found: Signs = {};
      if (!w?.id) throw new Fix("There is no photo to mark. Call the tool that opens it first.");
      for (const k of face ? ([...FACE_SIGNS, "spots", "redness"] as const) : ([...POSTURE_SIGNS, ...BODY_SIGNS] as const)) {
        const v = args[k], most = k === "spots" ? 4 : 3;
        if (v === undefined || v === null) continue;
        if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > most) throw new Fix(`${k} must be a whole number from 0 to ${most}, or left out.`);
        found[k] = v as number;
      }
      const mark = face ? faceMark(found) : postureMark(found), key = face ? "face" : "posture";
      if (mark === undefined) throw new Fix("Too few signs to work anything out. If the photo really doesn't show them, leave it unmarked.");
      const hold = face ? undefined : holdMark(found);
      return { say: `Marked the week to ${day}: ${key}${hold === undefined ? "" : " and body"}. He only sees it in words, against his own usual.`, writes: { [`faces/${day}/${key}`]: mark, ...(hold === undefined ? {} : { [`faces/${day}/body`]: hold }), [`faces/${day}/at`]: now, ...Object.fromEntries(Object.entries(found).map(([k, v]) => [`faces/${day}/signs/${k}`, v])) } };
    }
    case "mark_answer": {
      const day = dateOf(args, ""), a = tree.oxford?.answers?.[day];
      if (!a) throw new Fix("There is no answer from that day. Use the date get_answer gave you.");
      if (!Number.isInteger(args.score) || (args.score as number) < 0 || (args.score as number) > 10) throw new Fix("score must be a whole number from 0 to 10.");
      return { say: `Marked the answer from ${day}: ${args.score} out of 10.`, writes: { [`oxford/answers/${day}/review`]: { score: args.score, said: words(args, "said", 4000), good: words(args, "good", 300, true), better: words(args, "better", 300, true), ...(!a.follow && words(args, "next", 160) ? { next: words(args, "next", 160) } : {}), at: now } } };
    }
    case "save_lesson_notes": {
      const day = dateOf(args, today);
      const subject = subjectOf(args);
      const points = (k: string) => {
        const v = args[k] ?? [];
        if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw new Fix(`${k} must be a list of short strings.`);
        return (v as string[]).map((x) => line(x).slice(0, 400)).filter(Boolean).slice(0, 8);
      };
      return { say: `Saved ${subjectName(subject)} notes for ${day}.`, writes: { [`notes/${day}/${subject}`]: { summary: words(args, "summary", 1200, true), solid: points("solid"), open: points("open"), at: now } } };
    }
    case "add_grade": {
      const subject = subjectOf(args);
      const grade = String(args.grade ?? "").trim().toUpperCase();
      if (!GRADES.includes(grade)) throw new Fix(`grade must be one of: ${GRADES.join(", ")}.`);
      const date = dateOf(args, today);
      if (date > today) throw new Fix(`date can't be in the future (today is ${today}).`);
      const score = words(args, "score", 40);
      return { say: `Recorded ${subjectName(subject)} ${grade} for ${date}.`, writes: { [`grades/${uid()}`]: { subject, grade, date, label: words(args, "label", 120), ...(score ? { score } : {}), ...(args.timed === true ? { timed: true } : {}), at: now } } };
    }
    case "set_exam": {
      const title = words(args, "title", 120, true);
      const same = Object.entries(tree.exams ?? {}).filter(([, e]) => e.title.trim().toLowerCase() === title.toLowerCase());
      if (!args.date) {
        if (!same.length) throw new Fix(`There is no exam called "${title}" to remove. Give a date to add it.`);
        return { say: `Removed "${title}".`, writes: Object.fromEntries(same.map(([id]) => [`exams/${id}`, null])) };
      }
      const date = dateOf(args, today);
      const subject = args.subject ? subjectOf(args) : same[0]?.[1].subject;
      return { say: `${same.length ? "Changed" : "Added"} "${title}" on ${date}, ${inDays(today, date)}.`, writes: { [`exams/${same[0]?.[0] ?? uid()}`]: { title, date, ...(subject ? { subject } : {}), at: now } } };
    }
    case "list_todos":
      return { say: [today, addDays(today, 1)].flatMap((d, i) => [`## ${i ? "Tomorrow" : "Today"}`, ...orNone(todosOn(tree, d).map((t) => `- [${t.done ? "x" : " "}] ${t.text} (id ${d}/${t.slot})`))]).join("\n") };
    case "complete_todo": {
      const [day, slot] = String(args.id ?? "").split("/");
      const t = isDay(day) ? todosOn(tree, day).find((x) => x.slot === slot) : undefined;
      if (!t || !isOpen(day, now)) throw new Fix("There is no open to-do with that id. Call list_todos for the current ones.");
      const done = args.done !== false;
      return { say: `${done ? "Ticked" : "Unticked"}: "${t.text}".`, writes: { [`todos/${day}/${slot}/done`]: done ? now : null } };
    }
    case "get_night": {
      const past = [3, 2, 1].map((n) => addDays(today, -n)), out = [`# Tonight, ${longName(today)}`];
      const rate = past.filter((d) => !isThin(tree, d) && (typeof tree.ratings?.[d]?.score !== "number" || (tree.days?.[d]?.submitted ?? 0) > tree.ratings[d].at));
      out.push("", "## Days to rate", ...orNone(rate.map((d) => `- ${d}${tree.ratings?.[d] ? " (he submitted it after your last mark, so mark it again)" : ""}`)));
      const wants = (which: "face" | "body") => { const w = weekPhoto(tree, today, which); return Boolean(w?.id) && tree.faces?.[w!.sunday]?.[which === "face" ? "face" : "posture"] === undefined; };
      out.push("", "## Last week's photos", ...orNone([...(wants("face") ? ["- The face photo needs marking: get_face_photo, then rate_face."] : []), ...(wants("body") ? ["- The standing photo needs marking: get_posture_photo, then rate_posture."] : [])]));
      const ans = toMark(tree, today);
      out.push("", "## Spoken answer", ans ? `- One from ${ans.day} is waiting. ${ans.follow ? "It was a follow-up, so give no `next`." : "Give a `next` with it."}` : "None.");
      out.push("", "## Ten TARA questions for the app", setIsFresh(tree, today) ? "Not needed: he hasn't started the last ten." : "Needed. Call get_tara first.");
      const next = testNeeds(tree), left = tree.oxford?.draft?.qs.length ?? 0;
      out.push("", `## ${BATCH} questions for his next whole test`, next ? `Needed. He has ${left} of ${PART * 2} so far. Write ${BATCH} ${next === "thinking" ? "critical thinking" : "problem solving"} questions, all of that sort, and save them with save_test. Same rules, same checks and same fields as the ten TARA questions, but no hints. Use ${next === "thinking" ? "at least five kinds" : "all three kinds, and give at least four of them a table or a chart"}. Do this after the ten.` : "Not needed: a whole test is waiting for him.");
      const d = tree.oxford?.dates, look = today >= "2027-05-01" && today <= "2027-09-30" && (!d || now - d.at > 7 * 86_400_000);
      out.push("", "## This year's TARA dates", look ? `Look at https://esat-tmua.ac.uk/deadlines/ and ${d ? "check the saved ones are still right" : "save them with set_tara_dates if the dates for autumn 2027 are out"}.` : "Nothing to do.");
      return { say: out.join("\n") };
    }
    case "finish_night":
      return { say: "Noted. Good night.", writes: { "settings/night": today } };
    case "set_tara_dates": {
      const [opens, closes, from, to] = ["booking_opens", "booking_closes", "test_from", "test_to"].map((k) => { const v = args[k]; if (!isDay(v)) throw new Fix(`${k} must be a real date written YYYY-MM-DD.`); return v; });
      if (!(opens < closes && closes < from && from <= to) || opens < "2027-05-01" || to > "2027-11-30") throw new Fix("Those don't look like the dates for autumn 2027. Booking has to open, then close, before the test. Check the page again.");
      return { say: "Saved. It counts down on his morning screen.", writes: { "oxford/dates": { opens, closes, from, to, at: now } } };
    }
    case "get_tara": {
      const weak = weakSpots(tree);
      return { say: [setIsFresh(tree, today) ? "He hasn't started the last ten you wrote, so no new ones are needed. Don't call save_tara." : "Ten new questions are needed.", "", "## How he has done lately", ...orNone(weak.map((w) => `- ${w.kind} (${KINDS[w.kind]}): ${w.right} of ${w.of} right`)), "", "## Already used, don't repeat", ...orNone((tree.oxford?.asked ?? []).slice(-60).map((x) => `- ${x}`))].join("\n") };
    }
    case "save_tara": {
      if (setIsFresh(tree, today)) return { say: "He hasn't started the last ten, so these weren't kept. Nothing more to do." };
      const given = args.questions;
      if (!Array.isArray(given) || given.length !== TEN) throw new Fix(`questions must be a list of exactly ${TEN}.`);
      const { qs, about } = readQuestions(given, true);
      const thinking = qs.filter((q) => THINKING.includes(q.k)).length;
      if (thinking !== TEN / 2) throw new Fix(`Half must be critical thinking and half problem solving. These have ${thinking} critical thinking.`);
      if (Math.max(...[0, 1, 2, 3, 4].map((n) => qs.filter((q) => q.a === n).length)) > 4) throw new Fix("Too many share the same answer position. Move the right answers around.");
      const long = qs.filter((q) => THINKING.includes(q.k) && q.o.every((o, i) => i === q.a || o.length < q.o[q.a].length)).length;
      if (long > 1) throw new Fix(`In ${long} of the critical thinking questions the right answer is the longest, which gives it away. Even the lengths out.`);
      if (qs.filter((q) => q.t || q.c).length < 2) throw new Fix("At least two of the problem solving questions need a table or a chart.");
      return { say: "Saved ten questions.", writes: { "oxford/set": { id: uid(), at: now, qs }, ...(tree.oxford?.set ? { "oxford/prev": tree.oxford.set } : {}), "oxford/asked": [...(tree.oxford?.asked ?? []), ...about].slice(-120) } };
    }
    case "save_test": {
      const next = testNeeds(tree), given = args.questions, had = tree.oxford?.draft;
      if (!next) return { say: "A whole test is already waiting for him, so these weren't kept. Nothing more to do." };
      if (!Array.isArray(given) || given.length !== BATCH) throw new Fix(`questions must be a list of exactly ${BATCH}.`);
      const { qs, about } = readQuestions(given, false), want = next === "thinking" ? THINKING : SOLVING;
      if (!qs.every((q) => want.includes(q.k))) throw new Fix(`All ${BATCH} must be ${next === "thinking" ? "critical thinking" : "problem solving"} this time: ${want.join(", ")}.`);
      if (Math.max(...[0, 1, 2, 3, 4].map((n) => qs.filter((q) => q.a === n).length)) > 4) throw new Fix("Too many share the same answer position. Move the right answers around.");
      if (next === "thinking" && qs.filter((q) => q.o.every((o, i) => i === q.a || o.length < q.o[q.a].length)).length > 1) throw new Fix("In more than one the right answer is the longest, which gives it away. Even the lengths out.");
      if (next === "solving" && qs.filter((q) => q.t || q.c).length < 4) throw new Fix("At least four need a table or a chart.");
      const all = [...(had?.qs ?? []), ...qs], id = had?.id ?? uid(), whole = all.length >= PART * 2;
      return { say: whole ? "Saved. That is a whole test, and it is ready for him." : `Saved. ${all.length} of ${PART * 2} so far. The rest are for the next nights: don't call this again tonight.`, writes: { ...(whole ? { "oxford/test": { id, at: now, qs: all }, "oxford/draft": null } : { "oxford/draft": { id, qs: all } }), "oxford/asked": [...(tree.oxford?.asked ?? []), ...about].slice(-120) } };
    }
    case "add_not_now": {
      const text = words(args, "idea", 300, true);
      return { say: `On the Not now list: "${text}". He looks at it on the 1st of each month.`, writes: { [`notnow/${uid()}`]: { text, at: now, by: "claude" } } };
    }
    default:
      throw new Fix("Unknown tool.");
  }
}

export const hasTool = (name: string) => TOOLS.some((t) => t.name === name);

export async function callTool(name: string, given: unknown): Promise<{ content: Part[]; isError?: true }> {
  try {
    const args = given && typeof given === "object" && !Array.isArray(given) ? (given as Args) : {};
    const known = Object.keys(TOOLS.find((t) => t.name === name)?.inputSchema.properties ?? {});
    const extra = Object.keys(args).filter((k) => !known.includes(k));
    if (extra.length) throw new Fix(`Unknown argument: ${extra.join(", ")}. Allowed: ${known.join(", ") || "none"}.`);
    const now = Date.now();
    const ctx = { tree: await load(), now, today: dayAt(now) };
    if (["get_face_photo", "get_posture_photo", "get_answer"].includes(name)) return { content: await open(name, ctx) };
    const { say, writes } = act(name, args, ctx);
    if (writes) await write(writes);
    return { content: [{ type: "text", text: say }] };
  } catch (e) {
    if (!(e instanceof Fix)) console.error("connector:", e instanceof Error ? e.message : "failed");
    return { content: [{ type: "text", text: e instanceof Fix ? e.message : "The app couldn't be reached just now. Try again in a minute." }], isError: true };
  }
}
