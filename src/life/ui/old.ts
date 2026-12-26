import { act, askOld, upload } from "./store.ts";

/** Opens the old app's locked photos on this phone with his six-digit code, and moves them into Life Right. */
type Vault = { salt: string; iterations: number; wrapped: { iv: string; ct: string } };
type List = { vault: Vault | null; photos: Record<string, Record<string, { id: string; w: number; h: number }>> };
const un64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const to64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const text = (s: string) => new TextEncoder().encode(s);
const sha = async (...p: Uint8Array[]) => { const all = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of p) { all.set(x, at); at += x.length; } return new Uint8Array(await crypto.subtle.digest("SHA-256", all)); };

export async function bringOld(code: string, onMove: (n: number, of: number) => void): Promise<string> {
  const list = await askOld<List>({ want: "list" });
  if (!list) return "That needs signal.";
  const all = Object.entries(list.photos).flatMap(([day, p]) => Object.entries(p).map(([slot, m]) => ({ day, slot, ...m })));
  if (!list.vault || !all.length) return "There are no old photos to bring.";
  const v = list.vault, raw = await crypto.subtle.importKey("raw", text(code.normalize("NFKC").trim()), "PBKDF2", false, ["deriveBits"]);
  const stretched = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: un64(v.salt), iterations: v.iterations }, raw, 256));
  const half = await askOld<{ pepper: string }>({ want: "key", salt: v.salt, proof: to64(await sha(text("hugo-vault-proof:"), stretched)) });
  if (!half) return "Too many tries. Wait an hour.";
  const open = (k: CryptoKey, iv: Uint8Array<ArrayBuffer>, ct: Uint8Array<ArrayBuffer>) => crypto.subtle.decrypt({ name: "AES-GCM", iv }, k, ct);
  const aes = (b: BufferSource) => crypto.subtle.importKey("raw", b, "AES-GCM", false, ["decrypt"]);
  let key: CryptoKey;
  try { key = await aes(await open(await aes(await sha(text("hugo-vault-key:"), stretched, un64(half.pepper))), un64(v.wrapped.iv), un64(v.wrapped.ct))); } catch { return "That code isn't right."; }
  let n = 0;
  for (const p of all) {
    const got = await askOld<{ sealed: string | null }>({ want: "photo", id: p.id });
    if (!got) return `Moved ${n} of ${all.length}. Try again for the rest.`;
    if (got.sealed) { const b = un64(got.sealed), id = await upload(new Blob([await open(key, b.slice(0, 12), b.slice(12))], { type: "image/jpeg" })); if (!id) return `Moved ${n} of ${all.length}. Try again for the rest.`; act({ do: "photo", day: p.day, slot: p.slot, photo: { id, w: p.w, h: p.h, at: 0 } }); }
    onMove(++n, all.length);
  }
  return `All ${n} are in.`;
}
