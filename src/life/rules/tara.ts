import { addDays, type DayKey } from "./days.ts";
import { tenOf } from "./papers.ts";
import { BANK } from "./tara-bank.ts";
import type { Missed, TaraQ, TaraSet, Tree, Writes } from "./types.ts";

/**
 * Ten questions a day for the TARA, the test Oxford asks for: critical thinking and problem solving, one right answer,
 * no calculator. First choice is a real past ten (papers.ts). When he'd rather stay in the app there are ten in the same
 * style: Claude writes the next ones overnight (`save_tara`) once the last have been used, and tara-bank.ts stands in.
 * What he gets wrong comes back a week later, and again a month after that.
 */
export const TEN = 10;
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
export const rightIn = (key: number[], picks: string) => key.filter((a, i) => picks[i] === String(a)).length;

/** His last questions by kind, for Claude to aim the next ones. */
export function weakSpots(tree: Tree, last = 14): { kind: Kind; right: number; of: number }[] {
  const by = new Map<Kind, { right: number; of: number }>();
  for (const [, r] of days(tree).slice(-last)) for (const [k, v] of Object.entries(r.by ?? {})) {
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
/** What to write down when one goes wrong. It comes back in a week. */
export function miss(tree: Tree, id: string, today: DayKey, m: Pick<Missed, "a" | "mine" | "q" | "ten" | "n">): Writes {
  return Object.keys(tree.oxford?.missed ?? {}).length >= MOST_MISSED || tree.oxford?.missed?.[id] ? {} : { [`oxford/missed/${id}`]: { ...m, day: today, due: addDays(today, WEEK), step: 0 } };
}
/** Right once, it waits a month. Right twice, it is gone. Wrong again, back to a week. */
export const afterAgain = (m: Missed, pick: number, today: DayKey): Partial<Missed> | null => (pick !== m.a ? { step: 0, due: addDays(today, WEEK), mine: pick } : m.step ? null : { step: 1, due: addDays(today, MONTH) });
const list = (tree: Tree) => Object.entries(tree.oxford?.missed ?? {}).map(([id, m]) => ({ id, ...m }));
export const dueAgain = (tree: Tree, today: DayKey) => list(tree).filter((m) => m.due <= today).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id)).slice(0, AGAIN_A_DAY);
/** Ones from a real paper that Claude has explained and he hasn't read. */
export const toRead = (tree: Tree) => list(tree).filter((m) => m.ten && m.why && !m.read).sort((a, b) => a.day.localeCompare(b.day) || (a.n ?? 0) - (b.n ?? 0));
/** Ones from a real paper still waiting for Claude's explanation. */
export const toExplain = (tree: Tree) => list(tree).flatMap((m) => { const t = m.ten ? tenOf(m.ten) : undefined; return t && !m.why && m.n ? [{ id: m.id, paper: t.paper, link: t.link, n: m.n, a: "ABCDEFGH"[m.a], mine: "ABCDEFGH"[m.mine] }] : []; });
