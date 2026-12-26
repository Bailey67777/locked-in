import "server-only";
import { createHmac } from "node:crypto";

/**
 * The database, over REST, from the server and nowhere else.
 *
 * It lets anyone in who knows the name of a space and nobody who doesn't, and it won't list them. So the names of
 * Life Right's two spaces (his things, and the devices allowed in) are worked out from the server's secret, 40
 * characters each, and never leave it: not to the browser, not into a log or an error.
 *
 * Never change CLAUDE_API_SECRET: the names would change with it and the app would look empty.
 */
const DB_URL = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ?? "").replace(/\/$/, "");

export function secret(): string {
  const s = process.env.CLAUDE_API_SECRET;
  if (!s || s.length < 16 || !DB_URL) throw new Error("not set up");
  return s;
}
export const derive = (what: string) => createHmac("sha256", secret()).update(`life-right:${what}`).digest("hex");
export const space = (which: "life" | "auth") => `srv-${derive(`space:${which}`).slice(0, 40)}`;

export class DbError extends Error {}

async function call(method: string, path: string, init: { body?: unknown; headers?: Record<string, string>; query?: string } = {}): Promise<Response> {
  const url = `${DB_URL}/spaces/${path.split("/").map(encodeURIComponent).join("/")}.json${init.query ? `?${init.query}` : ""}`;
  try {
    return await fetch(url, { method, cache: "no-store", signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json", ...init.headers }, ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }) });
  } catch {
    throw new DbError("no answer");
  }
}
const ok = (r: Response) => { if (!r.ok) throw new DbError(`said ${r.status}`); return r; };

export const get = async <T>(path: string): Promise<T | null> => (await ok(await call("GET", path)).json()) as T | null;
export const put = async (path: string, value: unknown) => void ok(await call("PUT", path, { body: value, query: "print=silent" }));
export const del = async (path: string) => void ok(await call("DELETE", path));
/** Writes several places at once: all of them or none. */
export const patch = async (path: string, writes: Record<string, unknown>) => void ok(await call("PATCH", path, { body: writes, query: "print=silent" }));

/** Read, change, and write only if nobody else wrote in between. `change` may return undefined to leave it alone. */
export async function swap<T, R>(path: string, change: (now: T | null) => { next?: T | null; result: R }): Promise<R> {
  for (let i = 0; i < 6; i++) {
    const r = ok(await call("GET", path, { headers: { "X-Firebase-ETag": "true" } }));
    const tag = r.headers.get("etag") ?? "";
    const { next, result } = change((await r.json()) as T | null);
    if (next === undefined) return result;
    const w = next === null ? await call("DELETE", path, { headers: { "if-match": tag } }) : await call("PUT", path, { headers: { "if-match": tag }, body: next });
    if (w.ok) return result;
    if (w.status !== 412) ok(w);
  }
  throw new DbError("busy");
}
