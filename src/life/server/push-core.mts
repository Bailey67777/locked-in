import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign, type ECDH } from "node:crypto";

/** Notifications, for the server and for the Mac's scripts alike. Nothing here reads a setting or prints anything. */
export type Sub = { endpoint: string; p256dh: string; auth: string };
export const SITE = "https://locked-in-inky.vercel.app";

const hmac = (k: Buffer, ...d: (string | Buffer | number[])[]) => createHmac("sha256", k).update(Buffer.concat(d.map((x) => Buffer.from(x as string)))).digest();
const fresh = () => { const e = createECDH("prime256v1"); e.generateKeys(); return e; };
/** One notification's words, locked for one device (RFC 8291). */
export function seal(text: string, p256dh: string, auth: string, me: ECDH = fresh(), salt: Buffer = randomBytes(16)): Buffer {
  const you = Buffer.from(p256dh, "base64url"), mine = me.getPublicKey();
  const ikm = hmac(hmac(Buffer.from(auth, "base64url"), me.computeSecret(you)), "WebPush: info\0", you, mine, [1]);
  const prk = hmac(salt, ikm), key = hmac(prk, "Content-Encoding: aes128gcm\0", [1]).subarray(0, 16), nonce = hmac(prk, "Content-Encoding: nonce\0", [1]).subarray(0, 12);
  const c = createCipheriv("aes-128-gcm", key, nonce), head = Buffer.alloc(5);
  head.writeUInt32BE(4096);
  head[4] = mine.length;
  return Buffer.concat([salt, head, mine, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}

/** Sends one, signed with the app's own key. "gone" means that device has turned them off. */
export async function sendTo(sub: Sub, secret: string, title: string, body: string): Promise<"sent" | "gone" | "failed"> {
  const d = Buffer.from(secret, "hex"), e = createECDH("prime256v1");
  e.setPrivateKey(d);
  const pub = e.getPublicKey(), b64 = (x: string | Buffer) => Buffer.from(x as string).toString("base64url");
  const key = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: b64(d), x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } });
  const claim = `${b64(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${b64(JSON.stringify({ aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43_200, sub: SITE }))}`;
  const jwt = `${claim}.${b64(sign("sha256", Buffer.from(claim), { key, dsaEncoding: "ieee-p1363" }))}`;
  const text = JSON.stringify({ web_push: 8030, notification: { title, body, navigate: `${SITE}/` } });
  const r = await fetch(sub.endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: `vapid t=${jwt}, k=${b64(pub)}` }, body: new Uint8Array(seal(text, sub.p256dh, sub.auth)), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return r?.ok ? "sent" : r?.status === 404 || r?.status === 410 ? "gone" : "failed";
}
