import type { DayKey } from "./days.ts";

/** One thing to read about economics, the same one all day. `words` is the paper's own short summary. */
export type Story = { day: DayKey; title: string; words: string; from: string; url: string };
export const FEEDS = [
  { from: "The Guardian", url: "https://www.theguardian.com/business/economics/rss", host: /^www\.theguardian\.com$/ },
  { from: "BBC News", url: "https://feeds.bbci.co.uk/news/business/economy/rss.xml", host: /^(www\.)?bbc\.(co\.uk|com)$/ },
] as const;

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const letters = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, k: string) => {
  if (k[0] !== "#") return NAMED[k.toLowerCase()] ?? all;
  const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : Number(k.slice(1));
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
});
/** Only the writing: feeds wrap it in CDATA, pages and tags. */
const plain = (s: string) => letters(letters(s.replace(/<!\[CDATA\[|\]\]>/g, "")).replace(/<\/(p|li)>/gi, " ").replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
const inside = (item: string, tag: string) => new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(item)?.[1] ?? "";
const MOST = 45;

/** The newest proper article in a feed: no live pages, no corrections, and not the one he had before. */
export function storyIn(xml: string, feed: (typeof FEEDS)[number], day: DayKey, before?: string): Story | null {
  for (const [, item] of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const title = plain(inside(item, "title")).replace(/\s+[–-]\s+(business live|live)$/i, ""), link = plain(inside(item, "link"));
    let url: URL;
    try { url = new URL(link); } catch { continue; }
    if (url.protocol !== "https:" || !feed.host.test(url.hostname)) continue;
    url.search = ""; url.hash = "";
    const all = plain(inside(item, "description")).replace(/\s*Continue reading.*$/i, "").split(" ");
    if (!title || title.length > 160 || all.length < 9 || url.href === before || /\/live\/|\/video\/|\/audio\/|\/picture\/|\/commentisfree\/picture/.test(url.pathname) || /as it happened|corrections/i.test(title)) continue;
    return { day, title, words: all.length > MOST ? `${all.slice(0, MOST).join(" ").replace(/[,;:.–-]+$/, "")}…` : all.join(" "), from: feed.from, url: url.href };
  }
  return null;
}
