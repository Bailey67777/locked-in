import { allowed, isPaired } from "@/life/server/auth";
import { MAX_FILE, keepFile, linkHolds, readFile } from "@/life/server/files";
import { guard, json } from "@/life/server/http";

export const dynamic = "force-dynamic";

/** GET a picture or recording: needs a paired device and a link that hasn't run out. */
export const GET = guard(async (req) => {
  const id = linkHolds(new URL(req.url).searchParams);
  if (!(await isPaired(req)) || !id) return json({ error: "no" }, 404);
  const f = await readFile(id);
  if (!f) return json({ error: "no" }, 404);
  return new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.type, "Content-Length": String(f.bytes.length), "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
});

/** POST the bytes of one: needs the app open. */
export const POST = guard(async (req) => {
  if (!(await allowed(req))) return json({ error: "locked" }, 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE) return json({ error: "big" }, 413);
  const kept = await keepFile(Buffer.from(await req.arrayBuffer()));
  return kept ? json(kept) : json({ error: "bad" }, 400);
});
