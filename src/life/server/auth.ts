import "server-only";
import { createECDH, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { del, derive, get, patch, put, space, swap } from "./db";

/**
 * Who gets in. Two locks, and both have to open before anything is read:
 *   1. The device: paired once with a long code that works a single time. It then carries a cookie no script can read.
 *   2. The passcode, every time the app is opened, checked here and never on the phone. Five wrong tries and the
 *      device waits five minutes. A right one gives a pass that lives only in the page's memory.
 * A device that isn't paired always gets the same answer, whatever passcode it sends.
 */
export const TRIES = 5;
export const WAIT = 5 * 60_000;
const PASS_MS = 12 * 3600_000;
const COOKIE = process.env.NODE_ENV === "production" && !process.env.LIFE_LOCAL ? "__Host-life" : "life";
const MONTHS_13 = 400 * 86_400;

type Device = { name: string; hash: string; made: number; seen?: number; bad?: { n: number; until?: number } };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
const at = (path: string) => `${space("auth")}/${path}`;

/* ---------- pairing ---------- */

// No letters that look like each other.
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
export const tidy = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** A new one-time code: 20 letters, too many to ever guess. Only its fingerprint is kept. */
export async function newCode(minutes: number): Promise<string> {
  const code = Array.from(randomBytes(40)).filter((b) => b < 240).slice(0, 20).map((b) => ALPHABET[b % 30]).join("");
  if (code.length < 20) return newCode(minutes);
  await put(at(`codes/${sha(code)}`), { until: Date.now() + minutes * 60_000 });
  return code.match(/.{5}/g)!.join("-");
}

/** Uses up a code. Returns the cookie for the new device, or null when the code isn't one. */
export async function pair(code: unknown, name: unknown): Promise<string | null> {
  if (typeof code !== "string" || tidy(code).length !== 20) return null;
  const good = await swap<{ until: number }, boolean>(at(`codes/${sha(tidy(code))}`), (now) => ({ next: now ? null : undefined, result: Boolean(now && now.until > Date.now()) }));
  if (!good) return null;
  const id = randomBytes(9).toString("hex");
  const key = randomBytes(32).toString("base64url");
  await put(at(`devices/${id}`), { name: String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 40) || "A device", hash: sha(key), made: Date.now() } satisfies Device);
  return cookie(`${id}.${key}`);
}

const cookie = (value: string) => `${COOKIE}=${value}; Path=/; Max-Age=${MONTHS_13}; HttpOnly; SameSite=Strict${COOKIE.startsWith("__Host") ? "; Secure" : ""}`;

function sent(req: Request): { id: string; key: string; value: string } | null {
  const value = (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? "";
  const m = /^([a-f0-9]{18})\.([\w-]{43})$/.exec(value);
  return m ? { id: m[1], key: m[2], value } : null;
}

async function device(req: Request): Promise<{ id: string; device: Device; value: string } | null> {
  const s = sent(req);
  if (!s) return null;
  const d = await get<Device>(at(`devices/${s.id}`));
  return d?.hash && same(d.hash, sha(s.key)) ? { id: s.id, device: d, value: s.value } : null;
}

export const isPaired = async (req: Request) => Boolean(await device(req));

/* ---------- the passcode ---------- */

const codeHash = (pass: string) => createHmac("sha256", derive("passcode")).update(pass).digest("hex");

export type Opened = { ok: true; pass: string; cookie: string } | { ok: false; status: 401; error: "unpaired" } | { ok: false; status: 403; error: "wrong"; left: number } | { ok: false; status: 423; error: "wait"; until: number } | { ok: false; status: 503; error: "no-passcode" };

export async function open(req: Request, pass: unknown): Promise<Opened> {
  const who = await device(req);
  if (!who) return { ok: false, status: 401, error: "unpaired" };
  const now = Date.now();
  const bad = at(`devices/${who.id}/bad`);
  // The try is counted before it is looked at, so a hundred at once can't slip under the limit.
  const [until, want] = await Promise.all([
    swap<{ n: number; until?: number }, number | { n: number }>(bad, (was) => {
      if (was?.until && was.until > now) return { result: was.until };
      const n = (was?.until ? 0 : (was?.n ?? 0)) + 1;
      return { next: n >= TRIES ? { n, until: now + WAIT } : { n }, result: { n } };
    }),
    get<string>(at("passcode")),
  ]);
  if (typeof until === "number") return { ok: false, status: 423, error: "wait", until };
  if (!want) return { ok: false, status: 503, error: "no-passcode" };
  if (typeof pass !== "string" || pass.length > 12 || !same(codeHash(pass), want)) return until.n >= TRIES ? { ok: false, status: 423, error: "wait", until: now + WAIT } : { ok: false, status: 403, error: "wrong", left: TRIES - until.n };
  await patch(at(`devices/${who.id}`), { bad: null, seen: now });
  const body = `${who.id}.${now + PASS_MS}`;
  return { ok: true, pass: `${body}.${sign(body)}`, cookie: cookie(who.value) };
}

const sign = (body: string) => createHmac("sha256", derive("pass")).update(body).digest("base64url");

/** Is this request from a paired device with the app open on it? Returns the device's id. */
export async function allowed(req: Request): Promise<string | null> {
  const [id, until, sig] = (req.headers.get("x-life") ?? "").split(".");
  if (!id || !until || !sig || !same(sig, sign(`${id}.${until}`)) || !(Number(until) > Date.now())) return null;
  const who = await device(req);
  return who?.id === id ? id : null;
}

/** For the iPhone Shortcut: only lets it add sleep and steps. */
export const healthKey = () => derive("health").slice(0, 40);

/** The keys for notifications, made from the server's secret so there is nothing more to set up. */
export function pushKeys() {
  const e = createECDH("prime256v1");
  e.setPrivateKey(Buffer.from(derive("push"), "hex"));
  return { public: e.getPublicKey().toString("base64url") };
}
export const keepPush = (id: string, sub: unknown) => patch(at(`devices/${id}`), { push: sub });

export async function devices(): Promise<{ id: string; name: string; made: number; seen?: number }[]> {
  return Object.entries((await get<Record<string, Device>>(at("devices"))) ?? {}).map(([id, d]) => ({ id, name: d.name, made: d.made, seen: d.seen }));
}
export const forget = (id: string) => (/^[a-f0-9]{18}$/.test(id) ? del(at(`devices/${id}`)) : Promise.resolve());
