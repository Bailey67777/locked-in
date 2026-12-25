// Views for the YouTube page in public/os. YouTube's public list of a channel's last 15 videos carries each one's view count
// and needs no key, but a browser may not read it from another site, so the server does. It only ever talks to youtube.com.
const ID = /^UC[\w-]{22}$/;
const get = (url: string) =>
  fetch(url, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en-GB,en", Cookie: "SOCS=CAI" }, next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) });

export async function GET(request: Request) {
  const asked = (new URL(request.url).searchParams.get("c") ?? "").trim().slice(0, 200);
  let id = asked.match(/(?:^|\/channel\/)(UC[\w-]{22})(?:$|[/?])/)?.[1] ?? "";
  try {
    if (!id) {
      const name = asked.match(/(?:^|youtube\.com\/)@?([\p{L}\p{N}._·-]{3,40})(?:$|[/?])/u)?.[1];
      if (!name) return Response.json({ error: "none" }, { status: 404 });
      const page = await get(`https://www.youtube.com/@${encodeURIComponent(name)}`);
      if (page.status === 404) return Response.json({ error: "none" }, { status: 404 });
      if (!page.ok) return Response.json({ error: "youtube" }, { status: 502 });
      const html = await page.text();
      id = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)?.[1] ?? html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] ?? "";
      if (!ID.test(id)) return Response.json({ error: "youtube" }, { status: 502 });
    }
    const feed = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
    // A channel with nothing on it yet has no list at all.
    if (feed.status === 404) return Response.json({ id, videos: [] });
    if (!feed.ok) return Response.json({ error: "youtube" }, { status: 502 });
    const videos = (await feed.text()).split("<entry>").slice(1).flatMap((e) => {
      const v = e.match(/<yt:videoId>([\w-]{11})</)?.[1];
      return v ? [{ id: v, views: Number(e.match(/<media:statistics views="(\d+)"/)?.[1] ?? 0) }] : [];
    });
    return Response.json({ id, videos });
  } catch {
    return Response.json({ error: "youtube" }, { status: 502 });
  }
}
