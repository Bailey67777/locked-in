/* Where everything is kept. Inside Claude: a private store that follows him between phone and laptop. Opened from disk: this browser only.
   data/users/<id>/lists/days/<date>    { ticks: {habit: 1 done, -1 missed}, why: {habit: words}, todos: [{id,text,done}], health: {...}, learn: {n, right, by}, score, title, chat: [{id,r,t}] }
   data/users/<id>/lists/videos/<id>    { ch, title, k: steps done 0-5, pct + doing + upd: said by the chat making it, fix: [{id,t}] what he wants changed, script, out: date, at }
   data/users/<id>/lists/prog/<subject> { c: { card: {b,d,n,x,l} }, q: { topic: {n,r} } }
   data/users/<id>/lists/decks/<id>     { name, at, cards: { id: {s: subject, t: topic, f: front, b: back, w: weak spot} } }
   data/users/<id>/lists/about/<x>      me { mode, sun, code, talk }   channels { c1: {name, about, yt} ... }   views { c1: {v: {video: views}, d: {date: total}} }   lost { id: {s,w,m,t,from,d,done} }   grades { id: {...} } */
window.Store = (() => {
  const C = window.Core, KEY = 'hugoos4:', LISTS = ['days', 'videos', 'prog', 'decks', 'about'], copy = o => o == null ? null : JSON.parse(JSON.stringify(o))
  const read = k => { try { return JSON.parse(localStorage.getItem(KEY + k)) } catch { return null } }, keep = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)) } catch { /* private window or full: carry on without */ } }
  let all = Object.fromEntries(LISTS.map(l => [l, read(l) || {}])), db = null, root = '', state = 'here', told; const ears = new Set(), answered = new Promise(r => { told = r })
  // Everything changed here that the store has not confirmed yet, with what it looked like before. It outlives the page, so nothing is lost on a locked phone or no signal.
  const owed = read('owed') || {}, busy = new Set(), timers = {}
  const split = p => { const i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)] }, now = p => { const [l, id] = split(p); return all[l][id] ?? null }
  const put = (p, v) => { const [l, id] = split(p), o = { ...all[l] }; if (v == null) delete o[id]; else o[id] = v; all = { ...all, [l]: o }; keep(l, o) }
  const tell = ls => ears.forEach(f => f(ls)), soon = (p, ms) => { clearTimeout(timers[p]); timers[p] = setTimeout(() => send(p), ms) }
  // One write at a time for each document. Looks at what is there first, so a change from another device is added to, never written over.
  const send = async p => { if (!db || busy.has(p) || !owed[p]) return; busy.add(p); const [l] = split(p)
    try { while (owed[p]) { const ref = db.doc(`${root}/lists/${p}`), s = await ref.get(), there = s.exists ? copy(s.data()) : null, v = copy(C.blend(owed[p].was ?? null, now(p), there)); if (!C.same(v, now(p))) { put(p, v); tell([l]) }
        if (!C.same(v, there)) v == null ? await ref.delete() : await ref.set(copy(v)); if (C.same(now(p), v)) delete owed[p]; else owed[p].was = v; keep('owed', owed) }
      if (!Object.keys(owed).length) state = 'saved'
    } catch (e) { if (e?.code === 'invalid_argument') { delete owed[p]; keep('owed', owed); console.error('not saved', p, e.message) } else { state = 'offline'; soon(p, e?.code === 'resource_exhausted' || e?.code === 'rate_limited' ? 30000 : 12000) } } finally { busy.delete(p) } }
  addEventListener('online', () => Object.keys(owed).forEach(send)); document.addEventListener('visibilitychange', () => { if (document.hidden) Object.keys(owed).forEach(send) })
  return {
    get: (l, id) => all[l][id] ?? null, list: l => all[l], get state() { return state }, get remote() { return !!db }, get unsent() { return Object.keys(owed).length }, answered, on: f => ears.add(f), read, keep,
    set: (l, id, v, quiet) => { const p = l + '/' + id, was = now(p); if (C.same(was, v)) return; owed[p] ||= { was: copy(was) }; put(p, copy(v)); keep('owed', owed); if (!quiet) tell([l]); soon(p, 600) },
    // Joins the private store. What it holds wins, except where something was changed here since: then both are kept.
    connect: async use => { const no = () => { told(false); return false }, [d, u] = await Promise.all([use('db'), use('user')]); if (!d || !u) return no(); const id = await u.id().catch(() => null); if (!id) return no(); root = `data/users/${id}`; const got = {}, old = {}
      return new Promise(res => {
        const take = (l, there) => { const out = { ...there }; for (const p of Object.keys(owed)) { const [a, k] = split(p); if (a !== l) continue; const v = busy.has(p) ? now(p) : C.blend(owed[p].was ?? null, now(p), there[k] ?? null); if (!busy.has(p)) owed[p].was = there[k] ?? null; if (v) out[k] = copy(v); else delete out[k] } const diff = !C.same(all[l], out); all = { ...all, [l]: out }; keep(l, out); keep('owed', owed); return diff }
        const join = from => { clearTimeout(quit); db = d; state = 'saved'; const ch = LISTS.filter(l => take(l, from[l] || {})); told(true); res(true); tell(ch); Object.keys(owed).forEach(send) }
        // nothing certain after ten seconds: use the store's own older copy if it gave one; every write looks again before it writes
        const quit = setTimeout(() => { if (db) return; if (LISTS.every(l => got[l] || old[l])) join({ ...old, ...got }); else { state = 'offline'; no(); res(false) } }, 10000)
        for (const l of LISTS) d.collection(`${root}/lists/${l}`).onSnapshot(s => { const there = {}; s.docs.forEach(x => { there[x.id] = copy(x.data()) }); if (s.metadata?.fromCache) { old[l] = there; return } if (!db) { got[l] = there; if (LISTS.every(k => got[k])) join(got) } else if (take(l, there)) tell([l]) }, () => { state = 'offline'; no(); res(false) })
      }) } }
})()
