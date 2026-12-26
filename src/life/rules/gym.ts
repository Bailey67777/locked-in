import type { Lift, LiftSet, Tree } from "./types.ts";

export const MAX_MOVES = 10, MAX_SETS = 10;
/** A lift he walked away from stops being "still going" after this. */
const STILL = 4 * 3600_000;

export type Known = Lift & { id: string };
export const routinesOf = (tree: Tree) => Object.entries(tree.gym?.routines ?? {}).map(([id, r]) => ({ id, ...r, moves: r.moves ?? [] })).sort((a, b) => a.at - b.at);
export const liftsOf = (tree: Tree): Known[] => Object.entries(tree.gym?.lifts ?? {}).map(([id, l]) => ({ id, ...l, moves: (l.moves ?? []).map((m) => ({ name: m.name, sets: m.sets ?? [] })) })).sort((a, b) => a.from - b.from);
export const liveLift = (tree: Tree, now: number) => liftsOf(tree).filter((l) => !l.to && now - l.from < STILL).at(-1);
/** Ones he forgot to finish. They end where the last set was written down, or an hour in when that isn't known. Null means nothing was done in it. */
export const forgotten = (tree: Tree, now: number): { id: string; lift: Lift | null }[] => liftsOf(tree).filter((l) => !l.to && now - l.from >= STILL).map(({ id, ...l }) => ({ id, lift: setsDone(l) ? { ...l, to: Math.max(l.from, l.last ?? l.from + 3600_000) } : null }));
export const doneLifts = (tree: Tree) => liftsOf(tree).filter((l) => l.to);

const did = (s: LiftSet) => s[2] === 1;
export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const setsDone = (l: Lift) => (l.moves ?? []).reduce((n, m) => n + (m.sets ?? []).filter(did).length, 0);
export const volume = (l: Lift) => Math.round((l.moves ?? []).reduce((n, m) => n + (m.sets ?? []).filter(did).reduce((v, s) => v + s[0] * s[1], 0), 0));
export const minutes = (l: Lift, now = 0) => Math.max(1, Math.round(((l.to ?? now) - l.from) / 60_000));

/** The heaviest set of an exercise in one lift, and with the same weight, the one with more in it. */
export function topSet(l: Lift, move: string): LiftSet | null {
  const all = (l.moves ?? []).filter((m) => same(m.name, move)).flatMap((m) => (m.sets ?? []).filter(did));
  return all.sort((a, b) => b[0] - a[0] || b[1] - a[1])[0] ?? null;
}
/** What he did last time, to start from. */
export const lastSets = (tree: Tree, move: string): LiftSet[] => {
  const l = doneLifts(tree).filter((x) => topSet(x, move)).at(-1);
  return l?.moves?.find((m) => same(m.name, move))?.sets?.filter(did) ?? [];
};
/** Every exercise he has done, most often first. */
export function movesDone(tree: Tree): string[] {
  const n = new Map<string, { name: string; n: number }>();
  for (const l of doneLifts(tree)) for (const m of l.moves ?? []) if (topSet(l, m.name)) { const k = m.name.trim().toLowerCase(); n.set(k, { name: m.name, n: (n.get(k)?.n ?? 0) + 1 }); }
  return [...n.values()].sort((a, b) => b.n - a.n).map((x) => x.name);
}
/** Exercises where this lift beat everything before it. The first time doesn't count: there was nothing to beat. */
export function newBests(tree: Tree, l: Known): { name: string; set: LiftSet }[] {
  const before = doneLifts(tree).filter((x) => x.from < l.from);
  return (l.moves ?? []).flatMap((m) => {
    const now = topSet(l, m.name), old = before.flatMap((x) => { const t = topSet(x, m.name); return t ? [t] : []; });
    return now && old.length && old.every((o) => now[0] > o[0] || (now[0] === o[0] && now[1] > o[1])) ? [{ name: m.name, set: now }] : [];
  });
}
