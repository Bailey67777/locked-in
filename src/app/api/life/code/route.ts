import { allowed, devices, forget, healthKey, newCode } from "@/life/server/auth";
import { connectorToken } from "@/life/server/connector";
import { guard, json, read } from "@/life/server/http";

export const dynamic = "force-dynamic";

/** POST { want: "code" | "devices" | "forget" | "connector" | "health" }: the things in Settings that need the server. */
export const POST = guard(async (req) => {
  const me = await allowed(req);
  if (!me) return json({ error: "locked" }, 401);
  const body = await read(req);
  if (body?.want === "code") return json({ code: await newCode(15) });
  if (body?.want === "health") return json({ key: healthKey() });
  if (body?.want === "connector") return json({ path: `/api/mcp/${connectorToken()}` });
  if (body?.want === "forget" && typeof body.id === "string") await forget(body.id);
  return json({ me, devices: await devices() });
});
