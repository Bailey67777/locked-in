/* The rules of the app: days, habits, marks, the sun, and which card comes next. No drawing and no saving in here. */
window.Core = (() => {
  const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const pad = n => String(n).padStart(2, '0'), utc = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) }
  const valid = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && !isNaN(utc(k)) && new Date(utc(k)).toISOString().slice(0, 10) === k
  const add = (k, n) => new Date(utc(k) + n * 864e5).toISOString().slice(0, 10), gap = (a, b) => Math.round((utc(b) - utc(a)) / 864e5), dow = k => new Date(utc(k)).getUTCDay()
  // his day turns at four in the morning, not midnight
  const today = (at = new Date()) => { const d = new Date(+at - 4 * 36e5); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
  const day = k => WEEK[dow(k)], date = k => { const [, m, d] = k.split('-').map(Number); return `${d} ${MONTH[m - 1]}` }, near = (k, now) => { const n = gap(now, k); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 && n < 7 ? day(k) : `${day(k)} ${date(k)}` }
  const DAY1 = '2027-01-01', start = now => now < DAY1 ? '2026-12-25' : DAY1          // days before day 1 are practice: they stop counting on 1 January

  const HABITS = [['nogoon', 'No gooning', '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>'], ['exercise', '30 min exercise', '<path d="M7 8v8M17 8v8M4 10v4M20 10v4M7 12h10"/>'], ['goy', '1 goy max', '<path d="M4 11a8 6 0 0 1 16 0zM4 14.5h16M5 18h14"/>'], ['sun', 'Morning sun', '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7"/>'], ['work', '2 hr work', '<path d="M4 20l1-4L16.5 4.5l3 3L8 19z"/><path d="M14 7l3 3"/>'], ['phone', 'No phone til 9', '<rect x="7.5" y="3" width="9" height="18" rx="2.2"/><path d="M4 20L20 4"/>'], ['water', '3.5 l water', '<path d="M12 3.5c4 5 6 7.7 6 10.5a6 6 0 0 1-12 0c0-2.800 2-5.500 6-10.500z"/>'], ['requests', 'No requests', '<path d="M4 6h16v10H11l-4 4v-4H4z"/><path d="M9 11h6"/>'], ['mobility', 'Mobility', '<circle cx="16" cy="5" r="2"/><path d="M4 19l6-2 3-6 4 3v6M13 11L8 8"/>'], ['posture', 'Posture', '<circle cx="12" cy="4.8" r="2"/><path d="M12 8.500v7M8.500 11h7M12 15.500l-2.500 5M12 15.500l2.500 5"/>'], ['structured', 'Structured', '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 9.500h16M8.500 3v3.500M15.500 3v3.500M8 14l2.500 2.500L16 12.500"/>'], ['redlight', 'Red light', '<path d="M9 17a6 6 0 1 1 6 0v1.500H9zM10 21h4"/>'], ['bed', 'No bed til sleep', '<path d="M3 18V7M3 14h18v4M21 14a4 4 0 0 0-4-4H9v4"/>'], ['techoff', 'Tech off 9:30', '<path d="M12 3.500V12M7 6.500a7.500 7.500 0 1 0 10 0"/>'], ['read', 'Read 30 min', '<path d="M3 5.500c3-1 6-1 9 1 3-2 6-2 9-1v13c-3-1-6-1-9 1-3-2-6-2-9-1zM12 6.500v13"/>']].map(([id, name, icon]) => ({ id, name, icon }))
  const STAGES = ['idea', 'script', 'voice', 'edit', 'out'], HEALTH = [['sleep', 'sleep'], ['exercise', 'exercise'], ['water', 'water'], ['goy', 'food'], ['sun', 'sun'], ['mobility', 'mobility']]

  /* ---- a day */
  const lived = d => !!d && (Object.keys(d.ticks || {}).length > 0 || (d.todos || []).some(t => t.done) || !!d.learn?.n || !!Object.keys(d.health || {}).length || d.score != null)
  // a blank goy on a day that is over means he had none, and that is a win
  const did = (d, id, over) => (d?.ticks || {})[id] === 1 || (id === 'goy' && over && lived(d) && (d.ticks || {})[id] !== -1), missed = (d, id) => (d?.ticks || {})[id] === -1
  const kept = (d, over) => HABITS.filter(h => did(d, h.id, over)).length
  // a rough mark out of 12 until Claude has looked at the day. Never uses study time or sleep.
  const guess = (d, over) => { if (!lived(d)) return null; const td = (d.todos || []).filter(t => t.done).length; let s = 2.6 + kept(d, over) * .42 + td * .6 + Math.min(1.2, (d.learn?.n || 0) * .04); if (missed(d, 'nogoon')) s -= 1.6; return Math.round(Math.max(1, Math.min(11.8, s)) * 100) / 100 }
  const mark = (d, over) => d?.score ?? guess(d, over)
  const mins = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m && m[1] < 24 && m[2] < 60 ? m[1] * 60 + +m[2] : null }
  const slept = d => { const a = mins(d?.health?.bed), b = mins(d?.health?.up); if (a == null || b == null) return null; const n = (b - a + 1440) % 1440; return n >= 60 && n <= 960 ? n : null }
  const long = m => `${Math.floor(m / 60)}h ${pad(Math.round(m % 60))}`, clock = t => { const m = mins(t); return m == null ? '' : `${Math.floor(m / 60) % 12 || 12}:${pad(m % 60)}${m < 720 ? 'am' : 'pm'}` }

  /* ---- the sun over England, near enough to the minute */
  const sun = (now = new Date()) => { const r = Math.PI / 180, n = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 864e5), g = 2 * Math.PI / 365 * (n - 1), eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g)), dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g), lat = 51.6 * r, ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(lat) * Math.cos(dec)) - Math.tan(lat) * Math.tan(dec)) / r, at = m => { const d = new Date(now); d.setUTCHours(0, 0, 0, 0); return +d + m * 6e4 }; return { up: at(720 - 4 * (-.6 + ha) - eq), down: at(720 - 4 * (-.6 - ha) - eq) } }
  const sky = (now = new Date()) => { const s = sun(now), t = +now, m = 6e4; return t > s.up - 50 * m && t < s.up + 70 * m ? 'rise' : t > s.down - 60 * m && t < s.down + 55 * m ? 'set' : t >= s.up && t <= s.down ? 'light' : 'dark' }

  /* ---- cards. p = { b: how solid 0-6, d: next day it is due, n: times seen, x: times missed, l: last answer 0-2 } */
  const WAIT = [0, 1, 3, 7, 16, 35, 70], slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x'
  const answer = (p, r, now) => { const o = { b: 0, n: 0, x: 0, ...(p || {}) }; o.n++; o.l = r; if (r === 0) { o.x++; o.b = Math.max(0, Math.min(o.b - 2, 1)); o.d = add(now, 1) } else if (r === 1) { o.b = Math.max(1, o.b); o.d = add(now, 1 + (o.b > 2 ? 2 : 0)) } else { o.b = Math.min(6, o.b + 1); o.d = add(now, WAIT[o.b]) } return o }
  const rnd = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]] } return a }
  const due = (cards, prog, now) => cards.filter(c => { const p = prog(c); return !p || !p.d || p.d <= now })
  // the ones that are due come first, worst first; then new ones, weak spots first
  const pick = (cards, prog, now, n = 20) => { const seen = [], fresh = []; for (const c of rnd([...cards])) { const p = prog(c); if (!p?.n) fresh.push(c); else if (p.d <= now) seen.push(c) } seen.sort((a, b) => (prog(a).b - prog(a).x) - (prog(b).b - prog(b).x)); fresh.sort((a, b) => (b.w || 0) - (a.w || 0)); return rnd([...seen, ...fresh].slice(0, n)) }
  // how shaky each topic is, 0 solid to 1 lost: his answers count, and before there are any, the weak spots he tagged in Anki
  const topics = (cards, prog, qs = {}) => { const T = {}; for (const c of cards) { const t = T[c.t] ||= { name: c.t, n: 0, seen: 0, bad: 0, weak: 0 }; t.n++; t.weak += c.w || 0; const p = prog(c); if (p?.n) { t.seen++; t.bad += p.l === 0 ? 1 : p.l === 1 ? .5 : p.b < 2 ? .15 : 0 } } for (const k in qs) { const t = T[k] ||= { name: k, n: 0, seen: 0, bad: 0, weak: 0 }; t.seen += qs[k].n; t.bad += qs[k].n - qs[k].r } return Object.values(T).map(t => ({ ...t, shaky: t.seen >= 3 ? t.bad / t.seen : t.n ? .5 * t.weak / t.n : 0 })).sort((a, b) => b.shaky - a.shaky) }

  /* ---- a video: how far it is, and what is happening to it. A chat that is making one can say so itself (pct, doing); otherwise it goes by the steps ticked off */
  const vid = v => { const k = v.k || 0, ready = k === 4 || (k < 5 && v.pct >= 100), pct = k >= 5 || ready ? 100 : Math.max(0, Math.min(99, Math.round(v.pct ?? k * 25))); return { pct, ready, say: k >= 5 ? 'Posted' : ready ? 'Ready to review' : v.doing || ['Just an idea', 'Script next', 'Voice next', 'Edit next'][k] } }
  // a mark as a percentage. A letter on its own sits in the middle of its band
  const pct = g => g.o ? Math.round(Math.max(0, Math.min(1, g.m / g.o)) * 100) : { 'A*': 95, A: 85, B: 75, C: 65, D: 55, E: 45, U: 25 }[g.g] ?? 50

  /* ---- the same thing changed on two devices: what each did to it is kept. `was` is what they both started from */
  const same = (a, b) => a === b || (a == null && b == null) || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b) && [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => same(a[k], b[k])))
  const tag = x => x && typeof x === 'object' ? x.id ?? x.at : x
  const blend = (was, mine, there) => { if (same(was, mine)) return there; if (same(was, there)) return mine
    if (Array.isArray(mine) && Array.isArray(there)) { const W = new Map((was || []).map(x => [tag(x), x])), A = new Map(mine.map(x => [tag(x), x])), T = new Set(there.map(tag)), out = []
      for (const t of there) { const n = tag(t); if (A.has(n)) out.push(blend(W.get(n), A.get(n), t)); else if (!W.has(n) || !same(W.get(n), t)) out.push(t) } for (const a of mine) { const n = tag(a); if (!T.has(n) && (!W.has(n) || !same(W.get(n), a))) out.push(a) } return out }
    if (mine && there && typeof mine === 'object' && typeof there === 'object') { const out = {}; for (const k of new Set([...Object.keys(there), ...Object.keys(mine)])) { const v = blend(was?.[k], mine[k], there[k]); if (v !== undefined) out[k] = v } return out }
    return mine ?? there }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  return { WEEK, MONTH, pad, valid, add, gap, dow, today, day, date, near, DAY1, start, HABITS, STAGES, HEALTH, lived, did, missed, kept, guess, mark, slept, long, clock, mins, sun, sky, slug, answer, due, pick, topics, rnd, same, blend, uid, vid, pct }
})()
