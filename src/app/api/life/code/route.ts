import { allowed, devices, forget, healthKey, keepPush, newCode, pushKeys } from "@/life/server/auth";
import { connectorToken } from "@/life/server/connector";
import { tellOne } from "@/life/server/nudge";
import { guard, json, read } from "@/life/server/http";

export const dynamic = "force-dynamic";

/** POST { want: "code" | "devices" | "forget" | "connector" | "health" }: the things in Settings that need the server. */
export const POST = guard(async (req) => {
  const me = await allowed(req);
  if (!me) return json({ error: "locked" }, 401);
  const body = await read(req);
  if (body?.want === "code") return json({ code: await newCode(15) });
  if (body?.want === "push-key") return json({ key: pushKeys().public });
  if (body?.want === "push") {
    const s = body.sub as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | null;
    // Only Apple's, Google's and Mozilla's own push addresses: nothing else is ever called.
    if (!s?.endpoint || !/^https:\/\/([\w-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com)\//.test(s.endpoint) || !s.keys?.p256dh || !s.keys.auth) return json({ error: "bad" }, 400);
    await keepPush(me, { endpoint: s.endpoint.slice(0, 1000), p256dh: s.keys.p256dh.slice(0, 200), auth: s.keys.auth.slice(0, 100) });
    return json({ ok: true });
  }
  if (body?.want === "push-test") return json({ sent: await tellOne(me, "Alerts work", "This is what one looks like.") });
  if (body?.want === "health") return json({ key: healthKey() });
  if (body?.want === "connector") return json({ path: `/api/mcp/${connectorToken()}` });
  if (body?.want === "forget" && typeof body.id === "string") await forget(body.id);
  return json({ me, devices: await devices() });
});
