#!/usr/bin/env node
// Keeps Life Right safe, and brings it back. Never prints a key, an address or anything he wrote.
//   node scripts/backup.mjs                  saves today's copy: on this Mac, and locked in iCloud Drive
//   node scripts/backup.mjs --list           the days there is a copy of
//   node scripts/backup.mjs --check          opens the newest copy, on the Mac and from iCloud, and proves every file is there
//   node scripts/backup.mjs --restore 2027-03-06 --yes     puts that day's copy back. Saves what is there now first.
// Everything but the pictures is one small file for each day. Pictures and recordings never change, so each is copied once.
// The iCloud copy is locked with a key made from CLAUDE_API_SECRET: without that secret nobody can open it, him included.
// A Mac job runs this every night (scripts/com.hugo.liferight.backup.plist). If the Mac is asleep it runs when it wakes.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { call, derive, env, root, space, stop } from "./lib.mjs";

const test = env.CLAUDE_API_SECRET.startsWith("test-"), cloudHome = join(homedir(), "Library/Mobile Documents/com~apple~CloudDocs");
const here = env.LIFE_BACKUPS || join(root, "backups", test ? "test" : "nightly"), cloud = env.LIFE_CLOUD || (!test && existsSync(cloudHome) ? join(cloudHome, "Life Right backup") : "");
const life = space("life"), day = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }), args = process.argv.slice(2);
const key = () => createHash("sha256").update(derive("backup")).digest();
const lock = (b) => { const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv), body = Buffer.concat([c.update(b), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]); };
const unlock = (b) => { const d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); };
/** Written beside and then moved into place, so a copy is never half there. */
const put = (to, b) => { writeFileSync(`${to}.part`, b, { mode: 0o600 }); renameSync(`${to}.part`, to); };
const shallow = async (path) => Object.keys((await call("GET", path, undefined, "?shallow=true")) ?? {});
const days = (dir, end) => (existsSync(dir) ? readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}/.test(f) && f.endsWith(end)).map((f) => f.slice(0, 10)).sort() : []);
/** Every day for five weeks, and then the first of each month for good. */
const old = (all) => all.slice(0, -35).filter((d, i, a) => a.findIndex((x) => x.slice(0, 7) === d.slice(0, 7)) !== i);
const flat = (v) => (v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${k}:${flat(v[k])}`).join()}}` : JSON.stringify(v));

async function save(name = day) {
  for (const d of [here, join(here, "files"), ...(cloud ? [cloud, join(cloud, "files")] : [])]) mkdirSync(d, { recursive: true, mode: 0o700 });
  const parts = (await shallow(life)).filter((p) => p !== "files"), data = {};
  for (const p of parts) data[p] = await call("GET", `${life}/${p}`);
  if (!Object.keys(data.habits ?? {}).length) stop("There are no habits in the database, so something is wrong. Nothing was saved, and the older copies are still there.");
  const zipped = gzipSync(JSON.stringify({ made: Date.now(), data }));
  put(join(here, `${name}.json.gz`), zipped);
  if (cloud) put(join(cloud, `${name}.locked`), lock(zipped));
  let fresh = 0;
  const ids = parts.length ? await shallow(`${life}/files`) : [];
  for (const id of ids) {
    if (!/^[a-f0-9]{24}$/.test(id)) continue;
    const mine = join(here, "files", id);
    if (!existsSync(mine)) { put(mine, JSON.stringify(await call("GET", `${life}/files/${id}`))); fresh++; }
    // Pictures are already locked by the app, so they go to iCloud as they are.
    if (cloud && !existsSync(join(cloud, "files", id))) copyFileSync(mine, join(cloud, "files", id));
  }
  for (const [dir, end] of [[here, ".json.gz"], ...(cloud ? [[cloud, ".locked"]] : [])]) for (const d of old(days(dir, end))) unlinkSync(join(dir, d + end));
  console.log(`Saved ${name}: ${Object.keys(data.days ?? {}).length} days, ${ids.length} pictures and recordings (${fresh} new)${cloud ? ", and a locked copy in iCloud Drive" : ""}.`);
  return ids.length;
}
const read = (name, from = "mac") => JSON.parse(gunzipSync(from === "mac" ? readFileSync(join(here, `${name}.json.gz`)) : unlock(readFileSync(join(cloud, `${name}.locked`)))));
const wanted = (v, out = new Set()) => { if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if ((k === "id" || k === "thumb") && /^[a-f0-9]{24}$/.test(x)) out.add(x); wanted(x, out); } return out; };

if (args.includes("--list")) console.log(days(here, ".json.gz").join("\n") || "None yet.");
else if (args.includes("--check")) {
  const last = days(here, ".json.gz").at(-1);
  if (!last) stop("There is no copy yet.");
  const mac = read(last);
  if (cloud && flat(read(last, "cloud").data) !== flat(mac.data)) stop("The iCloud copy doesn't match the one on the Mac.");
  const have = await shallow(`${life}/files`), gone = [...wanted(mac.data)].filter((id) => have.includes(id) && !existsSync(join(here, "files", id)));
  if (gone.length) stop(`${gone.length} pictures are missing from the copy.`);
  console.log(`${last} opens${cloud ? ", on the Mac and from iCloud," : ""} and nothing is missing.`);
} else if (args.includes("--restore")) {
  const name = args[args.indexOf("--restore") + 1];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(name ?? "") || !days(here, ".json.gz").includes(name)) stop("Say which day. See --list.");
  if (!args.includes("--yes")) stop(`This replaces everything in Life Right with the copy from ${name}. If Hugo has said so, add --yes.`);
  const { data } = read(name), now = await shallow(life);
  if (now.length) { mkdirSync(join(here, "before-restore"), { recursive: true, mode: 0o700 }); const was = {}; for (const p of now) if (p !== "files") was[p] = await call("GET", `${life}/${p}`); put(join(here, "before-restore", `${Date.now()}.json.gz`), gzipSync(JSON.stringify({ made: Date.now(), data: was }))); }
  const there = new Set(await shallow(`${life}/files`));
  let back = 0;
  for (const id of readdirSync(join(here, "files"))) if (/^[a-f0-9]{24}$/.test(id) && !there.has(id)) { await call("PUT", `${life}/files/${id}`, JSON.parse(readFileSync(join(here, "files", id), "utf8"))); back++; }
  await call("PATCH", life, { ...Object.fromEntries(now.filter((p) => p !== "files" && !(p in data)).map((p) => [p, null])), ...data });
  for (const [p, v] of Object.entries(data)) if (flat(await call("GET", `${life}/${p}`)) !== flat(v)) stop(`${p} didn't come back right. What was there before is in before-restore.`);
  console.log(`${name} is back: ${Object.keys(data.days ?? {}).length} days, and ${back} pictures that were missing. What was there before is kept in before-restore.`);
} else {
  await save();
  // So the app can say when it was last saved.
  await call("PUT", `${life}/settings/backup`, Date.now());
}
