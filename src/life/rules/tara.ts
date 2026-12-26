import type { DayKey } from "./days.ts";
import { BANK } from "./tara-bank.ts";
import type { TaraQ, TaraSet, Tree } from "./types.ts";

/**
 * Ten questions a day in the style of the TARA, the test Oxford asks for: half critical thinking, half problem
 * solving, one right answer out of five, no calculator. Claude writes the next ten overnight (`save_tara`), once
 * the ones before have been used. The sets in tara-bank.ts are for the first days and for any night that goes wrong.
 */
export const TEN = 10;
export const KINDS = {
  conclusion: "main conclusion", infer: "what follows", assumption: "assumption", evidence: "new evidence", flaw: "flaw", parallel: "same reasoning", principle: "principle",
  select: "picking out what matters", procedure: "finding the method", pattern: "working out the order or pattern",
} as const;
export type Kind = keyof typeof KINDS;
export const THINKING: Kind[] = ["conclusion", "infer", "assumption", "evidence", "flaw", "parallel", "principle"];

const banked = (i: number): TaraSet => ({ id: `b${i}`, qs: BANK[i] });
const days = (tree: Tree) => Object.entries(tree.oxford?.tara ?? {}).sort((a, b) => a[0].localeCompare(b[0]));
const find = (tree: Tree, id: string) => (tree.oxford?.set?.id === id ? tree.oxford.set : /^b\d+$/.test(id) && BANK[Number(id.slice(1))] ? banked(Number(id.slice(1))) : undefined);

/** Claude's set hasn't been started on any day but this one. */
export const setIsFresh = (tree: Tree, today: DayKey) => Boolean(tree.oxford?.set) && !days(tree).some(([d, r]) => d !== today && r.set === tree.oxford!.set!.id);

/** Today's ten: the ones he has started, or else Claude's newest, or else the next set kept in the app. */
export function setFor(tree: Tree, today: DayKey): TaraSet {
  const begun = tree.oxford?.tara?.[today], mine = begun && find(tree, begun.set);
  if (mine) return mine;
  if (setIsFresh(tree, today)) return tree.oxford!.set!;
  const used = new Set(days(tree).filter(([d]) => d !== today).map(([, r]) => r.set)), i = BANK.findIndex((_, n) => !used.has(`b${n}`));
  return banked(i >= 0 ? i : days(tree).length % BANK.length);
}

const EMPTY = "-".repeat(TEN);
/** What he picked today, one letter for each question: "0" to "4", or "-" for not yet. */
export function picksOn(tree: Tree, today: DayKey): string { const r = tree.oxford?.tara?.[today]; return r && r.set === setFor(tree, today).id ? r.picks : EMPTY; }
export const answered = (picks: string) => [...picks].filter((c) => c !== "-").length;
export const rightIn = (qs: TaraQ[], picks: string) => qs.filter((q, i) => picks[i] === String(q.a)).length;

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
