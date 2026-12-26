import { open } from "@/life/server/auth";
import { guard, json, read } from "@/life/server/http";
import { load } from "@/life/server/store";

export const dynamic = "force-dynamic";

/** POST { pass }: the passcode. Nothing of his is even read until it is right. */
export const POST = guard(async (req) => {
  const r = await open(req, (await read(req))?.pass);
  if (!r.ok) {
    const { ok: _, status, ...rest } = r;
    void _;
    return json(rest, status);
  }
  return json({ pass: r.pass, tree: await load(), now: Date.now() }, 200, { "Set-Cookie": r.cookie });
});
