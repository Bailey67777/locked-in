export type Dot = readonly [number, number];

/** Which way the line goes from side to side, one letter for each time it properly turns. Wobbles smaller than `least` don't count. */
export function turns(dots: readonly Dot[], least: number): { way: string; at: Dot[] } {
  let way = "", edge = dots[0], from = dots[0];
  const at: Dot[] = [];
  for (const d of dots) {
    const last = way.at(-1);
    if (!last) { if (Math.abs(d[0] - from[0]) >= least) { way = d[0] < from[0] ? "L" : "R"; edge = d; } else if (Math.abs(d[0] - from[0]) > Math.abs(edge[0] - from[0])) edge = d; continue; }
    if (last === "L" ? d[0] <= edge[0] : d[0] >= edge[0]) { edge = d; continue; }
    if (Math.abs(d[0] - edge[0]) >= least) { at.push(edge); way += last === "L" ? "R" : "L"; edge = d; from = d; }
  }
  return { way, at };
}

/** An S: left, back across to the right, and left again, all on the way down. A big one, so an ordinary swipe never looks like it. */
export function isS(dots: readonly Dot[]): boolean {
  if (dots.length < 8) return false;
  const xs = dots.map((d) => d[0]), ys = dots.map((d) => d[1]), left = Math.min(...xs), top = Math.min(...ys), w = Math.max(...xs) - left, h = Math.max(...ys) - top;
  if (h < 90 || w < 36 || w > h * 1.7) return false;
  const { way, at } = turns(dots, w * 0.25), down = (d: Dot) => (d[1] - top) / h;
  return way === "LRL" && down(dots[0]) < 0.4 && down(at[0]) < 0.62 && down(at[1]) > 0.38 && down(at[1]) > down(at[0]) && down(dots.at(-1)!) > 0.6;
}
