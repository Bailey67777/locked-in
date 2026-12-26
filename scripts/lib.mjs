// What the Mac's scripts share: the private database, locked files, and notifications. Never prints a key or an address.
import { createCipheriv, createECDH, createHash, createHmac, createPrivateKey, randomBytes, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = (() => { try { return Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split("\n").map((l) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].replace(/^(['"])(.*)\1$/, "$2")])); } catch { return {}; } })();
export const env = { ...file, ...process.env };
const db = (env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/$/, "");
export const stop = (m) => { console.error(m); process.exit(1); };
if (!db || !env.CLAUDE_API_SECRET) stop("No settings in .env.local");
export const derive = (what) => createHmac("sha256", env.CLAUDE_API_SECRET).update(`life-right:${what}`).digest("hex");
export const space = (w) => `srv-${derive(`space:${w}`).slice(0, 40)}`;
export async function call(method, path, body) {
  const r = await fetch(`${db}/spaces/${path}.json`, { method, headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20_000) }).catch(() => null);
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
const hmac = (k, ...d) => createHmac("sha256", k).update(Buffer.concat(d.map((x) => Buffer.from(x)))).digest();
/** One notification's words, locked for one device (RFC 8291). Exported for the test. */
export function seal(text, p256dh, auth, me = createECDH("prime256v1"), salt = randomBytes(16)) {
  if (!me.getPrivateKey?.call || !(() => { try { return me.getPublicKey(); } catch { return null; } })()) me.generateKeys();
  const you = Buffer.from(p256dh, "base64url"), mine = me.getPublicKey();
  const ikm = hmac(hmac(Buffer.from(auth, "base64url"), me.computeSecret(you)), "WebPush: info\0", you, mine, [1]);
  const prk = hmac(salt, ikm), key = hmac(prk, "Content-Encoding: aes128gcm\0", [1]).subarray(0, 16), nonce = hmac(prk, "Content-Encoding: nonce\0", [1]).subarray(0, 12);
  const c = createCipheriv("aes-128-gcm", key, nonce), head = Buffer.alloc(5);
  head.writeUInt32BE(4096); head[4] = mine.length;
  return Buffer.concat([salt, head, mine, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}
/** Tells every device that asked. Returns how many it reached. */
export async function tell(title, body) {
  const d = Buffer.from(derive("push"), "hex"), e = createECDH("prime256v1");
  e.setPrivateKey(d);
  const pub = e.getPublicKey(), b64 = (x) => Buffer.from(x).toString("base64url"), key = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: b64(d), x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } });
  const site = "https://locked-in-inky.vercel.app", text = JSON.stringify({ web_push: 8030, notification: { title, body, navigate: `${site}/` } });
  let n = 0;
  for (const [id, dev] of Object.entries((await call("GET", `${space("auth")}/devices`)) ?? {})) {
    if (!dev.push) continue;
    const claim = `${b64(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${b64(JSON.stringify({ aud: new URL(dev.push.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43_200, sub: site }))}`;
    const jwt = `${claim}.${b64(sign("sha256", Buffer.from(claim), { key, dsaEncoding: "ieee-p1363" }))}`;
    const r = await fetch(dev.push.endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: `vapid t=${jwt}, k=${b64(pub)}` }, body: seal(text, dev.push.p256dh, dev.push.auth), signal: AbortSignal.timeout(10_000) }).catch(() => null);
    if (r?.ok) n++; else if (r?.status === 404 || r?.status === 410) await call("DELETE", `${space("auth")}/devices/${id}/push`);
  }
  return n;
}
