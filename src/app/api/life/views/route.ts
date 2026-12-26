import { dayAt } from "@/life/rules/days";
import type { YouTube } from "@/life/rules/types";
import { allowed } from "@/life/server/auth";
import { get as db, space } from "@/life/server/db";
import { guard, json, read } from "@/life/server/http";
import { load, write } from "@/life/server/store";

export const dynamic = "force-dynamic";

const get = (url: string) => fetch(url, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-GB,en", Cookie: "SOCS=CAI" }, cache: "no-store", signal: AbortSignal.timeout(8000) });

/** A channel's id from its @name or link. Only ever talks to youtube.com. */
async function find(asked: string): Promise<string | null> {
  const id = asked.match(/(?:^|\/channel\/)(UC[\w-]{22})(?:$|[/?])/)?.[1];
  if (id) return id;
  const name = asked.match(/(?:^|youtube\.com\/)@?([\p{L}\p{N}._·-]{3,40})(?:$|[/?])/u)?.[1];
  if (!name) return null;
  const page = await get(`https://www.youtube.com/@${encodeURIComponent(name)}`);
  if (!page.ok) return null;
  const html = await page.text();
  return html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1] ?? html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] ?? null;
}

/** Every view the channel has ever had, from its About page. */
async function total(id: string): Promise<number | null> {
  const r = await get(`https://www.youtube.com/channel/${id}/about`).catch(() => null);
  if (!r?.ok) return null;
  const all = [...(await r.text()).matchAll(/"viewCountText":\{?"?(?:simpleText":)?"?([\d,]+) views?"/g)].map((m) => Number(m[1].replace(/,/g, "")));
  return all.length ? Math.max(...all) : null;
}
/** The channel's full total. If that page is having a moment, the views on its last 15 videos, but never less than was seen before: older videos aren't on that list. No list means nothing is up yet. */
async function views(id: string, before: number): Promise<number | null> {
  const [all, some] = await Promise.all([total(id), latest(id, before > 0)]);
  const n = Math.max(all ?? 0, some ?? 0);
  return all === null && some === null ? null : n >= before || all !== null ? n : null;
}
async function latest(id: string, before: boolean): Promise<number | null> {
  const r = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`).catch(() => null);
  if (r?.status === 404) return before ? null : 0;
  return r?.ok ? [...(await r.text()).matchAll(/<media:statistics views="(\d+)"/g)].reduce((n, m) => n + Number(m[1]), 0) : null;
}

/** POST { channel, link } links a channel. POST {} looks up today's views for them all. */
export const POST = guard(async (req) => {
  if (!(await allowed(req))) return json({ error: "locked" }, 401);
  const b = await read(req);
  if (typeof b?.channel === "string" && typeof b.link === "string") {
    if (!/^[\w-]{1,40}$/.test(b.channel) || !(await db(`${space("life")}/youtube/channels/${b.channel}`))) return json({ error: "bad" }, 400);
    const id = await find(b.link.trim().slice(0, 200)).catch(() => null);
    if (!id) return json({ error: "none" }, 404);
    await write({ [`youtube/channels/${b.channel}/yt`]: id });
  }
  const yt = (await db<YouTube>(`${space("life")}/youtube`)) ?? {}, list = yt.channels ?? {}, today = dayAt(Date.now());
  const found = await Promise.all(Object.entries(list).map(async ([c, { yt: id }]) => [c, id ? await views(id, Math.max(0, ...Object.values(yt.views?.[c] ?? {}))) : null] as const));
  await write(Object.fromEntries(found.filter(([, n]) => n !== null).map(([c, n]) => [`youtube/views/${c}/${today}`, n])));
  return json({ tree: await load() });
});
