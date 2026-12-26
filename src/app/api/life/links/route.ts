import { allowed } from "@/life/server/auth";
import { linkTo } from "@/life/server/files";
import { guard, json, read } from "@/life/server/http";

export const dynamic = "force-dynamic";

/** POST { ids }: short-lived addresses for his pictures. */
export const POST = guard(async (req) => {
  if (!(await allowed(req))) return json({ error: "locked" }, 401);
  const ids = (await read(req))?.ids;
  if (!Array.isArray(ids) || ids.length > 100) return json({ error: "bad" }, 400);
  return json({ links: Object.fromEntries(ids.filter((i): i is string => typeof i === "string" && /^[a-f0-9]{24}$/.test(i)).map((i) => [i, linkTo(i)])) });
});
