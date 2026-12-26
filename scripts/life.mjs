#!/usr/bin/env node
// Looks after Life Right from this Mac. Reads the secret from .env.local and never prints it, or anything he wrote.
//   node scripts/life.mjs pair              makes a one-time code for a new device, and copies it (pair 24: good for 24 hours)
//   node scripts/life.mjs passcode          sets the passcode (type it, press return)
//   node scripts/life.mjs devices           who is paired
//   node scripts/life.mjs unpair <id>       takes a device off
//   node scripts/life.mjs import            brings over the old app's days, marks, grades, targets and exams (safe to run again)
//   node scripts/life.mjs import-photos     moves the old app's day photos over, locked (safe to run again)
//   node scripts/life.mjs fresh             puts everything so far away (kept under archive/), leaving the habits list
//   node scripts/life.mjs backup            saves everything in Life Right to backups/
//   node scripts/life.mjs not-now "idea"    puts an idea on the Not now list
import { createCipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = Object.fromEntries(readFileSync(join(root, ".env.local"), "utf8").split("\n").map((l) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].replace(/^(['"])(.*)\1$/, "$2")]));
const env = { ...file, ...process.env };
const db = (env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "").replace(/\/$/, "");
const derive = (what) => createHmac("sha256", env.CLAUDE_API_SECRET).update(`life-right:${what}`).digest("hex");
const space = (w) => `srv-${derive(`space:${w}`).slice(0, 40)}`;
const sha = (s) => createHash("sha256").update(s).digest("hex");
async function call(method, path, body) {
  const r = await fetch(`${db}/spaces/${path}.json`, { method, headers: { "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (!r?.ok) { console.error(`The database didn't answer (${r?.status ?? "no signal"}).`); process.exit(1); }
  return r.json();
}
const LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const [cmd, arg] = process.argv.slice(2);
const cmds = {
  async pair() {
    const hours = Math.min(48, Math.max(1, Number(arg) || 1));
    const code = Array.from(randomBytes(60)).filter((b) => b < 240).slice(0, 20).map((b) => LETTERS[b % 30]).join("");
    await call("PUT", `${space("auth")}/codes/${sha(code)}`, { until: Date.now() + hours * 3600_000 });
    const shown = code.match(/.{5}/g).join("-");
    if (process.platform === "darwin" && process.stdout.isTTY) spawnSync("pbcopy", { input: shown });
    console.log(`${shown}\nWorks once, for the next ${hours === 1 ? "hour" : hours + " hours"}.`);
  },
  async passcode() {
    let pass = "";
    if (process.stdin.isTTY) { const rl = createInterface({ input: process.stdin, output: process.stdout }); pass = await rl.question("New passcode: "); rl.close(); } else pass = readFileSync(0, "utf8");
    pass = pass.trim();
    if (!/^\d{2}$/.test(pass)) { console.error("It has to be two digits."); process.exit(1); }
    await call("PUT", `${space("auth")}/passcode`, createHmac("sha256", derive("passcode")).update(pass).digest("hex"));
    console.log("Passcode set.");
  },
  async devices() {
    const all = Object.entries((await call("GET", `${space("auth")}/devices`)) ?? {});
    console.log(all.map(([id, d]) => `${id}  ${d.name}  last opened ${d.seen ? new Date(d.seen).toLocaleString("en-GB") : "never"}`).join("\n") || "Nothing paired.");
  },
  async unpair() { if (!/^[a-f0-9]{18}$/.test(arg ?? "")) return console.error("Give the id from devices."); await call("DELETE", `${space("auth")}/devices/${arg}`); console.log("Off."); },
  async import() {
    const old = `${env.NEXT_PUBLIC_DATA_KEY}`;
    const [days, hub, have] = await Promise.all([call("GET", `${old}/days`), call("GET", `${old}/hub`), call("GET", space("life"))]);
    const w = {}, arr = (v) => (Array.isArray(v) ? v : Object.values(v ?? {})).filter(Boolean);
    let n = 0;
    for (const [day, d] of Object.entries(days ?? {})) {
      const now = have?.days?.[day];
      if (now && !now.list) continue; // already lived in Life Right
      const todos = arr(d.todos), habits = arr(d.habits);
      const list = (habits.length ? habits : todos.filter((t) => t.habitId).map((t) => ({ id: t.habitId, name: t.text, done: t.done }))).filter((h) => /^[A-Za-z0-9_-]{1,40}$/.test(h.id ?? "") && h.name);
      const journal = [d.journal, d.recall].map((x) => (x ?? "").trim()).filter(Boolean).join("\n\n");
      const at = d.submitted?.at ?? d.updatedAt ?? Date.parse(`${day}T21:00:00Z`);
      const ticks = Object.fromEntries(list.filter((h) => h.done || todos.some((t) => t.habitId === h.id && t.done)).map((h) => [h.id, at]));
      if (!Object.keys(ticks).length && !journal && !d.submitted) continue;
      w[`days/${day}`] = { ...(now?.photos ? { photos: now.photos } : {}), list: list.map((h) => ({ id: h.id, name: String(h.name).slice(0, 60) })), ...(Object.keys(ticks).length ? { ticks } : {}), ...(journal ? { journal, journalAt: at } : {}), ...(d.submitted ? { submitted: at } : {}) };
      n++;
    }
    const count = (o) => Object.keys(o ?? {}).length;
    for (const [day, r] of Object.entries(hub?.ratings ?? {})) if (!have?.ratings?.[day]) w[`ratings/${day}`] = { score: r.score, at: r.at, ...(r.why ? { why: r.why } : {}) };
    for (const [id, g] of Object.entries(hub?.grades ?? {})) w[`grades/${id}`] = { subject: g.subject, grade: g.grade ?? "", date: g.date, label: g.label ?? "", ...(g.score ? { score: g.score } : {}), at: g.at };
    for (const [id, e] of Object.entries(hub?.settings?.exams ?? {})) if (!have?.exams?.[id]) w[`exams/${id}`] = { title: e.title, date: e.date, ...(e.subject ? { subject: e.subject } : {}) };
    for (const [s, t] of Object.entries({ further: "A*", ...(hub?.settings?.targets ?? {}) })) if (!have?.settings?.targets?.[s]) w[`settings/targets/${s}`] = t;
    await call("PATCH", space("life"), w);
    const now = await call("GET", space("life"));
    console.log(`Brought over ${n} days, ${count(hub?.ratings)} marks, ${count(hub?.grades)} grades, ${count(hub?.settings?.exams)} exams and the targets. The old app was only read.`);
    console.log(`Life Right now holds ${count(now.days)} days, ${count(now.ratings)} marks, ${count(now.grades)} grades, ${count(now.exams)} exams, ${count(now.settings?.targets)} targets.`);
  },
  async "import-photos"() {
    // Moves bytes only: nothing is opened, shown or changed.
    const old = env.NEXT_PUBLIC_DATA_KEY, key = createHash("sha256").update(derive("files")).digest(), life = space("life");
    const [photos, feed, days] = await Promise.all([call("GET", `${old}/photos`), call("GET", `${old}/feed`), call("GET", `${life}/days`)]);
    const jobs = Object.entries(photos ?? {}).map(([day, p]) => ({ day, slot: "day", data: p.data }));
    for (const [day, f] of Object.entries(feed ?? {})) [...new Set([f.cover, ...Object.keys(f.slides ?? {})].filter(Boolean))].forEach((id, i) => jobs.push({ day, slot: `feed-${String(i).padStart(2, "0")}`, from: id, cap: f.slides?.[id]?.h }));
    let moved = 0, had = 0; const odd = [];
    for (const j of jobs) {
      if (days?.[j.day]?.photos?.[j.slot]) { had++; continue; }
      const data = j.data ?? (await call("GET", `${old}/feedimg/${j.from}`));
      const b = Buffer.from(String(data ?? "").replace(/^data:[^,]*,/, ""), "base64");
      if (b[0] !== 0xff || b[1] !== 0xd8) { odd.push(`${j.day} ${j.slot}`); continue; }
      let w = 0, h = 0; for (let i = 2; i < b.length - 9; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break; }
      const id = randomBytes(12).toString("hex"), iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
      c.setAAD(Buffer.from(id));
      const body = Buffer.concat([c.update(b), c.final()]);
      await call("PUT", `${life}/files/${id}`, { type: "image/jpeg", data: Buffer.concat([iv, c.getAuthTag(), body]).toString("base64") });
      await call("PATCH", `${life}/days/${j.day}/photos`, { [j.slot]: { id, w: w || 1, h: h || 1, at: Date.now(), ...(j.cap ? { cap: String(j.cap).slice(0, 200) } : {}) } });
      moved++;
    }
    console.log(`Moved ${moved} photos, ${had} were already there${odd.length ? `, ${odd.length} weren't JPEGs: ${odd.join(", ")}` : ""}.`);
  },
  async fresh() {
    await cmds.backup();
    const life = space("life"), when = new Date().toISOString().slice(0, 16).replace(":", ""), parts = ["days", "ratings", "grades", "exams", "notes", "todos", "visits"], have = {};
    for (const p of parts) { const v = await call("GET", `${life}/${p}`); if (v) have[p] = v; }
    if (!Object.keys(have).length) return console.log("Already fresh.");
    await call("PUT", `${life}/archive/${when}`, have);
    const back = await call("GET", `${life}/archive/${when}`), flat = (v) => (v && typeof v === "object" ? Object.keys(v).sort().map((k) => k + flat(v[k])).join() : String(v));
    if (flat(back) !== flat(have)) { console.error("The copy doesn't match, so nothing was taken away."); process.exit(1); }
    await call("PATCH", life, { ...Object.fromEntries(Object.keys(have).map((p) => [p, null])), "settings/morningSeen": null, "settings/lock": null });
    console.log(`Put away: ${Object.entries(have).map(([p, v]) => `${Object.keys(v).length} ${p}`).join(", ")}. Kept under archive/${when}.`);
  },
  async backup() {
    const dir = join(root, "backups"), to = join(dir, `life-right-${new Date().toISOString().slice(0, 16).replace(":", "")}.json`);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(to, JSON.stringify(await call("GET", space("life"))), { mode: 0o600 });
    console.log(`Saved to ${to}`);
  },
  async "not-now"() { const text = (arg ?? "").trim().slice(0, 300); if (!text) return console.error("What's the idea?"); await call("PUT", `${space("life")}/notnow/${randomBytes(8).toString("hex")}`, { text, at: Date.now(), by: "claude" }); console.log("On the Not now list."); },
};
if (!db || !env.CLAUDE_API_SECRET) { console.error("No settings in .env.local"); process.exit(1); }
await (cmds[cmd] ?? (() => console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 9).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"))))();
