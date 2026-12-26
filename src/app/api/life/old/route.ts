import { createHmac } from "node:crypto";
import { allowed } from "@/life/server/auth";
import { get, secret, space, swap } from "@/life/server/db";
import { guard, json, read } from "@/life/server/http";

export const dynamic = "force-dynamic";

/**
 * The progress photos from the old app are locked with his six-digit code, which nobody but him has. This hands his own
 * phone what it needs to open them there: the lock, the sealed pictures, and the server's half of the key, ten tries an hour.
 */
const OLD = process.env.NEXT_PUBLIC_DATA_KEY ?? "";
export const POST = guard(async (req) => {
  if (!(await allowed(req))) return json({ error: "locked" }, 401);
  const b = await read(req);
  if (b?.want === "list") {
    const [vault, photos] = await Promise.all([get(`${OLD}/hub/vault`), get<Record<string, Record<string, { id: string; w: number; h: number }>>>(`${OLD}/hub/photos`)]);
    return json({ vault, photos: photos ?? {} });
  }
  if (b?.want === "photo" && typeof b.id === "string" && /^[a-z0-9]{6,30}$/.test(b.id)) return json({ sealed: await get(`${OLD}/body/${b.id}/f`) });
  if (b?.want === "key" && typeof b.salt === "string" && typeof b.proof === "string" && /^[\w+/=]{16,64}$/.test(b.salt) && /^[\w+/=]{16,64}$/.test(b.proof)) {
    const now = Date.now();
    const ok = await swap<number[], boolean>(`${space("auth")}/oldtries`, (was) => { const recent = (was ?? []).filter((t) => t > now - 3600_000); return recent.length >= 10 ? { result: false } : { next: [...recent, now], result: true }; });
    if (!ok) return json({ error: "wait" }, 429);
    const s = createHmac("sha256", process.env.VAULT_SECRET || secret()).update("hugo-vault-secret:v1").digest("hex");
    return json({ pepper: createHmac("sha256", s).update(`vault-pepper:${OLD}:${b.salt}:${b.proof}`).digest("base64") });
  }
  return json({ error: "bad" }, 400);
});
