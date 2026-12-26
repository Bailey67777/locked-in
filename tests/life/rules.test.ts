import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, closesAt, dayAt, isLate, isMorning, isOpen, londonMs } from "../../src/life/rules/days.ts";
import { canChangeHabits, kindOf, nextChange, progressOn, stepOf } from "../../src/life/rules/habits.ts";
import { applyWrites, todosOn, writesFor, type Op } from "../../src/life/rules/ops.ts";
import { lookVars, skyAt } from "../../src/life/rules/look.ts";
import { sunTimes } from "../../src/life/rules/sun.ts";
import { morningScore, studied } from "../../src/life/rules/rate.ts";
import { iconFor } from "../../src/life/rules/icons.ts";
import { readHealth } from "../../src/life/rules/apple.ts";
import { weeklyPattern } from "../../src/life/rules/pattern.ts";
import { DATES, growth, questionNow, questionOf } from "../../src/life/rules/oxford.ts";
import { inPlace } from "../../src/life/rules/youtube.ts";
import { careMark, faceMark, holdMark, postureMark, threeFor } from "../../src/life/rules/face.ts";
import { BANK } from "../../src/life/rules/tara-bank.ts";
import { KINDS, THINKING, picksOn, setFor, setIsFresh, weakSpots } from "../../src/life/rules/tara.ts";
import { stillToDo } from "../../src/life/rules/tonight.ts";
import { doneLifts, lastSets, liveLift, newBests, volume } from "../../src/life/rules/gym.ts";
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

test("to-dos: up to ten lines, for today and tomorrow only", () => {
  const next = addDays(D, 1);
  let t = must(run(base, noon, { do: "todo", day: next, slot: "a", text: " Essay  plan " }));
  assert.equal(todosOn(t, next)[0].text, "Essay plan");
  assert.equal(run(t, noon, { do: "todo-tick", day: next, slot: "a", on: true }), "closed");
  t = must(run(t, londonMs(next, "09:00"), { do: "todo-tick", day: next, slot: "a", on: true }));
  assert.ok(todosOn(t, next)[0].done);
  assert.equal(run(base, noon, { do: "todo", day: addDays(D, 2), slot: "a", text: "x" }), "closed");
  assert.equal(run(base, noon, { do: "todo", day: next, slot: "k" as "a", text: "x" }), "bad");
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
  const said = (q: number, at: number, marked: boolean) => ({ id: "a".repeat(24), secs: 60, at, q, ...(marked ? { review: { score: 6, said: "x", good: "x", better: "x", at } } : {}) });
  const with_ = (a: ReturnType<typeof said>) => ({ ...base, oxford: { answers: { "2027-01-04": a } } });
  assert.equal(questionNow(base, D), 0);
  assert.equal(questionNow(with_(said(3, 1, false)), "2027-01-04"), 3, "the same one all day");
  assert.equal(questionNow(with_(said(3, 1, false)), D), 4, "a new one the next day, marked or not");
  assert.equal(questionNow(with_({ ...said(3, 1, false), secs: 4 }), D), 3, "a slip of the thumb doesn't use one up");
  assert.deepEqual(growth({ ...base, oxford: { answers: { "2027-01-03": said(1, 1, true) }, tara: { "2027-01-03": { set: "b0", picks: "0123401234", right: 4, done: 1 }, [D]: { set: "b1", picks: "0123401234", right: 4, done: 1 } } } }, D).map((x) => x.n), [0, 2, 2, 3]);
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

test("face, body and posture: worked out from signs and from the day, never from looks", () => {
  assert.equal(faceMark({ eyelids: 0, red_eyes: 0, puffy_eyes: 0, dark_circles: 0, pale: 0, mouth_down: 0, spots: 0, redness: 0 }), 10);
  assert.equal(faceMark({ eyelids: 3, red_eyes: 2, puffy_eyes: 2, dark_circles: 3, pale: 2, mouth_down: 2, spots: 3, redness: 2 }), 2.8);
  assert.equal(faceMark({ eyelids: 1, pale: 1 }), undefined, "too few signs say nothing");
  assert.equal(postureMark({ head_tilt: 1, shoulders_uneven: 1, shoulders_rounded: 2, leaning: 0 }), 7);
  const own = [{ id: "a", name: "No Gooning" }, { id: "b", name: "Gym Schedule" }, { id: "c", name: "15 Minutes Mobility" }, { id: "d", name: "1 Gallon Water" }, { id: "e", name: "1 Goy Max" }];
  const t = (ticks: Record<string, number>, body = {}) => ({ ...base, habits: { "2027-01-01": { from: "2027-01-01", at: 1, list: own } }, days: { [D]: { ticks, body } } });
  assert.deepEqual([careMark(t({ b: 1, c: 1, d: 1, e: 1 }), D), careMark(t({ a: 1 }), D), careMark(t({}), D)], [10, 1, undefined]);
  assert.ok(careMark(t({ b: 1, c: 1, d: 1, e: 1 }, { slept: 300 }), D)! < 9);
  assert.equal(threeFor({ ...t({ b: 1 }), faces: { [D]: { face: 7, at: 1 } } }, addDays(D, 1)).face, 7);
  assert.equal(holdMark({ slumped: 1, shoulders_raised: 0, stiff: 1, worn_out: 0 }), 8.5);
  const morning = (body?: number) => threeFor({ ...t({ b: 1, c: 1, d: 1, e: 1 }), faces: { [D]: { ...(body ? { body } : {}), at: 1 } } }, addDays(D, 1)).body;
  assert.deepEqual([morning(8), morning()], [9, undefined], "half from the photo, and nothing without one");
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

test("the study graph knows a school day from a day off, and shows the real hours", () => {
  const t = { ...base, ratings: { "2027-01-05": { at: 1, study: 2, school: true }, "2027-01-06": { at: 1, study: 2, school: false } } };
  assert.deepEqual([studied(t, "2027-01-05"), studied(t, "2027-01-06")], [{ hours: 2, school: true }, { hours: 2, school: false }]);
});

test("sleep from the iPhone: stages don't count twice, lying awake doesn't count", () => {
  const now = londonMs(D, "09:00");
  const w = readHealth({ sleep: "2027-01-04T23:00:00Z | 2027-01-05T07:00:00Z | In Bed\n2027-01-04T23:30:00Z | 2027-01-05T03:00:00Z | Core\n2027-01-05T02:00:00Z | 2027-01-05T06:30:00Z | REM\n2027-01-05T03:00:00Z | 2027-01-05T03:10:00Z | Awake\nrubbish", steps: "8,412 count" }, now);
  assert.deepEqual(w, { [`days/${D}/body/slept`]: 420, [`days/${D}/body/steps`]: 8412 });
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

test("TARA: every question in the app is whole, half and half, and the right answers move around", () => {
  for (const [i, qs] of BANK.entries()) {
    assert.equal(qs.length, 10);
    assert.equal(qs.filter((q) => THINKING.includes(q.k)).length, 5);
    assert.ok(new Set(qs.map((q) => q.a)).size >= 4, `set ${i}`);
    for (const q of qs) { assert.ok(q.k in KINDS && q.o.length === 5 && new Set(q.o).size === 5 && q.o[q.a] && q.w, q.q); assert.ok(q.p.split(" ").length <= 75, `${q.p.split(" ").length} words: ${q.p}`); }
  }
});

test("TARA: ten a day, the first pick stands, and a set is never used on two days", () => {
  const set = setFor(base, D);
  assert.equal(set.id, "b0");
  let t: Tree = base;
  set.qs.forEach((q, i) => { t = must(run(t, noon, { do: "tara", day: D, set: "b0", n: i, pick: i < 7 ? q.a : (q.a + 1) % 5 })); });
  assert.deepEqual([t.oxford!.tara![D].right, t.oxford!.tara![D].done], [7, noon]);
  assert.equal(must(run(t, noon, { do: "tara", day: D, set: "b0", n: 9, pick: set.qs[9].a })).oxford!.tara![D].right, 7);
  assert.equal(run(t, noon, { do: "tara", day: addDays(D, 1), set: "b0", n: 0, pick: 0 }), "bad");
  assert.equal(setFor(t, D).id, "b0");
  assert.equal(setFor(t, addDays(D, 1)).id, "b1");
  assert.ok(weakSpots(t).every((w) => w.right <= w.of) && weakSpots(t)[0].right < weakSpots(t)[0].of);
  t = { ...t, oxford: { ...t.oxford, set: { id: "claude1", qs: BANK[2] } } };
  assert.equal(setFor(t, D).id, "b0", "today's stay put when new ones arrive");
  assert.equal(setFor(t, addDays(D, 1)).id, "claude1");
  assert.equal(setIsFresh(t, addDays(D, 1)), true);
  t = must(run(t, noon + 864e5, { do: "tara", day: addDays(D, 1), set: "claude1", n: 0, pick: 0 }));
  assert.equal(picksOn(t, addDays(D, 1)), "0---------");
  assert.equal(setIsFresh(t, addDays(D, 2)), false, "started and left is used");
  assert.equal(setFor(t, addDays(D, 2)).id, "b1");
});

test("the morning is before midday, and half past nine brings what is left", () => {
  const at = (h: string, d = D) => londonMs(d, h);
  assert.deepEqual([at("03:59"), at("04:00"), at("11:59"), at("12:00"), at("21:00")].map(isMorning), [false, true, true, false, false]);
  assert.deepEqual([at("21:29"), at("21:30"), at("23:59"), at("03:59"), at("04:00"), at("21:30", "2027-07-01")].map(isLate), [false, true, true, true, false, true]);
  assert.deepEqual(stillToDo(base, D).map((x) => x.is), ["speak", "tara", "photos"]);
  const photo = { id: "a".repeat(24), w: 3, h: 4, at: 1 };
  const t: Tree = { ...base, days: { [D]: { photos: { face: photo, body: photo } } }, oxford: { answers: { [D]: { id: "a".repeat(24), secs: 90, at: 1 } }, tara: { [D]: { set: "b0", picks: "0123401234", right: 3, done: 1 } } } };
  assert.deepEqual(stillToDo(t, D), []);
  assert.deepEqual(stillToDo({ ...t, days: { [D]: { photos: { face: photo } } } }, D).map((x) => x.is), ["photos"]);
});
