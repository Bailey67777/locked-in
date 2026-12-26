// What the Mac's scripts share: the private database, locked files, and notifications. Never prints a key or an address.
import { createCipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sendTo } from "../src/life/server/push-core.mts";
export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = (() => { try { return Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split("\n").map((l) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].replace(/^(['"])(.*)\1$/, "$2")])); } catch { return {}; } })();
export const env = { ...file, ...process.env };
const db = (env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/$/, "");
export const stop = (m) => { console.error(m); process.exit(1); };
if (!db || !env.CLAUDE_API_SECRET) stop("No settings in .env.local");
export const derive = (what) => createHmac("sha256", env.CLAUDE_API_SECRET).update(`life-right:${what}`).digest("hex");
export const space = (w) => `srv-${derive(`space:${w}`).slice(0, 40)}`;
export async function call(method, path, body, query = "") {
  const r = await fetch(`${db}/spaces/${path}.json${query}`, { method, headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!r?.ok) stop(`The database didn't answer (${r?.status ?? "no signal"}).`);
  return r.json();
}
/** Locks a JPEG the way the app does, and keeps it. */
export async function keepJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8 || b.length > 3_000_000) stop("The picture has to be a JPEG under 3 MB.");
  const id = randomBytes(12).toString("hex"), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", createHash("sha256").update(derive("files")).digest(), iv);
  c.setAAD(Buffer.from(id));
  const body = Buffer.concat([c.update(b), c.final()]);
  await call("PUT", `${space("life")}/files/${id}`, { type: "image/jpeg", data: Buffer.concat([iv, c.getAuthTag(), body]).toString("base64") });
  return id;
}
/** Tells every device that asked. Returns how many it reached. */
export async function tell(title, body) {
  let n = 0;
  for (const [id, dev] of Object.entries((await call("GET", `${space("auth")}/devices`)) ?? {})) {
    if (!dev.push) continue;
    const r = await sendTo(dev.push, derive("push"), title, body);
    if (r === "sent") n++; else if (r === "gone") await call("DELETE", `${space("auth")}/devices/${id}/push`);
  }
  return n;
}
