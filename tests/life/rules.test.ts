import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, closesAt, dayAt, isMorning, isOpen, londonMs } from "../../src/life/rules/days.ts";
import { canChangeHabits, habitsOn, kindOf, nextChange, progressOn, talksOf, stepOf } from "../../src/life/rules/habits.ts";
import { applyWrites, todosOn, writesFor, type Op } from "../../src/life/rules/ops.ts";
import { lookVars, skyAt } from "../../src/life/rules/look.ts";
import { sunTimes } from "../../src/life/rules/sun.ts";
import { morningScore, studied } from "../../src/life/rules/rate.ts";
import { iconFor } from "../../src/life/rules/icons.ts";
import { readHealth } from "../../src/life/rules/apple.ts";
import { weeklyPattern } from "../../src/life/rules/pattern.ts";
import { DATES, asked, datesNow, growth, questionNow, questionOf, taraNext, toMark } from "../../src/life/rules/oxford.ts";
import { inPlace } from "../../src/life/rules/youtube.ts";
import { faceMark, holdMark, lastNight, morningMarks, postureMark, restingHeart, weekPhoto } from "../../src/life/rules/face.ts";
import { BANK } from "../../src/life/rules/tara-bank.ts";
import { SOLVING, THINKING, dueAgain, hintFor, picksOn, setFor, setIsFresh, weakSpots, wrongIn } from "../../src/life/rules/tara.ts";
import { splitOn, weekOf } from "../../src/life/rules/week.ts";
import { FEEDS, storyIn } from "../../src/life/rules/news.ts";
import { isS, type Dot } from "../../src/life/rules/draw.ts";
import { stillToDo } from "../../src/life/rules/tonight.ts";
import { doneLifts, forgotten, lastSets, liveLift, newBests, volume } from "../../src/life/rules/gym.ts";
import { submitsItself } from "../../src/life/rules/rate.ts";
import type { Tree } from "../../src/life/rules/types.ts";

const list = Array.from({ length: 15 }, (_, i) => ({ id: `h${i}`, name: `Habit ${i}` }));
const D = "2027-01-05";
const base: Tree = { habits: { "2027-01-01": { from: "2027-01-01", at: 1, list } } };
let n = 0;
type NoId<T> = T extends unknown ? Omit<T, "id" | "t"> : never;
const run = (tree: Tree, t: number, op: NoId<Op>, now = t) => { const r = writesFor(tree, { ...op, id: `o${n++}`, t } as Op, now); return "refused" in r ? r.refused : applyWrites(tree, r.writes); };
const must = (r: Tree | string) => { assert.notEqual(typeof r, "string", String(r)); return r as Tree; };
const noon = londonMs(D, "12:30");

test("the day turns at four, and yesterday closes at midday", () => {
  assert.equal(dayAt(londonMs("2027-01-06", "03:59")), D);
  assert.equal(dayAt(londonMs("2027-01-06", "04:00")), "2027-01-06");
  assert.equal(isOpen(D, londonMs("2027-01-06", "11:59")), true);
  assert.equal(isOpen(D, londonMs("2027-01-06", "12:00")), false);
  assert.equal(isOpen("2027-01-06", noon), false);
  assert.equal(new Date(closesAt("2027-07-01")).toISOString(), "2027-07-02T11:00:00.000Z"); // summer time
});

test("a perfect day is neon with a crown", () => {
  let t = base;
  for (const h of list) t = must(run(t, noon, { do: "tick", day: D, habit: h.id, on: true }));
  const p = progressOn(t, D, noon);
  assert.deepEqual([p.done, p.step, p.crown, p.look], [15, 5, true, "done"]);
});

test("missing the top habit means no crown, whatever the rest", () => {
  let t = base;
  for (const h of list.slice(1)) t = must(run(t, noon, { do: "tick", day: D, habit: h.id, on: true }));
  const p = progressOn(t, D, noon);
  assert.deepEqual([p.done, p.step, p.crown], [14, 4, false]);
});

test("a day never logged is blank, not zero", () => {
  assert.equal(progressOn(base, D, londonMs("2027-01-08")).look, "blank");
  assert.equal(morningScore(base, "2027-01-06", londonMs("2027-01-06", "08:00")), null);
  assert.equal(stepOf(0, 15), 0);
});

test("ticks: late ones are refused, offline ones keep their time, the newest wins", () => {
  assert.equal(run(base, londonMs("2027-01-06", "12:01"), { do: "tick", day: D, habit: "h1", on: true }), "closed");
  const late = londonMs("2027-01-07", "18:00");
  let t = must(run(base, noon, { do: "tick", day: D, habit: "h1", on: true }, late));
  assert.ok(t.days![D].ticks!.h1 > 0);
  t = must(run(t, noon + 5000, { do: "tick", day: D, habit: "h1", on: false }));
  t = must(run(t, noon + 1000, { do: "tick", day: D, habit: "h1", on: true }));
  assert.ok(t.days![D].ticks!.h1 < 0);
  assert.equal(run(base, noon, { do: "tick", day: D, habit: "nope", on: true }), "no-habit");
});

test("submitting needs words, works for yesterday until midday, and never loses any", () => {
  assert.equal(run(base, noon, { do: "submit", day: D, text: "  " }), "empty");
  const am = londonMs("2027-01-06", "10:00");
  let t = must(run(base, am, { do: "submit", day: D, text: "Good one." }));
  assert.equal(t.days![D].submitted, am);
  t = must(run(t, am - 60_000, { do: "journal", day: D, text: "From the laptop." }, am));
  assert.equal(t.days![D].journal, "Good one.\n\nFrom the laptop.");
  assert.equal(run(base, londonMs("2027-01-06", "12:00"), { do: "submit", day: D, text: "x" }), "closed");
});

test("to-dos: up to fifteen lines, for today and tomorrow only", () => {
  const next = addDays(D, 1);
  let t = must(run(base, noon, { do: "todo", day: next, slot: "a", text: " Essay  plan " }));
  assert.equal(todosOn(t, next)[0].text, "Essay plan");
  assert.equal(run(t, noon, { do: "todo-tick", day: next, slot: "a", on: true }), "closed");
  t = must(run(t, londonMs(next, "09:00"), { do: "todo-tick", day: next, slot: "a", on: true }));
  assert.ok(todosOn(t, next)[0].done);
  assert.equal(run(base, noon, { do: "todo", day: addDays(D, 2), slot: "a", text: "x" }), "closed");
  assert.equal(run(base, noon, { do: "todo", day: next, slot: "p" as "a", text: "x" }), "bad");
  assert.equal(todosOn(must(run(base, noon, { do: "todo", day: next, slot: "o", text: "Fifteenth" })), next).length, 1);
});

test("what he did today comes off tomorrow, and what he didn't stays", () => {
  const next = addDays(D, 1), names = (t: Tree) => todosOn(t, next).map((x) => x.text);
  let t = base;
  for (const [day, slot, text] of [[D, "a", "Essay"], [D, "b", "Pack"], [next, "a", "essay"], [next, "b", "Pack"], [next, "c", "Run"]] as const) t = must(run(t, noon, { do: "todo", day, slot, text }));
  const did = must(run(t, noon, { do: "todo-tick", day: D, slot: "a", on: true }));
  assert.deepEqual(names(did), ["Pack", "Run"]);
  const undone = must(run(did, noon, { do: "todo-tick", day: D, slot: "a", on: false }));
  assert.deepEqual(names(undone).sort(), ["Essay", "Pack", "Run"], "a tick by mistake gives it back");
  assert.equal(undone.todos![D].a!.carried, undefined);
  // Written for tomorrow after doing it today: he wants it again.
  assert.deepEqual(names(must(run(did, noon, { do: "todo", day: next, slot: "a", text: "Essay" }))), ["Essay", "Pack", "Run"]);
  // Yesterday's ticked late, when today's copy is already done: that one counts, so it stays.
  const both = must(run(t, londonMs(next, "09:00"), { do: "todo-tick", day: next, slot: "a", on: true }));
  assert.deepEqual(names(must(run(both, londonMs(next, "09:30"), { do: "todo-tick", day: D, slot: "a", on: true }))), ["essay", "Pack", "Run"]);
});

test("habits change only on the 1st, except before the year starts and the first time", () => {
  const op = { do: "habits" as const, list: list.slice(0, 3) };
  assert.equal(run(base, noon, op), "not-the-first");
  assert.equal(nextChange(noon), "2027-02-01");
  const feb = londonMs("2027-02-01", "09:00");
  const t = must(run(base, feb, op));
  assert.equal(progressOn(t, "2027-01-20", feb).total, 15);
  assert.equal(progressOn(t, "2027-02-02", feb).total, 3);
  assert.equal(canChangeHabits({}, noon), true);
  assert.equal(canChangeHabits(base, londonMs("2026-12-30", "12:00")), true);
  assert.equal(run({}, noon, { do: "habits", list: [...list, { id: "x", name: "one more" }] }), "bad");
});

test("Oxford: only dates that are out are counted, and every one has its page", () => {
  for (const d of DATES) { assert.match(d.link, /^https:\/\/([\w-]+\.)*(ox\.ac\.uk|ucas\.com|esat-tmua\.ac\.uk)\//); assert.ok(d.date ? !d.last : d.last); }
  const said = (q: number, marked: boolean, next?: string) => ({ id: "a".repeat(24), secs: 60, at: 1, q, ...(marked ? { review: { score: 6, said: "x", good: "x", better: "x", at: 1, ...(next ? { next } : {}) } } : {}) });
  const with_ = (a: object, day = "2027-01-04") => ({ ...base, oxford: { answers: { [day]: a } } }) as Tree;
  assert.equal(questionNow(base, D).q, 0);
  assert.equal(questionNow(with_(said(3, false)), "2027-01-04").q, 3, "the same one all day");
  assert.equal(questionNow(with_(said(3, false)), D).q, 103, "a puzzle the day after a talking point, marked or not");
  assert.equal(questionNow(with_(said(103, true)), D).q, 4, "and then the next talking point");
  assert.equal(questionNow(with_({ ...said(3, false), secs: 4 }), D).q, 3, "a slip of the thumb doesn't use one up");
  const f = questionNow(with_(said(3, true, "Who loses?")), D);
  assert.deepEqual([f.q, f.text, f.follow], [3, "Who loses?", "Who loses?"], "Claude's follow-up comes first");
  const done = with_({ ...said(3, true), follow: "Who loses?" });
  assert.deepEqual([questionNow(done, D).q, asked({ ...done.oxford!.answers!["2027-01-04"], day: "2027-01-04" })], [103, "Who loses?"], "and is never followed up itself");
  assert.equal(new Set(Array.from({ length: 25 }, (_, i) => questionOf(100 + i))).size, 25);
  assert.equal(toMark(with_(said(3, false), "2027-01-03"), D)?.day, "2027-01-03", "a missed night is made up");
  assert.equal(toMark(with_(said(3, false), "2027-01-01"), D), undefined, "but not for ever");
  assert.deepEqual(growth({ ...base, oxford: { answers: { "2027-01-03": said(1, true) }, tara: { "2027-01-03": { set: "b0", picks: "0123401234", right: 4, done: 1 }, [D]: { set: "b1", picks: "0123401234", right: 4, done: 1 } } } }, D).map((x) => x.n), [0, 2, 2, 3]);
  assert.notEqual(questionOf(3), questionOf(4));
  assert.equal(run(base, noon, { do: "now", item: "p1", text: "x", date: "soon" }), "bad");
  assert.equal(must(run(base, noon, { do: "now", item: "p1", text: "A talk" })).oxford!.now!.p1.text, "A talk");
});

test("YouTube: only he approves, only what is waiting, and only approved videos can be marked posted", () => {
  const v = (state: "making" | "review" | "approved") => ({ ...base, youtube: { videos: { v1: { channel: "c1", title: "T", at: 1, state } } } });
  assert.equal(must(run(v("review"), noon, { do: "approve", video: "v1" })).youtube!.videos!.v1.state, "approved");
  assert.equal(must(run(v("making"), noon, { do: "approve", video: "v1" })).youtube!.videos!.v1.state, "making");
  assert.equal(must(run(v("review"), noon, { do: "posted", video: "v1" })).youtube!.videos!.v1.state, "review");
  const back = must(run(v("review"), noon, { do: "change", video: "v1", text: "Slower" })).youtube!.videos!.v1;
  assert.deepEqual([back.state, Object.values(back.fix!)], ["making", ["Slower"]]);
  assert.equal(run(v("review"), noon, { do: "approve", video: "nope" }), "bad");
});

test("five places for videos: what needs him first, then the furthest along", () => {
  const v = (pct: number, at: number) => ({ channel: "c1", title: `T${at}`, at, pct, state: "making" as const });
  const t = { ...base, youtube: { videos: { a: v(20, 1), b: v(40, 2), c: v(20, 3), d: v(20, 4), e: v(25, 5), f: { ...v(100, 6), state: "review" as const }, g: { ...v(100, 0), state: "posted" as const } } } };
  assert.deepEqual(inPlace(t).map((x) => x.id), ["f", "b", "e", "a", "c"]);
  t.youtube.videos.d.pct = 60;
  assert.deepEqual(inPlace(t).map((x) => x.id), ["f", "d", "b", "e", "a"], "one that overtakes goes above");
});

test("face, body and posture: signs from one photo a week, shown in words against his own usual", () => {
  assert.equal(faceMark({ eyelids: 0, red_eyes: 0, puffy_eyes: 0, dark_circles: 0, pale: 0, mouth_down: 0, spots: 0, redness: 0 }), 10);
  assert.equal(faceMark({ eyelids: 1, pale: 1 }), undefined, "too few signs say nothing");
  assert.equal(postureMark({ head_tilt: 1, shoulders_uneven: 1, shoulders_rounded: 2, leaning: 0 }), 7);
  assert.equal(holdMark({ slumped: 1, shoulders_raised: 0, stiff: 1, worn_out: 0 }), 8.5);
  const p = (id: string) => ({ photos: { face: { id, w: 3, h: 4, at: 1 } } }), t: Tree = { ...base, days: { "2027-01-06": p("wed"), "2027-01-08": p("fri"), "2027-01-11": p("mon") } };
  assert.deepEqual(weekPhoto(t, "2027-01-11", "face"), { sunday: "2027-01-10", day: "2027-01-08", id: "fri" }, "the newest of the week that ended, never this week's");
  assert.equal(weekPhoto(t, "2027-01-13", "face")?.id, "fri");
  assert.equal(weekPhoto(t, "2027-01-14", "face"), null, "three days to catch up, then it is let go");
  assert.deepEqual(weekPhoto(t, "2027-01-11", "body"), { sunday: "2027-01-10" });
  const tired = { eyelids: 2, red_eyes: 1, puffy_eyes: 1, dark_circles: 2, spots: 4 }, faces = { "2027-01-10": { signs: { eyelids: 0, red_eyes: 0, puffy_eyes: 0 }, at: 1 }, "2027-01-17": { signs: { ...tired, head_tilt: 1, leaning: 0, shoulders_rounded: 0 }, at: 1 } };
  const at = (d: string) => morningMarks({ ...base, faces }, d).map((m) => m.score);
  assert.deepEqual(at("2027-01-18"), [3, null, 8.4], "two clear signs are a 3, and spots don't count");
  assert.deepEqual(at("2027-01-23"), at("2027-01-18"), "the same until the next Monday");
  assert.deepEqual(at("2027-01-12"), [10, null, null]);
  assert.deepEqual(at("2027-02-10"), [null, null, null], "an old week is let go");
  const body: Tree = { habits: { a: { from: "2027-01-01", at: 1, list: [{ id: "g", name: "Gym Schedule" }, { id: "w", name: "1 Gallon Water" }, { id: "s", name: "Over 10,000 Steps" }, { id: "p", name: "No Phone When Walking" }] } }, days: { [D]: { ticks: { g: 5, p: 5 } } } };
  assert.equal(morningMarks(body, addDays(D, 1))[1].score, 3.3, "one of the three for his body, and phones aren't");
});

test("coming back after missing the top habit gets its own mark", () => {
  const on = (days: string[]) => ({ ...base, days: Object.fromEntries(days.map((d) => [d, { ticks: { h0: 1 } }])) }) as Tree;
  const back = (days: string[], d: string) => progressOn(on(days), d, noon).back;
  assert.deepEqual([back(["2027-01-04"], "2027-01-04"), back(["2027-01-03", "2027-01-04"], "2027-01-04"), back(["2027-01-01"], "2027-01-01"), back([], "2027-01-04")], [true, false, false, false]);
});

test("sleep is last night's, never an older one", () => {
  const t: Tree = { ...base, days: { [addDays(D, -1)]: { body: { slept: 420, sleepScore: 70 } } } };
  assert.deepEqual(lastNight(t, D), { slept: undefined, score: undefined });
  assert.deepEqual(lastNight({ ...base, days: { [D]: { body: { slept: 480, sleepScore: 88 } } } }, D), { slept: 480, score: 88 });
  assert.deepEqual(lastNight({ ...base, days: { [D]: { body: { slept: 408 } } } }, D), { slept: 408, score: 80 }, "Apple's sleep gets a score without WHOOP");
  assert.deepEqual([restingHeart({ ...base, days: { [addDays(D, -2)]: { body: { heart: 54 } } } }, D), restingHeart({ ...base, days: { [addDays(D, -8)]: { body: { heart: 54 } } } }, D)], [54, undefined]);
});

test("to-dos count towards the day as much as habits", () => {
  const t = must(run(must(run(base, noon, { do: "todo", day: D, slot: "a", text: "Haircut" })), noon, { do: "todo-tick", day: D, slot: "a", on: true })), p = progressOn(t, D, noon);
  assert.deepEqual([p.done, p.total, p.logged], [1, list.length + 1, true]);
  let all = must(run(base, noon, { do: "todo", day: D, slot: "a", text: "Haircut" }));
  for (const h of list) all = must(run(all, noon, { do: "tick", day: D, habit: h.id, on: true }));
  assert.equal(progressOn(all, D, noon).step, 4, "every habit but a to-do left is not a perfect day");
});

test("lifting: starts from last time, keeps only sets he did, and knows a new best", () => {
  const go = (t: Tree, item: string, day: string, h: string, sets: [number, number, 0 | 1][], end = true) => must(run(t, londonMs(day, "20:00"), { do: "lift", item, lift: { name: "Push", day, from: londonMs(day, h), ...(end ? { to: londonMs(day, "19:00") } : {}), moves: [{ name: "Bench press", sets }] } }));
  let t = go(base, "l1", "2027-01-02", "18:00", [[60, 8, 1], [60, 7, 1], [60, 6, 0]]);
  assert.deepEqual(lastSets(t, "bench PRESS"), [[60, 8, 1], [60, 7, 1]]);
  assert.deepEqual([volume(doneLifts(t)[0]), newBests(t, doneLifts(t)[0]).length, t.days!["2027-01-02"].body!.exercise!.l1.mins], [900, 0, 60]);
  t = go(t, "l2", "2027-01-04", "18:00", [[62.5, 6, 1]]);
  assert.deepEqual(newBests(t, doneLifts(t)[1]).map((b) => b.set[0]), [62.5]);
  t = go(t, "l3", D, "18:30", [[62.5, 6, 0]], false);
  assert.equal(liveLift(t, londonMs(D, "20:00"))!.id, "l3");
  assert.equal(liveLift(t, londonMs(D, "23:30")), undefined);
  assert.equal(run(base, noon, { do: "lift", item: "x", lift: { name: "Push", day: D, from: noon - 1000, moves: [{ name: "a", sets: [[-1, 5, 1]] }] } }), "bad");
});

test("hours with no subject go under the rest", () => {
  const t = { ...base, ratings: { "2027-01-05": { at: 1, study: 2, school: true }, "2027-01-06": { at: 1, study: 2, school: false } } };
  assert.deepEqual([studied(t, "2027-01-05"), studied(t, "2027-01-06")], [[0, 0, 0, 2], [0, 0, 0, 2]]);
});

test("a lift he forgot to finish is finished for him, and an empty one goes", () => {
  const from = londonMs(D, "18:00"), lift = (sets: [number, number, 0 | 1][], last?: number) => ({ ...base, gym: { lifts: { x: { name: "Push", day: D, from, ...(last ? { last } : {}), moves: [{ name: "Bench press", sets }] } } } }) as Tree;
  assert.deepEqual(forgotten(lift([[60, 8, 1]]), londonMs(D, "21:59")), []);
  const t = lift([[60, 8, 1], [60, 8, 0]], londonMs(D, "18:40")), [f] = forgotten(t, londonMs(D, "22:00"));
  const kept = must(run(t, londonMs(D, "22:00"), { do: "lift", item: f.id, lift: f.lift }));
  assert.deepEqual([doneLifts(kept).length, kept.days![D].body!.exercise!.x.mins], [1, 40]);
  assert.equal(forgotten(lift([[60, 8, 0]]), londonMs(D, "22:00"))[0].lift, null);
});

test("sleep from the iPhone: stages don't count twice, lying awake doesn't count", () => {
  const now = londonMs(D, "09:00");
  const w = readHealth({ sleep: "2027-01-04T23:00:00Z | 2027-01-05T07:00:00Z | In Bed\n2027-01-04T23:30:00Z | 2027-01-05T03:00:00Z | Core\n2027-01-05T02:00:00Z | 2027-01-05T06:30:00Z | REM\n2027-01-05T03:00:00Z | 2027-01-05T03:10:00Z | Awake\nrubbish", steps: "8,412 count" }, now);
  assert.deepEqual(w, { [`days/${D}/body/slept`]: 420, [`days/${D}/body/bed`]: -30, [`days/${D}/body/steps`]: 8412 });
  // Opened again just after midnight: the few steps so far go under the new date, and nothing gets smaller.
  assert.deepEqual(readHealth({ steps: "212" }, londonMs("2027-01-06", "00:40")), { "days/2027-01-06/body/steps": 212 });
  assert.deepEqual(readHealth({ steps: "300", sleep: "2027-01-05T03:00:00Z | 2027-01-05T07:00:00Z | Core" }, now, () => ({ steps: 8412, slept: 420 })), {});
  assert.deepEqual(readHealth({ sleep: "", steps: "0" }, now), {});
});

test("a pattern is only shown when the days really show it", () => {
  const ticks = (n: number) => Object.fromEntries(list.slice(0, n).map((h) => [h.id, 1]));
  const days = (good: number, bad: number) => Object.fromEntries(Array.from({ length: 40 }, (_, i) => [addDays("2027-02-01", i), { submitted: 1, ticks: ticks((i % 2 ? good : bad) + (i % 5 === 0 ? 1 : 0)), body: { slept: i % 2 ? 500 : 400 } }]));
  assert.equal(weeklyPattern({ ...base, days: days(12, 6) }, "2027-03-20"), "You do more of your habits after 8 hours of sleep.");
  assert.equal(weeklyPattern({ ...base, days: days(8, 8) }, "2027-03-20"), null);
  assert.equal(weeklyPattern({ ...base, days: Object.fromEntries(Object.entries(days(12, 4)).slice(0, 9)) }, "2027-03-20"), null);
});

test("weekends and holidays are rest days", () => {
  assert.equal(kindOf(base, "2027-01-09"), "rest");
  assert.equal(kindOf(base, D), "school");
});

test("the mark: Claude's first, the app's own when it is missing or out of date", () => {
  const am = londonMs("2027-01-06", "08:00");
  let t = base;
  for (const h of list.slice(0, 10)) t = must(run(t, noon, { do: "tick", day: D, habit: h.id, on: true }));
  const rough = morningScore(t, "2027-01-06", am)!;
  assert.ok(rough > 5 && rough < 9, String(rough));
  t = { ...t, ratings: { [D]: { score: 7.35, at: am - 1000 } } };
  assert.equal(morningScore(t, "2027-01-06", am), 7.35);
  t = must(run(t, am, { do: "submit", day: D, text: "late" }));
  assert.notEqual(morningScore(t, "2027-01-06", am), 7.35);
  assert.equal(morningScore({ ...base, ratings: { [D]: { score: 0.05, at: am } } }, "2027-01-06", am), null);
});

test("the sun over Bristol is right to a few minutes", () => {
  // timeanddate.com, Bristol: 21 June 2027 04:53 and 21:31; 1 January 2027 08:16 and 16:12
  const near = (a: number, day: string, t: string) => assert.ok(Math.abs(a - londonMs(day, t)) < 4 * 60_000, `${new Date(a).toISOString()} should be ${t}`);
  const june = sunTimes("2027-06-21", 51.45, -2.59)!, jan = sunTimes("2027-01-01", 51.45, -2.59)!;
  near(june.rise, "2027-06-21", "04:53"); near(june.set, "2027-06-21", "21:31"); near(jan.rise, "2027-01-01", "08:16"); near(jan.set, "2027-01-01", "16:12");
});

test("writing can be read at every minute of the day, all year", () => {
  const Y = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const C = (a: string, b: string) => { const [x, y] = [Y(a), Y(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  let worst = 99, where = "";
  for (const day of ["2027-01-01", "2027-03-28", "2027-06-21", "2027-10-31"]) for (let m = 0; m < 1440; m += 3) {
    const v = lookVars(skyAt(londonMs(day) + m * 60_000).scene);
    for (const [ink, need] of [["--ink", 7], ["--mute", 4.5]] as const) for (const bg of ["--sky0", "--sky1", "--sky2", "--card"]) {
      const c = C(v[ink], v[bg]);
      if (c / need < worst) { worst = c / need; where = `${day} minute ${m} ${ink} on ${bg}: ${c.toFixed(2)}`; }
    }
  }
  assert.ok(worst >= 1, where);
});

test("icons come from the words", () => {
  assert.deepEqual(["No gooning", "3.5 l water", "Tech off 9:30", "Read 30 min", "No phone til 9"].map((name) => iconFor({ name })), ["no", "water", "off", "book", "phone"]);
});

test("the kill list: ten goals, killed and brought back", () => {
  let t = must(run(base, noon, { do: "goal", item: "g1", text: " Get  into Oxford " }));
  assert.equal(t.goals!.g1.text, "Get into Oxford");
  t = must(run(t, noon, { do: "kill", item: "g1", on: true }));
  t = must(run(t, noon + 1, { do: "goal", item: "g1", text: "Get in" }));
  assert.deepEqual([t.goals!.g1.text, t.goals!.g1.killed], ["Get in", noon], "changing the words doesn't bring it back");
  assert.equal(must(run(t, noon, { do: "kill", item: "g1", on: false })).goals!.g1.killed, undefined);
  for (let i = 2; i <= 10; i++) t = must(run(t, noon, { do: "goal", item: `g${i}`, text: "x" }));
  assert.equal(run(t, noon, { do: "goal", item: "g11", text: "x" }), "bad");
  assert.equal(run(t, noon, { do: "kill", item: "nope", on: true }), "bad");
});

test("TARA: every question in the app is whole, half and half, and nothing gives the answer away", () => {
  for (const [i, qs] of BANK.entries()) {
    assert.equal(qs.length, 10);
    const ct = qs.filter((q) => THINKING.includes(q.k));
    assert.equal(ct.length, 5);
    assert.deepEqual([0, 1, 2, 3, 4].map((n) => qs.filter((q) => q.a === n).length), [2, 2, 2, 2, 2], `set ${i}`);
    assert.ok(ct.every((q) => q.o.some((o) => o.length > q.o[q.a].length)), "the right one is never the longest");
    assert.ok(ct.every((q) => q.p.split(" ").length >= 70 && q.p.split(" ").length <= 95));
    assert.ok(qs.filter((q) => q.t || q.c).length >= 2);
    for (const q of qs) assert.ok([...THINKING, ...SOLVING].includes(q.k) && q.o.length === 5 && new Set(q.o).size === 5 && q.o[q.a] && q.w && q.h && (q.o[q.a].length < 3 || !q.h.includes(q.o[q.a])), q.q);
  }
});

/** Does today's ten: right on the first `good`, wrong on the rest. */
const picksFor = (qs: { a: number }[], good: number) => qs.map((q, i) => (i < good ? q.a : (q.a + 1) % 5)).join("");
const ten = (day: string, set: string, picks: string, mark = true, secs = 60) => ({ do: "tara" as const, day, set, picks, secs, mark });

test("TARA: nothing is marked until he finishes, he can change his mind, and then it stays", () => {
  const set = setFor(base, D), half = `${set.qs[0].a}---------`;
  let t = must(run(base, noon, ten(D, set.id, half, false, 40)));
  assert.deepEqual([t.oxford!.tara![D].right, t.oxford!.tara![D].by, t.oxford!.tara![D].done, t.oxford!.missed], [0, undefined, undefined, undefined]);
  assert.equal(run(t, noon, ten(D, set.id, half)), "empty", "all ten first");
  t = must(run(t, noon, ten(D, set.id, picksFor(set.qs, 0), false, 300)));
  t = must(run(t, noon, ten(D, set.id, picksFor(set.qs, 7), true, 1100)));
  assert.deepEqual([t.oxford!.tara![D].right, t.oxford!.tara![D].secs, t.oxford!.tara![D].done, Object.keys(t.oxford!.missed!).length, wrongIn(set.qs, t.oxford!.tara![D].picks)], [7, 1100, noon, 3, [7, 8, 9]]);
  assert.deepEqual(must(run(t, noon, ten(D, set.id, picksFor(set.qs, 10)))), t, "marked once");
  for (const bad of [ten(D, "gone", half, false), ten(D, set.id, "9---------", false), ten(D, set.id, half, false, -1), ten(addDays(D, 1), set.id, half, false)]) assert.equal(run(base, noon, bad), "bad");
  assert.ok([...THINKING, ...SOLVING].every((k) => hintFor({ ...set.qs[0], k, h: undefined }).length > 10), "one written before hints still has one");
});

test("TARA: wrong ones come back in a week, then in a month, then go", () => {
  const set = setFor(base, D), q = set.qs[9], at = (d: string) => londonMs(d, "12:30");
  let t = must(run(base, noon, ten(D, set.id, picksFor(set.qs, 9))));
  const id = `${set.id}-9`, week = addDays(D, 7);
  assert.deepEqual([dueAgain(t, addDays(D, 6)).length, dueAgain(t, week).map((m) => m.id)], [0, [id]]);
  assert.deepEqual(must(run(t, noon, { do: "again", item: id, pick: q.a })), t, "not before its day");
  t = must(run(t, at(week), { do: "again", item: id, pick: q.a }));
  const month = addDays(week, 30);
  assert.equal(t.oxford!.missed![id].due, month);
  const wrong = must(run(t, at(month), { do: "again", item: id, pick: (q.a + 2) % 5 }));
  assert.deepEqual([wrong.oxford!.missed![id].step, wrong.oxford!.missed![id].due], [0, addDays(month, 7)]);
  assert.equal(must(run(t, at(month), { do: "again", item: id, pick: q.a })).oxford?.missed, undefined);
});

test("TARA: a set is never used on two days, and an offline phone's answers still count", () => {
  const set = setFor(base, D);
  assert.equal(set.id, "b0");
  let t = must(run(base, noon, ten(D, "b0", picksFor(set.qs, 7))));
  assert.equal(setFor(t, addDays(D, 1)).id, "b1");
  assert.ok(weakSpots(t).every((w) => w.right <= w.of) && weakSpots(t)[0].right < weakSpots(t)[0].of);
  t = { ...t, oxford: { ...t.oxford, set: { id: "claude1", qs: BANK[1] }, prev: { id: "claude0", qs: BANK[0] } } };
  assert.equal(setFor(t, D).id, "b0", "today's stay put when new ones arrive");
  const next = addDays(D, 1), later = noon + 864e5;
  assert.equal(setFor(t, next).id, "claude1");
  for (const id of ["b1", "claude0", "claude1"]) assert.equal(picksOn(must(run(t, later, ten(next, id, "0---------", false))), next, id), "0---------", id);
  t = must(run(t, later, ten(next, "claude1", "0---------", false)));
  assert.equal(setIsFresh(t, addDays(D, 2)), false, "started and left is used");
});

test("study hours split into his three subjects, and the rest", () => {
  const r = (x: object) => studied({ ...base, ratings: { [D]: { at: 1, ...x } } }, D);
  assert.deepEqual([r({}), r({ study: 3 }), r({ study: 5, by: { maths: 2, econ: 1.5 } })], [[0, 0, 0, 0], [0, 0, 0, 3], [2, 0, 1.5, 1.5]]);
});

test("TARA booking counts down once the dates are known, and stops when he has booked", () => {
  const t: Tree = { ...base, oxford: { dates: { opens: "2027-07-19", closes: "2027-09-27", from: "2027-10-11", to: "2027-10-15", at: 1 } } };
  assert.deepEqual([taraNext(base, D), taraNext(t, "2027-07-01")?.what, taraNext(t, "2027-07-19")?.date, taraNext(t, "2027-09-28")?.what], [null, "TARA booking opens", "2027-09-27", "TARA"]);
  assert.equal(taraNext(must(run(t, noon, { do: "booked", on: true })), "2027-07-19")?.what, "TARA");
  assert.equal(datesNow(t).find((d) => d.title === "Book the TARA test")!.date, "2027-09-27");
  assert.equal(datesNow(base).find((d) => d.title === "Book the TARA test")!.date, undefined);
});

test("YouTube: he reads the script before anything is made from it", () => {
  const v = { ...base, youtube: { videos: { v1: { channel: "c1", title: "T", at: 1, pct: 25, state: "script" as const, script: "x", facts: ["a | https://example.com"] } } } };
  const yes = must(run(v, noon, { do: "approve", video: "v1" })).youtube!.videos!.v1, no = must(run(v, noon, { do: "change", video: "v1", text: "Shorter" })).youtube!.videos!.v1;
  assert.deepEqual([yes.state, yes.scriptOk, no.state, no.scriptOk, no.pct], ["making", noon, "making", undefined, 25]);
  assert.equal(must(run({ ...v, youtube: { videos: { v1: { ...v.youtube.videos.v1, state: "approved" } } } }, noon, { do: "posted", video: "v1" })).youtube!.videos!.v1.script, undefined);
});

test("the morning is before midday", () => {
  const at = (h: string, d = D) => londonMs(d, h);
  assert.deepEqual([at("03:59"), at("04:00"), at("11:59"), at("12:00"), at("21:00")].map(isMorning), [false, true, true, false, false]);
  assert.deepEqual(stillToDo(base, D).map((x) => x.is), ["speak", "tara", "photos"]);
  const photo = { id: "a".repeat(24), w: 3, h: 4, at: 1 };
  const t: Tree = { ...base, days: { [D]: { photos: { face: photo, body: photo, "face-side": photo, "body-side": photo } } }, oxford: { answers: { [D]: { id: "a".repeat(24), secs: 90, at: 1 } }, tara: { [D]: { set: "b0", picks: "0123401234", right: 3, done: 1 } } } };
  assert.deepEqual(stillToDo(t, D), []);
  assert.deepEqual(stillToDo({ ...t, days: { [D]: { photos: { face: photo, body: photo, "face-side": photo } } } }, D).map((x) => x.is), ["photos"], "all four");
  assert.deepEqual(stillToDo({ ...t, days: { [D]: { photos: { face: photo } } } }, D).map((x) => x.is), ["photos"]);
});

test("room for fifteen habits and no more, and to-dos and habits fill the same ring", () => {
  const list = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, name: `Habit ${i + 1}` }));
  const eve = Date.parse("2026-12-31T12:00:00Z"), t = must(run({} as Tree, eve, { do: "habits", list: list(15) }));
  assert.equal(habitsOn(t, "2026-12-31").length, 15);
  assert.equal(run({} as Tree, eve, { do: "habits", list: list(16) }), "bad");
  const day = must(run(must(run(t, eve, { do: "todo", day: "2026-12-31", slot: "a", text: "Paper" })), eve, { do: "todo-tick", day: "2026-12-31", slot: "a", on: true }));
  const p = progressOn(day, "2026-12-31", eve);
  assert.deepEqual([p.done, p.total, p.look], [1, 16, "done"]);
});

test("the landing page: habits and to-dos counted apart, unticked ones don't count, and nothing from before 2027", () => {
  const list = [{ id: "h0", name: "A" }, { id: "h1", name: "B" }, { id: "h2", name: "C" }];
  const t: Tree = { habits: { "2026-12-26": { from: "2026-12-26", at: 1, list } }, days: { "2026-12-31": { ticks: { h0: 5 } }, "2027-01-01": { ticks: { h0: 5, h1: -5 } } }, todos: { "2027-01-01": { a: { text: "Paper", done: 9 }, b: { text: "Dad" }, c: { text: "" } } } } as Tree;
  assert.deepEqual(splitOn(t, "2027-01-01"), { day: "2027-01-01", habits: 1, ofHabits: 3, todos: 1, ofTodos: 2, w: { habits: 1, ofHabits: 3, todos: 1, ofTodos: 2 } });
  const week = weekOf(t, "2027-01-01");
  assert.deepEqual([week.length, week[6].day, week[5].day, week[5].ofHabits], [7, "2027-01-01", "2026-12-31", 0]);
});

test("the economics article: a real one, in plain words, from the paper itself, and never the same twice running", () => {
  const item = (title: string, link: string, about: string) => `<item><title>${title}</title><link>${link}</link><description>${about}</description></item>`, g = "https://www.theguardian.com/business/";
  const about = "&lt;p&gt;Prices rose &amp;amp; fell in the same week, and nobody at the Bank knew why.&lt;/p&gt; &lt;a href=&quot;x&quot;&gt;Continue reading...&lt;/a&gt;";
  const xml = `<rss>${item("FTSE up – business live", `${g}live/2026/a`, about)}${item("Bad", "https://evil.example/x", about)}${item("Script", "javascript:alert(1)", about)}${item("Too short", `${g}s`, "Few words.")}${item("<![CDATA[Why prices moved]]>", `${g}2026/b?utm=1`, about)}${item("Second", `${g}2026/c`, about)}</rss>`;
  const s = storyIn(xml, FEEDS[0], "2027-01-01");
  assert.deepEqual(s, { day: "2027-01-01", title: "Why prices moved", words: "Prices rose & fell in the same week, and nobody at the Bank knew why.", from: "The Guardian", url: `${g}2026/b` });
  assert.equal(storyIn(xml, FEEDS[0], "2027-01-02", s!.url)?.title, "Second");
  assert.equal(storyIn("<html>down</html>", FEEDS[0], "2027-01-02"), null);
});

test("triples: No Gooning always counts three times, a to-do when he says so, and the number of things stays the number of things", () => {
  let t: Tree = { habits: { a: { from: "2027-01-01", at: 1, list: [{ id: "x", name: "Gym" }, { id: "n", name: "No Gooning" }] } } };
  t = must(run(must(run(t, noon, { do: "todo", day: D, slot: "a", text: "Essay" })), noon, { do: "todo", day: D, slot: "b", text: "Pack" }));
  t = must(run(t, noon, { do: "todo-triple", day: D, slot: "a", on: true }));
  t = must(run(must(run(t, noon, { do: "tick", day: D, habit: "n", on: true })), noon, { do: "todo-tick", day: D, slot: "a", on: true }));
  const p = progressOn(t, D, noon);
  assert.deepEqual([p.done, p.total, p.pct], [2, 4, 75]);
  t = must(run(t, noon, { do: "todo", day: D, slot: "a", text: "Longer essay" }));
  assert.deepEqual([t.todos![D].a!.triple, t.todos![D].a!.done], [true, undefined], "changing the words keeps the three");
  assert.equal(run(t, noon, { do: "todo-triple", day: D, slot: "c", on: true }), "bad");
});

test("the private half is kept apart, and is enough to submit on its own", () => {
  const t = must(run(base, noon, { do: "submit", day: D, text: "", mine: "Only for me" }));
  assert.deepEqual([t.days![D].private, t.days![D].journal, Boolean(t.days![D].submitted)], ["Only for me", undefined, true]);
  assert.equal(run(base, noon, { do: "submit", day: D, text: " ", mine: " " }), "empty");
});

test("what he says out loud: kept whenever it arrives, private unless it says otherwise, and enough for a day", () => {
  const a = "a".repeat(24), b = "b".repeat(24), say = (t: Tree, file: string, mine: boolean, at = noon) => must(run(t, at, { do: "talk", day: D, file, secs: 61.4, from: noon - 9000, mine, heard: false }));
  const t = say(say(base, a, false), b, true);
  assert.deepEqual(t.days![D].talks![a], { id: a, secs: 61, from: noon - 9000, at: noon });
  assert.deepEqual([talksOf(t.days![D], false).map((x) => x.id), talksOf(t.days![D], true).map((x) => x.id)], [[a], [b]]);
  assert.equal(say(base, a, undefined as unknown as boolean).days![D].talks![a].mine, true, "anything unclear is his alone");
  assert.ok(say(base, a, false, londonMs(addDays(D, 2), "15:00")).days![D].talks![a], "no signal until the day had closed");
  for (const bad of [{ file: "../x" }, { secs: 0 }, { day: addDays(D, 1) }]) assert.equal(run(base, noon, { do: "talk", day: D, file: a, secs: 5, from: noon, mine: false, heard: false, ...bad }), "bad");
  const ten = londonMs(D, "22:00");
  assert.deepEqual([submitsItself(say(base, a, false), D, ten), submitsItself(say(base, b, true), D, ten)], [ten, null]);
  assert.ok(must(run(base, noon, { do: "submit", day: D, text: "", mine: "", talked: true })).days![D].submitted);
});

test("the S he draws: big, small, slanted and shaky ones count, and swipes, lines, other letters and backwards ones don't", () => {
  // An S as a hand draws it: two bowls, the top one open to the right and the bottom one to the left.
  const curve = (w: number, h: number, lean = 0, shake = 0, flip = 1): Dot[] => Array.from({ length: 49 }, (_, i) => { const u = i / 48, a = u * Math.PI * 3; return [200 + flip * Math.cos(a) * (w / 2) * (u < 0.04 ? 0.8 : 1) + lean * u + (i % 2 ? shake : -shake), 200 + u * h + (i % 3) * shake]; });
  for (const s of [curve(150, 260), curve(60, 110), curve(220, 300, -60), curve(160, 240, 50), curve(140, 220, 0, 4)]) assert.equal(isS(s), true);
  const from = (...p: Dot[]): Dot[] => p.slice(1).flatMap((b, i) => Array.from({ length: 12 }, (_, k): Dot => [p[i][0] + ((b[0] - p[i][0]) * k) / 11, p[i][1] + ((b[1] - p[i][1]) * k) / 11]));
  const not = { backwards: curve(150, 260, 0, 0, -1), swipe: from([350, 400], [40, 410]), "swipe back and forth": from([300, 400], [60, 405], [300, 410], [60, 415]), down: from([200, 100], [205, 500]), z: from([100, 100], [300, 100], [100, 300], [300, 300]), c: from([300, 100], [100, 200], [300, 320]), tap: from([100, 100], [101, 101]), tiny: curve(30, 50) };
  for (const [what, dots] of Object.entries(not)) assert.equal(isS(dots), false, what);
});

test("at ten the day submits itself, if there is anything in it, and never twice", () => {
  const ticks = Object.fromEntries([0, 1, 2].map((i) => [`h${i}`, 5])), full: Tree = { ...base, days: { [D]: { ticks } } }, ten = londonMs(D, "22:00");
  assert.deepEqual([submitsItself(full, D, ten - 1), submitsItself(full, D, ten), submitsItself(base, D, ten)], [null, ten, null]);
  assert.equal(submitsItself({ ...base, days: { [D]: { journal: "Long day" } } }, D, ten), ten, "words alone are enough");
  const t = must(run(full, ten + 5000, { do: "auto", day: D }));
  assert.deepEqual([t.days![D].submitted, submitsItself(t, D, ten + 9000)], [ten, null]);
  assert.equal(must(run(full, ten - 5000, { do: "auto", day: D })).days![D].submitted, undefined);
  const s = must(run(base, noon, { do: "journal", day: D, text: "Open", mine: "Mine" }));
  assert.deepEqual([s.days![D].journal, s.days![D].private, s.days![D].submitted], ["Open", "Mine", undefined]);
});
