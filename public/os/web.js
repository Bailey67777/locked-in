/* Stands in for claude.ai when the app runs on its own link: the same four things the app asks for, done another way.
   Saving: the Firebase database the old app uses, in a corner of its own (spaces/<key>/os). Nothing else in there is read or changed.
   Claude: called straight from this device with a key he pastes into Settings. The key stays in this browser and goes only to Anthropic. */
(() => {
  const cfg = window.OSWEB || {}, base = cfg.db && cfg.key ? `${cfg.db}/spaces/${cfg.key}/os` : '', KEY = 'hugoos4:claude'
  const getKey = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }

  /* ---- saving. Each document is kept as one piece of text, so nothing in it can break the database's rules on names */
  const tail = p => p.split('/lists/')[1], open = v => { try { return JSON.parse(v.v) } catch { return null } }
  const http = async (path, init) => { const r = await fetch(`${base}/${path}.json`, { cache: 'no-store', ...init }); if (!r.ok) throw Object.assign(new Error('save ' + r.status), { code: r.status === 429 ? 'rate_limited' : 'unavailable' }); return r.json() }
  const doc = path => { const p = tail(path); return { get: async () => { const v = await http(p), d = v && open(v); return { exists: !!d, data: () => d } }, set: v => http(p, { method: 'PUT', body: JSON.stringify({ v: JSON.stringify(v), at: { '.sv': 'timestamp' } }) }), delete: () => http(p, { method: 'DELETE' }) } }
  // one line to the database for everything: browsers only allow a handful to the same place, and saving needs one too
  const lists = {}, ears = {}; let es = null, got = false
  const tell = l => ears[l]?.({ metadata: { fromCache: false }, docs: Object.entries(lists[l] || {}).map(([id, v]) => [id, v && open(v)]).filter(x => x[1]).map(([id, d]) => ({ id, data: () => d })) })
  const apply = (at, data, patch) => { const [l, id, field] = at.split('/').filter(Boolean)
    if (!l) { if (!patch) Object.keys(ears).forEach(k => { lists[k] = {} }); for (const k in data || {}) lists[k] = data[k] || {}; got = true; return patch ? Object.keys(data || {}) : Object.keys(ears) }
    const all = lists[l] = { ...lists[l] }
    if (!id) { if (!patch) lists[l] = data || {}; else for (const k in data) data[k] == null ? delete all[k] : all[k] = data[k] } else if (!field) { if (data == null) delete all[id]; else all[id] = patch ? { ...all[id], ...data } : data } else if (all[id]) all[id] = { ...all[id], [field]: data }
    return [l] }
  const start = () => { es?.close(); es = new EventSource(`${base}.json`); for (const [name, patch] of [['put', false], ['patch', true]]) es.addEventListener(name, e => { const m = JSON.parse(e.data); if (m) apply(m.path, m.data, patch).forEach(tell) }) }
  const collection = path => ({ onSnapshot: f => { const l = tail(path); ears[l] = f; if (!es) start(); else if (got) { lists[l] ||= {}; tell(l) } } })
  // a phone cuts the line when the app is put away: pick it up again, which also brings in anything changed meanwhile
  let hid = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { hid = Date.now(); return } const long = hid && Date.now() - hid > 20000; if (es && (long || es.readyState === 2)) start() }); addEventListener('online', () => es && start())

  /* ---- Claude */
  const API = 'https://api.anthropic.com/v1/', fail = (code, m) => Object.assign(new Error(m || code), { code }), heads = k => ({ 'content-type': 'application/json', 'x-api-key': k, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' })
  const wrong = async r => { const e = (await r.json().catch(() => null))?.error, m = e?.message || ''; return fail(r.status === 401 || r.status === 403 ? 'bad_key' : /credit|billing/i.test(m) ? 'no_credit' : r.status === 429 || r.status === 529 ? 'rate_limited' : 'failed', m) }
  // reads one streamed answer and puts its pieces back together exactly as they came
  const turn = async (body, signal, onText) => { let r; try { r = await fetch(API + 'messages', { method: 'POST', headers: heads(getKey()), body: JSON.stringify(body), signal }) } catch (e) { throw signal?.aborted ? fail('aborted') : fail('offline', e.message) } if (!r.ok) throw await wrong(r)
    const rd = r.body.pipeThrough(new TextDecoderStream()).getReader(), blocks = [], raw = []; let buf = '', stop = null, text = ''
    for (;;) { const { done, value } = await rd.read(); if (done) break; buf += value; let i; while ((i = buf.search(/\r?\n\r?\n/)) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i).replace(/^\r?\n\r?\n/, ''); const d = ev.split(/\r?\n/).filter(x => x.startsWith('data:')).map(x => x.slice(5)).join(''); if (!d) continue; const m = JSON.parse(d)
        if (m.type === 'content_block_start') { blocks[m.index] = { ...m.content_block }; raw[m.index] = '' } else if (m.type === 'content_block_delta') { const b = blocks[m.index], q = m.delta; if (q.type === 'text_delta') { b.text += q.text; text += q.text; onText?.({ text, delta: q.text }) } else if (q.type === 'input_json_delta') raw[m.index] += q.partial_json; else if (q.type === 'thinking_delta') b.thinking += q.thinking; else if (q.type === 'signature_delta') b.signature = (b.signature || '') + q.signature }
        else if (m.type === 'message_delta') stop = m.delta?.stop_reason || stop; else if (m.type === 'error') throw fail(m.error?.type === 'overloaded_error' ? 'rate_limited' : 'failed', m.error?.message) } }
    blocks.forEach((b, i) => { if (b?.type === 'tool_use') try { b.input = raw[i] ? JSON.parse(raw[i]) : {} } catch { b.bad = raw[i] } }); if (!stop) throw fail('offline', 'cut off'); return { blocks: blocks.filter(b => b && !(b.type === 'text' && !b.text)), stop, text } }
  const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok({ type: 'image', source: { type: 'base64', media_type: f.type || 'image/jpeg', data: r.result.split(',')[1] } }); r.onerror = no; r.readAsDataURL(f) })
  const sample = async (input, o = {}) => { if (!getKey()) throw fail('not_granted'); const msgs = typeof input === 'string' ? [{ role: 'user', content: input }] : input.map(m => ({ ...m })), tools = o.tools || []
    if (o.images?.length) { const m = msgs[msgs.length - 1]; m.content = [...await Promise.all(o.images.map(b64)), { type: 'text', text: m.content }] }
    const body = { model: 'claude-opus-5-6', max_tokens: 16000, stream: true, output_config: { effort: o.modelTier === 'complex' ? 'medium' : 'low' }, messages: msgs, ...(tools.length ? { tools: tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) } : {}) }; let best = ''
    for (let n = 0; n < 8; n++) { const a = await turn(body, o.signal, o.onText); if (a.text) best = a.text; if (a.stop === 'refusal') throw fail('failed', 'refused'); if (a.stop !== 'tool_use') return { text: best, truncated: a.stop === 'max_tokens' }
      const results = []; for (const b of a.blocks.filter(b => b.type === 'tool_use')) { const t = tools.find(t => t.name === b.name), miss = b.bad != null || (t?.inputSchema.required || []).some(k => b.input[k] == null); let out, bad = false; try { if (!t || miss) throw new Error(b.bad != null ? JSON.stringify({ INVALID_JSON: b.bad }) : 'something it needs was left out'); out = await t.execute(b.input) } catch (e) { out = e.message; bad = true } if (b.bad != null) { b.input = {}; delete b.bad } results.push({ type: 'tool_result', tool_use_id: b.id, content: String(out ?? 'done'), ...(bad ? { is_error: true } : {}) }) }
      msgs.push({ role: 'assistant', content: a.blocks }, { role: 'user', content: results }) } return { text: best || 'Done.', truncated: true } }
  sample.json = async (p, o) => { const { text } = await sample(p, o), s = text.replace(/```(json)?/g, ''), i = s.search(/[[{]/), j = Math.max(s.lastIndexOf(']'), s.lastIndexOf('}')); if (i < 0) throw fail('failed', 'no answer'); return JSON.parse(s.slice(i, j + 1)) }
  sample.limits = async () => ({ images: true })

  /* ---- talking and speaking, where the browser has them */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = () => { if (!SR) return null; const ears = { p: new Set(), f: new Set(), s: new Set() }, on = k => f => { ears[k].add(f); return () => ears[k].delete(f) }, say = (k, v) => ears[k].forEach(f => f(v)); let r = null; return { onPartial: on('p'), onFinal: on('f'), onState: on('s'), stop: () => new Promise(ok => { if (!r) return ok(); r.addEventListener('end', () => ok()); r.stop(); setTimeout(ok, 1500) }),
    start: () => new Promise((ok, no) => { r = new SR(); r.lang = 'en-GB'; r.continuous = true; r.interimResults = true; r.onstart = () => { say('s', { state: 'listening' }); ok() }; r.onresult = e => { let live = ''; for (let i = e.resultIndex; i < e.results.length; i++) e.results[i].isFinal ? say('f', { text: e.results[i][0].transcript }) : live += e.results[i][0].transcript; if (live) say('p', { text: live }) }; r.onerror = e => no({ code: /not-allowed|service/.test(e.error) ? 'not_granted' : e.error }); r.onend = () => { r = null; say('s', { state: 'idle', reason: 'stopped' }) }; r.start() }) } }
  const voice = () => window.speechSynthesis ? { speak: t => new Promise((ok, no) => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; u.onend = ok; u.onerror = no; speechSynthesis.speak(u) }), stop: () => speechSynthesis.cancel() } : null

  window.claude = { use: async n => ({ db: base ? { doc, collection } : null, user: base ? { id: async () => 'me' } : null, sample: getKey() ? sample : null, dictation: n === 'dictation' ? mic() : null, tts: n === 'tts' ? voice() : null })[n] ?? null }
  window.WEB = { get key() { return getKey() },
    // the marks he put in the old app. Read once and copied; the old app's own data is never changed
    marks: async () => { if (!base) return null; const r = await fetch(`${cfg.db}/spaces/${cfg.key}/hub/grades.json`, { cache: 'no-store' }); if (!r.ok) throw fail('offline'); return r.json() },
    views: async c => { const r = await fetch('/api/os-views?c=' + encodeURIComponent(c)); if (!r.ok) throw fail(r.status === 404 ? 'none' : 'offline'); return r.json() },
    set: async k => { if (!k) { localStorage.removeItem(KEY); return } let r; try { r = await fetch(API + 'models?limit=1', { headers: heads(k) }) } catch { throw fail('offline') } if (!r.ok) throw await wrong(r); localStorage.setItem(KEY, k) } }
  navigator.serviceWorker?.register('/sw.js').catch(() => {})
})()
