import { pair } from "@/life/server/auth";
import { guard, json, read } from "@/life/server/http";

export const dynamic = "force-dynamic";

/** POST { code, name }: lets one new device in, once. */
export const POST = guard(async (req) => {
  const body = await read(req);
  const cookie = body && (await pair(body.code, body.name));
  return cookie ? json({ ok: true }, 200, { "Set-Cookie": cookie }) : json({ error: "code" }, 401);
});
