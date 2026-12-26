import { addDays, type DayKey } from "./days.ts";
import type { Tree, Video } from "./types.ts";

/** Each channel keeps its colour for good, in the order they were added. */
export const COLOURS = ["#12a84f", "#6a5ae0", "#e08a00", "#2f8fd8"];
export const DAYS = 28;

export const channels = (tree: Tree) => Object.entries(tree.youtube?.channels ?? {}).map(([id, c]) => ({ id, ...c })).sort((a, b) => a.at - b.at).map((c, i) => ({ ...c, colour: COLOURS[i % COLOURS.length] }));

const known = (tree: Tree, id: string) => Object.entries(tree.youtube?.views?.[id] ?? {}).sort((a, b) => a[0].localeCompare(b[0]));
export const totalViews = (tree: Tree) => channels(tree).reduce((n, c) => n + (known(tree, c.id).at(-1)?.[1] ?? 0), 0);

/** New views on each of the last days, for each channel. Only counts between two days that were really looked at. */
export function dailyViews(tree: Tree, today: DayKey): { day: DayKey; by: number[] }[] {
  const list = channels(tree), all = list.map((c) => known(tree, c.id));
  return Array.from({ length: DAYS }, (_, i) => addDays(today, i - DAYS + 1)).map((day) => ({
    day,
    by: all.map((k) => { const i = k.findIndex(([d]) => d === day); return i > 0 ? Math.max(0, k[i][1] - k[i - 1][1]) : 0; }),
  }));
}

/** Five places. What needs him comes first, then what is being made, the furthest along on top. The rest wait. */
export const PLACES = 5;

export const videos = (tree: Tree) => Object.entries(tree.youtube?.videos ?? {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === "making" ? (b.pct ?? 0) - (a.pct ?? 0) : 0) || a.at - b.at || a.id.localeCompare(b.id));
const ORDER: Record<Video["state"], number> = { review: 0, script: 1, approved: 2, making: 3, posted: 4 };
export const posted = (tree: Tree) => videos(tree).filter((v) => v.state === "posted").length;
export const inPlace = (tree: Tree) => videos(tree).filter((v) => v.state !== "posted").slice(0, PLACES);
