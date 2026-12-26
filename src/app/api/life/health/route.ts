import { timingSafeEqual } from "node:crypto";
import { readHealth } from "@/life/rules/apple";
import { healthKey } from "@/life/server/auth";
import { guard, json } from "@/life/server/http";
import { get, space } from "@/life/server/db";
import type { DayBody } from "@/life/rules/types";
import { write } from "@/life/server/store";

export const dynamic = "force-dynamic";

/** POST from the iPhone Shortcut. Its key can only add sleep and steps: it can't read a thing. */
export const POST = guard(async (req) => {
  const have = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")), want = Buffer.from(healthKey());
  if (have.length !== want.length || !timingSafeEqual(have, want)) return json({ error: "key" }, 401);
  const text = await req.text();
  if (text.length > 100_000) return json({ error: "big" }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: "bad" }, 400); }
  const now = Date.now(), first = Object.keys(readHealth((body ?? {}) as Record<string, unknown>, now)), days = [...new Set(first.map((p) => p.split("/")[1]))];
  const had = Object.fromEntries(await Promise.all(days.map(async (d) => [d, await get<DayBody>(`${space("life")}/days/${d}/body`)] as const)));
  const writes = readHealth((body ?? {}) as Record<string, unknown>, now, (d) => had[d] ?? undefined);
  await write(writes);
  return json({ saved: Object.keys(writes).length });
});
