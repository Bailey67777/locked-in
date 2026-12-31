import { dayAt } from "@/life/rules/days";
import { FEEDS, storyIn, type Story } from "@/life/rules/news";
import { allowed } from "@/life/server/auth";
import { get, put, space } from "@/life/server/db";
import { guard, json } from "@/life/server/http";

export const dynamic = "force-dynamic";

/** POST: today's economics article. Picked once a day from a newspaper's own public feed, which is told nothing about whose app this is. */
export const POST = guard(async (req) => {
  if (!(await allowed(req))) return json({ error: "locked" }, 401);
  const day = dayAt(Date.now()), place = `${space("life")}/oxford/read`, had = await get<Story>(place);
  if (had?.day === day) return json(had);
  for (const feed of FEEDS) {
    const xml = await fetch(feed.url, { cache: "no-store", signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.text() : ""), () => "");
    const story = storyIn(xml.slice(0, 400_000), feed, day, had?.url);
    if (story) { await put(place, story); return json(story); }
  }
  return had ? json(had) : json({ error: "news" }, 502);
});
