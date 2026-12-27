import { addDays, type DayKey } from "./days.ts";
import { BANK } from "./tara-bank.ts";
import { TESTS } from "./tara-tests.ts";
import type { Missed, TaraQ, TaraSet, Tree, Writes } from "./types.ts";

/**
 * Ten questions a day for the TARA, the test Oxford asks for: critical thinking and problem solving, one right answer,
 * no calculator. They are made up in the same style: Claude writes the next ones overnight (`save_tara`) once the last
 * have been used, and tara-bank.ts stands in. He does them like the real thing: against the clock, going back and
 * forth as he likes, with nothing marked until he finishes. What he gets wrong comes back a week later, and again a month after that.
 */
export const TEN = 10;
/** The real test gives 40 minutes for 22 questions, so ten get 18. When it runs out he can still finish: it counts what he went over. */
export const CLOCK = 18 * 60;
export const KINDS = {
  conclusion: "main conclusion", infer: "what follows", assumption: "assumption", evidence: "new evidence", flaw: "flaw", parallel: "same reasoning", principle: "principle",
  select: "picking out what matters", procedure: "finding the method", similar: "spotting what matches", pattern: "order or pattern (no longer used)",
} as const;
export type Kind = keyof typeof KINDS;
export const THINKING: Kind[] = ["conclusion", "infer", "assumption", "evidence", "flaw", "parallel", "principle"], SOLVING: Kind[] = ["select", "procedure", "similar"];

const banked = (i: number): TaraSet => ({ id: `b${i}`, qs: BANK[i] });
const days = (tree: Tree) => Object.entries(tree.oxford?.tara ?? {}).sort((a, b) => a[0].localeCompare(b[0]));
export const setOf = (tree: Tree, id: string): TaraSet | undefined => [tree.oxford?.set, tree.oxford?.prev].find((s) => s?.id === id) ?? (/^b\d+$/.test(id) && BANK[Number(id.slice(1))] ? banked(Number(id.slice(1))) : undefined);

/** Claude's set hasn't been started on any day but this one. */
export const setIsFresh = (tree: Tree, today: DayKey) => Boolean(tree.oxford?.set) && !days(tree).some(([d, r]) => d !== today && r.set === tree.oxford!.set!.id);

/** The ten in the app today: the ones he has started, or else Claude's newest, or else the next set kept here. */
export function setFor(tree: Tree, today: DayKey): TaraSet {
  const begun = tree.oxford?.tara?.[today], mine = begun && setOf(tree, begun.set);
  if (mine) return mine;
  if (setIsFresh(tree, today)) return tree.oxford!.set!;
  const past = days(tree).filter(([d, r]) => d !== today && /^b\d+$/.test(r.set)).map(([, r]) => r.set), i = BANK.findIndex((_, n) => !past.includes(`b${n}`));
  return banked(i >= 0 ? i : past.length % BANK.length);
}

export const EMPTY = "-".repeat(TEN);
/** What he picked today from one set, a digit for each question, or "-" for not yet. */
export const picksOn = (tree: Tree, today: DayKey, set: string): string => { const r = tree.oxford?.tara?.[today]; return r?.set === set ? r.picks : EMPTY; };
export const answered = (picks: string) => [...picks].filter((c) => c !== "-").length;
export const wrongIn = (qs: TaraQ[], picks: string) => qs.flatMap((q, i) => (picks[i] === String(q.a) ? [] : [i]));
export const NO_HINTS = "0".repeat(TEN);

/** For a question that came without its own. */
const HINTS: Record<Kind, string> = {
  conclusion: "Find the one sentence that all the others are there to support.", infer: "Only pick what has to be true. Cross out anything that just might be.",
  assumption: "What has to be true, but is never said, for the last step to work?", evidence: "Look for something else that could explain the same facts.",
  flaw: "Accept every fact. Then ask why the conclusion still might not follow.", parallel: "Swap the subject for letters, like: if A then B. Then match the shape.",
  principle: "Put the reason into one general rule, then see which answer follows it.", select: "Cross out what you don't need before you work anything out.",
  procedure: "Work out what happens in one hour, one lap or one item first.", similar: "Turn one of them into the other's form, then compare.", pattern: "Look at what changes from each one to the next.",
};
export const hintFor = (q: TaraQ) => q.h ?? HINTS[q.k];

/** His last questions by kind, for Claude to aim the next ones. */
export function weakSpots(tree: Tree, last = 14): { kind: Kind; right: number; of: number }[] {
  const by = new Map<Kind, { right: number; of: number }>();
  for (const r of [...days(tree).slice(-last).map(([, x]) => x), ...Object.values(tree.oxford?.tests ?? {}).sort((a, b) => a.at - b.at).slice(-2)]) for (const [k, v] of Object.entries(r.by ?? {})) {
    const n = by.get(k as Kind) ?? { right: 0, of: 0 };
    by.set(k as Kind, { right: n.right + v[0], of: n.of + v[1] });
  }
  return [...by].map(([kind, n]) => ({ kind, ...n })).sort((a, b) => a.right / a.of - b.right / b.of);
}
export function tally(qs: TaraQ[], picks: string): Record<string, [number, number]> {
  const by: Record<string, [number, number]> = {};
  qs.forEach((q, i) => { if (picks[i] === "-") return; const n = by[q.k] ?? [0, 0]; by[q.k] = [n[0] + (picks[i] === String(q.a) ? 1 : 0), n[1] + 1]; });
  return by;
}

/** Enough to keep him going without the list taking over. */
export const MOST_MISSED = 60, AGAIN_A_DAY = 3;
const WEEK = 7, MONTH = 30;
/** What to write down for the ones that went wrong. They come back in a week. */
export function misses(tree: Tree, set: TaraSet, picks: string, today: DayKey): Writes {
  const room = MOST_MISSED - Object.keys(tree.oxford?.missed ?? {}).length;
  return Object.fromEntries(wrongIn(set.qs, picks).filter((i) => !tree.oxford?.missed?.[`${set.id}-${i}`]).slice(0, Math.max(0, room)).map((i) => [`oxford/missed/${set.id}-${i}`, { a: set.qs[i].a, mine: picks[i] === "-" ? -1 : Number(picks[i]), q: set.qs[i], day: today, due: addDays(today, WEEK), step: 0 }]));
}
/** Right once, it waits a month. Right twice, it is gone. Wrong again, back to a week. */
export const afterAgain = (m: Missed, pick: number, today: DayKey): Partial<Missed> | null => (pick !== m.a ? { step: 0, due: addDays(today, WEEK), mine: pick } : m.step ? null : { step: 1, due: addDays(today, MONTH) });
const list = (tree: Tree) => Object.entries(tree.oxford?.missed ?? {}).map(([id, m]) => ({ id, ...m }));
export const dueAgain = (tree: Tree, today: DayKey) => list(tree).filter((m) => m.due <= today).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id)).slice(0, AGAIN_A_DAY);

/**
 * The whole test: critical thinking, then problem solving, 22 questions and 40 minutes each, like the real one. No hints,
 * no going back to a part once it is handed in, and a part ends by itself when its time is up. (The real test also has a
 * writing task, which Oxford reads and nobody marks.) One is built in, and Claude writes the next a few questions a night.
 */
export const PART = 22, PART_CLOCK = 40 * 60, PARTS = ["Critical thinking", "Problem solving"] as const;
export const EMPTY_TEST = "-".repeat(PART * 2);
const tests = (tree: Tree) => tree.oxford?.tests ?? {};
export const testOf = (tree: Tree, id: string): TaraSet | undefined => (tree.oxford?.test?.id === id ? tree.oxford.test : TESTS.find((t) => t.id === id));
/** The one he is in the middle of, or else one he hasn't done. None means Claude is still writing. */
export function testFor(tree: Tree): TaraSet | null {
  const all = [...TESTS, ...(tree.oxford?.test ? [tree.oxford.test] : [])], done = tests(tree);
  return all.find((t) => done[t.id] && !done[t.id].done) ?? all.find((t) => !done[t.id]) ?? null;
}
export const lastTest = (tree: Tree) => Object.entries(tests(tree)).filter(([, t]) => t.done).map(([id, t]) => ({ id, ...t })).sort((a, b) => b.at - a.at)[0];
export const testedOn = (tree: Tree, day: DayKey, dayAt: (at: number) => DayKey) => Object.values(tests(tree)).some((t) => t.done && dayAt(t.done) === day);

/** How many Claude writes in one night, so each one gets checked properly. Four nights make a test. */
export const BATCH = 11;
/** What the next test still needs, or null when one is waiting for him. Problem solving comes after critical thinking. */
export function testNeeds(tree: Tree): "thinking" | "solving" | null {
  const t = tree.oxford?.test;
  if (t && !tests(tree)[t.id]?.done) return null;
  return (tree.oxford?.draft?.qs.length ?? 0) < PART ? "thinking" : "solving";
}
