import type { Op } from "@/life/rules/ops";
import { allowed } from "@/life/server/auth";
import { guard, json, read } from "@/life/server/http";
import { run } from "@/life/server/store";

export const dynamic = "force-dynamic";

/** POST { ops }: what he did since last time. Answers with how everything stands now. */
export const POST = guard(async (req) => {
  if (!(await allowed(req))) return json({ error: "locked" }, 401);
  const ops = (await read(req))?.ops;
  if (!Array.isArray(ops) || ops.length > 500) return json({ error: "bad" }, 400);
  return json({ ...(await run(ops as Op[])), now: Date.now() });
});
