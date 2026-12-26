import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { derive, get, put, space } from "./db";

/**
 * Pictures and recordings. Each is locked with a key only the server can make, kept apart from everything else, and
 * can only be fetched through a link that names one file, lasts ten minutes and works on a paired device alone.
 */
const KEY = () => createHash("sha256").update(derive("files")).digest();
const TYPES: Record<string, (b: Buffer) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8,
  "audio/mp4": (b) => b.subarray(4, 8).toString() === "ftyp",
  "audio/webm": (b) => b.readUInt32BE(0) === 0x1a45dfa3,
};
export const MAX_FILE = 3_000_000;

export async function keepFile(bytes: Buffer): Promise<{ id: string; type: string } | null> {
  const type = bytes.length > 64 && bytes.length <= MAX_FILE ? Object.keys(TYPES).find((t) => TYPES[t](bytes)) : undefined;
  if (!type) return null;
  const id = randomBytes(12).toString("hex"), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", KEY(), iv);
  c.setAAD(Buffer.from(id));
  const body = Buffer.concat([c.update(bytes), c.final()]);
  await put(`${space("life")}/files/${id}`, { type, data: Buffer.concat([iv, c.getAuthTag(), body]).toString("base64") });
  return { id, type };
}
export async function readFile(id: string): Promise<{ type: string; bytes: Buffer } | null> {
  const f = await get<{ type: string; data: string }>(`${space("life")}/files/${id}`);
  if (!f) return null;
  const raw = Buffer.from(f.data, "base64"), d = createDecipheriv("aes-256-gcm", KEY(), raw.subarray(0, 12));
  d.setAAD(Buffer.from(id));
  d.setAuthTag(raw.subarray(12, 28));
  return { type: f.type, bytes: Buffer.concat([d.update(raw.subarray(28)), d.final()]) };
}

const sign = (id: string, until: string) => createHmac("sha256", derive("links")).update(`${id}.${until}`).digest("base64url").slice(0, 32);
/** Ten to fifteen minutes. Rounded, so the same picture keeps the same address for a while and isn't fetched twice. */
export const linkTo = (id: string) => { const until = String((Math.floor(Date.now() / 300_000) + 3) * 300_000); return `/api/life/photo?id=${id}&until=${until}&sig=${sign(id, until)}`; };
export function linkHolds(q: URLSearchParams): string | null {
  const id = q.get("id") ?? "", until = q.get("until") ?? "", sig = q.get("sig") ?? "", want = Buffer.from(sign(id, until)), have = Buffer.from(sig);
  return /^[a-f0-9]{24}$/.test(id) && Number(until) > Date.now() && have.length === want.length && timingSafeEqual(have, want) ? id : null;
}
