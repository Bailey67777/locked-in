#!/usr/bin/env node
// Moves a video along in Life Right. For any Claude chat that is making one of Hugo's videos.
//   node scripts/video-progress.mjs "Price Elasticity with Sausages" 60 "Making the voice"
//   node scripts/video-progress.mjs "Price Elasticity with Sausages" 100 --about description.txt --thumb thumb.jpg --link https://...
//                                      ready for Hugo to review: he sees the title, thumbnail, description and link, and gets a notification
//   node scripts/video-progress.mjs --list      what is being made, what Hugo wants changed, and whether to pause
//   --channel 2 puts a new video on the second channel. A title it doesn't know is added.
// Only Hugo approves a video, and only he posts it. Nothing here can do either.
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { call, keepJpeg, space, stop, tell } from "./lib.mjs";

const args = process.argv.slice(2), opt = {};
for (const k of ["channel", "about", "thumb", "link"]) { const i = args.indexOf(`--${k}`); if (i >= 0) { opt[k] = args[i + 1]; args.splice(i, 2); } }
const at = `${space("life")}/youtube`, yt = (await call("GET", at)) ?? {}, all = Object.entries(yt.videos ?? {}).map(([id, v]) => ({ id, ...v }));
const plain = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), paused = yt.usage?.pct > 70 && yt.usage.resets > Date.now();
// Five places in all: a video waiting for Hugo keeps its place until he has posted it.
const PLACES = 5, his = all.filter((v) => v.state === "review" || v.state === "approved"), room = Math.max(0, PLACES - his.length), making = all.filter((v) => v.state === "making").sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0) || a.at - b.at || a.id.localeCompare(b.id)), active = making.slice(0, room);
const line = (v) => `${v.state === "making" ? `${v.pct ?? 0}%${v.doing ? `, ${v.doing}` : ""}` : { review: "waiting for Hugo", approved: "approved by Hugo", posted: "posted" }[v.state]}: ${v.title}${Object.values(v.fix ?? {}).map((f) => `\n  Hugo wants changed: ${f}`).join("")}`;
if (args[0] === "--list" || !args.length) {
  if (paused) console.log(`PAUSED: ${Math.round(yt.usage.pct)}% of this week's Claude is used. Don't start or carry on with a video until ${new Date(yt.usage.resets).toLocaleString("en-GB")}, unless Hugo says so himself.`);
  console.log([...his, ...active].map(line).join("\n") || "Nothing being made");
  if (making.length > room) console.log(`\nNOT NOW. Hugo has ${PLACES} places for videos, counting the ones waiting for him, so leave these alone until one above is posted:\n${making.slice(room).map((v) => `  ${v.title}`).join("\n")}`);
  process.exit();
}
const [title, p, doing] = args, pct = Number(p);
if (!title || !Number.isFinite(pct) || pct < 0 || pct > 100) stop('Use: video-progress.mjs "title" 0-100 "what is happening"');
if (opt.link && !/^https:\/\//.test(opt.link)) stop("The link has to start with https://");
const q = plain(title), hit = all.find((v) => plain(v.title) === q) ?? all.filter((v) => v.state !== "posted").find((v) => plain(v.title).includes(q) || q.includes(plain(v.title)));
if (hit?.state === "posted" || hit?.state === "approved") stop("Hugo has already approved that one. Leave it as it is.");
if (hit?.state !== "review" && !active.some((v) => v.id === hit?.id) && active.length >= room) stop(`All ${PLACES} of Hugo's places for videos are taken. Stop this one. In them now: ${[...his, ...active].map((v) => v.title).join("; ")}.`);
const list = Object.entries(yt.channels ?? {}).sort((a, b) => a[1].at - b[1].at).map(([id]) => id), channel = list[(Number(opt.channel) || 1) - 1] ?? list[0] ?? "c1";
const id = hit?.id ?? randomBytes(6).toString("hex"), done = pct >= 100;
await call("PATCH", `${at}/videos/${id}`, {
  ...(hit ? {} : { channel, title: title.slice(0, 100), at: Date.now() }),
  state: done ? "review" : "making", pct: Math.round(pct), doing: done || !doing ? null : doing.slice(0, 40), ...(done ? { fix: null } : {}),
  ...(opt.about ? { about: readFileSync(opt.about, "utf8").trim().slice(0, 5000) } : {}), ...(opt.link ? { link: opt.link } : {}), ...(opt.thumb ? { thumb: await keepJpeg(readFileSync(opt.thumb)) } : {}),
});
console.log(line({ title: hit?.title ?? title, state: done ? "review" : "making", pct, doing }));
if (done && hit?.state !== "review") console.log(`Told ${await tell("A video's waiting", hit?.title ?? title)} of his devices.`);
if (paused) console.log("PAUSED: over 70% of this week's Claude is used. Stop here unless Hugo says to carry on.");
