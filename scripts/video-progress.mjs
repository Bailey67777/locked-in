#!/usr/bin/env node
// Moves the progress bar on a channel's page in Hugo OS. For any Claude chat that is making one of Hugo's videos.
//   node scripts/video-progress.mjs "Price Elasticity with Sausages" 60 "Making the voice"
//   node scripts/video-progress.mjs "Price Elasticity with Sausages" 100          ready for Hugo to review
//   node scripts/video-progress.mjs --list                                        what is being made, and what Hugo wants changed
//   --channel 2 puts a new video on the second channel. A title it doesn't know is added.
// Only touches spaces/<key>/os/videos. Never prints the address or the key.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const env = (() => { const o = {}; try { for (const l of readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../.env.local'), 'utf8').split('\n')) { const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m) o[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2') } } catch { /* said below */ } return { ...o, ...process.env } })()
const db = (env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || '').replace(/\/$/, ''), key = env.NEXT_PUBLIC_DATA_KEY
const stop = m => { console.error(m); process.exit(1) }
if (!db || !key) stop('No database settings in .env.local')
const base = `${db}/spaces/${key}/os/videos`, args = process.argv.slice(2)
let channel = 'c1'; const c = args.indexOf('--channel'); if (c >= 0) { channel = args[c + 1] === '2' ? 'c2' : 'c1'; args.splice(c, 2) }
const http = async (path, init) => { const r = await fetch(`${base}${path}.json`, init).catch(() => stop('No connection')); if (r.status !== 412 && !r.ok) stop(`The database said no (${r.status})`); return r }
const open = v => { try { return JSON.parse(v.v) } catch { return null } }, plain = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const all = Object.entries((await (await http('')).json()) || {}).map(([id, v]) => ({ id, ...open(v) })).filter(v => v.title)
const line = v => `${v.k >= 5 ? 'posted' : v.k === 4 || v.pct >= 100 ? 'ready to review' : `${v.pct ?? (v.k || 0) * 25}%${v.doing ? ', ' + v.doing : ''}`}: ${v.title}${(v.fix || []).map(f => `\n  Hugo wants changed: ${f.t}`).join('')}`

if (args[0] === '--list' || !args.length) { console.log(all.filter(v => v.k < 5).map(line).join('\n') || 'Nothing being made'); process.exit() }
const [title, p, doing] = args, pct = Number(p)
if (!title || !Number.isFinite(pct) || pct < 0 || pct > 100) stop('Use: video-progress.mjs "title" 0-100 "what is happening"')
const q = plain(title), hit = all.find(v => plain(v.title) === q) || all.filter(v => v.k < 5).find(v => plain(v.title).includes(q) || q.includes(plain(v.title)))
if (hit?.k >= 5) stop('Hugo has already finished that one')
const id = hit?.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
// Look, change, and write only if nobody else wrote in between, so a tap in the app is never lost
for (let n = 0; n < 5; n++) {
  const r = await http('/' + id, { headers: { 'X-Firebase-ETag': 'true' } }), tag = r.headers.get('etag'), was = open(await r.json()) || { ch: channel, title: title.slice(0, 90), k: 0, at: new Date().toISOString() }
  const v = { ...was, k: pct >= 100 ? 4 : Math.min(3, Math.floor(pct / 25)), pct: Math.round(pct), upd: new Date().toISOString() }
  if (doing) v.doing = doing.slice(0, 40); else delete v.doing
  if (pct >= 100) delete v.fix
  const w = await http('/' + id, { method: 'PUT', headers: { 'if-match': tag }, body: JSON.stringify({ v: JSON.stringify(v), at: { '.sv': 'timestamp' } }) })
  if (w.status !== 412) { console.log(line(v)); process.exit() }
}
stop('Someone else kept changing it, try again')
