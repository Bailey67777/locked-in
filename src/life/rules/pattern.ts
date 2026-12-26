import { addDays, weekdayOf, type DayKey } from "./days.ts";
import { habitsOn, isTicked } from "./habits.ts";
import type { Day, Tree } from "./types.ts";

/** One thing his own days really show, or nothing. Looked at once a week, so it doesn't change under him. */
type Split = { say: string; by: (d: Day, day: DayKey, tree: Tree) => boolean | null; of: (d: Day, day: DayKey, tree: Tree) => number | null };
const moved = (d: Day) => Object.keys(d.body?.exercise ?? {}).length > 0;
const share = (d: Day, day: DayKey, tree: Tree) => { const h = habitsOn(tree, day); return h.length && d.submitted ? (3 * h.filter((x) => isTicked(d, x.id)).length) / h.length : null; };
const slept = (d: Day) => (d.body?.slept ? (d.body.slept >= 480 ? true : d.body.slept < 450 ? false : null) : null);
const SPLITS: Split[] = [
  { say: "Your energy is higher after 8 hours of sleep.", by: slept, of: (d) => d.body?.energy ?? null },
  { say: "You do more of your habits after 8 hours of sleep.", by: slept, of: share },
  { say: "Your energy is higher on days you exercise.", by: moved, of: (d) => d.body?.energy ?? null },
  { say: "You do more of your habits on days you exercise.", by: moved, of: share },
  { say: "Your skin is better on days you drink more water.", by: (d) => (d.body?.water ? d.body.water >= 7 : null), of: (d) => d.body?.skin ?? null },
  { say: "You sleep better the night after you exercise.", by: (d, day, tree) => moved(tree.days?.[addDays(day, -1)] ?? {}), of: (d) => d.body?.sleep ?? null },
];
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const spread = (a: number[]) => { const m = mean(a); return a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1); };

export function weeklyPattern(tree: Tree, today: DayKey): string | null {
  const end = addDays(today, -((weekdayOf(today) + 6) % 7)); // this week's Monday
  const days = Object.entries(tree.days ?? {}).filter(([k, d]) => k < end && k >= addDays(end, -90) && !d.list);
  const found = SPLITS.flatMap((s) => {
    const yes: number[] = [], no: number[] = [];
    for (const [k, d] of days) { const side = s.by(d, k, tree), v = s.of(d, k, tree); if (side !== null && v !== null) (side ? yes : no).push(v); }
    // At least ten days on each side, a difference he would notice, and far more than chance would give.
    if (yes.length < 10 || no.length < 10) return [];
    const gap = mean(yes) - mean(no), noise = Math.sqrt(spread(yes) / yes.length + spread(no) / no.length);
    return gap >= 0.35 && gap / Math.max(noise, 0.02) >= 3 ? [s.say] : [];
  });
  return found.length ? found[Math.floor(Date.parse(end) / 604_800_000) % found.length] : null;
}
