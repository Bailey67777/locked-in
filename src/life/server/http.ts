import "server-only";

const HEADERS = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(body, { status, headers: { ...HEADERS, ...extra } });

const MAX = 512_000;
/** Reads a small JSON body sent by the app itself, or null. */
export async function read(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return null;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return null;
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Runs a route and never lets an error's own words out. */
export const guard = (fn: (req: Request) => Promise<Response>) => async (req: Request) => {
  try {
    return await fn(req);
  } catch (e) {
    console.error("life:", e instanceof Error ? e.message : "failed");
    return json({ error: "down" }, 503);
  }
};
