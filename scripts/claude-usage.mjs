#!/usr/bin/env node
// Claude Code runs this as its status line. It shows the week's use, and sends it to Life Right at most every ten minutes.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
let week;
try { week = JSON.parse(readFileSync(0, "utf8")).rate_limits?.seven_day; } catch { /* nothing to show yet */ }
const pct = Number(week?.used_percentage), resets = Number(week?.resets_at) * 1000;
if (Number.isFinite(pct) && resets > Date.now()) {
  console.log(`${Math.round(pct)}% of this week's Claude used`);
  const mark = join(tmpdir(), "life-right-usage");
  let last = 0;
  try { last = statSync(mark).mtimeMs; } catch { /* first time */ }
  if (Date.now() - last > 600_000) {
    writeFileSync(mark, "");
    const { call, space } = await import("./lib.mjs");
    await call("PUT", `${space("life")}/youtube/usage`, { pct, resets, at: Date.now() });
  }
}
