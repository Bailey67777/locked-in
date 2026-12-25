/* The map: a real 3D cloud of dots, drawn by the graphics chip.
   Four big hubs (the tabs), little hubs round them (topics, channels, months...), and a ball of dots round every little hub.
   Everything he gets done adds one more bright dot next to what it belongs to. */
window.Cloud = (() => {
  const HUBS = [['learn', 'Academics', -112, -138, 46], ['youtube', 'YouTube', 122, -112, -62], ['health', 'Health', -108, 128, -58], ['stats', 'Stats', 112, 150, 62]]
  // colours of the dots in each mode; the last one is the hubs
  const PAL = {
    light: { n: [[34, 97, 255], [122, 163, 255], [14, 20, 38], [34, 97, 255], [150, 165, 196], [34, 97, 255]], ln: [60, 92, 170], lab: [7, 11, 22], halo: [255, 255, 255], glow: 0, sh: [8, 14, 60] },
    dark: { n: [[70, 128, 255], [165, 200, 255], [255, 255, 255], [70, 128, 255], [58, 78, 130], [255, 255, 255]], ln: [110, 150, 255], lab: [255, 255, 255], halo: [5, 7, 14], glow: 1, sh: [10, 6, 50] },
    rise: { n: [[47, 98, 255], [255, 112, 104], [52, 34, 96], [126, 120, 255], [255, 255, 255], [255, 96, 92]], ln: [90, 60, 140], lab: [26, 20, 51], halo: [240, 224, 244], glow: 0, sh: [40, 14, 80] },
    set: { n: [[255, 150, 96], [255, 104, 120], [255, 255, 255], [255, 214, 190], [170, 120, 230], [255, 176, 110]], ln: [255, 190, 180], lab: [255, 255, 255], halo: [64, 26, 92], glow: 1, sh: [60, 8, 70] } }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const lerp = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v))

  /* ---- what is in the cloud */
  // subs: [{ key, hub: 'learn', name, size, show }]   earned: [{ key, id, fresh }]
  const graph = (subs, earned) => {
    let sd = 77; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647, dir = () => { const z = rn() * 2 - 1, a = rn() * 6.283, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z] }
    const S = [], byKey = new Map(), hi = Object.fromEntries(HUBS.map((h, i) => [h[0], i]))
    const sub = (h, m, o = {}) => { const d = dir(), l = 62 + rn() * 56, H = HUBS[h]; S.push({ h, x: H[2] + d[0] * l, y: H[3] + d[1] * l, z: H[4] + d[2] * l, m, ...o }) }
    HUBS.forEach((H, h) => { const mine = subs.filter(s => s.hub === H[0]); mine.forEach(s => sub(h, clamp(Math.round(12 + (s.size || 0) * 1.1), 14, 58), { name: s.name, key: s.key, show: s.show })); for (let k = mine.length; k < 15; k++) sub(h, Math.round(12 + rn() * rn() * 60)) })
    for (let k = 0; k < 14; k++) { const d = dir(); S.push({ h: k % 4, x: d[0] * 110, y: d[1] * 190, z: d[2] * 110, m: 16 }) }
    S.forEach(s => { s.r = 10 + Math.cbrt(s.m) * 6.6 })
    for (let k = 0; k < 220; k++) for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const a = S[i], b = S[j], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1, o = (a.r + b.r) * .95 - d; if (o > 0) { const q = o * .22 / d; a.x -= dx * q; a.y -= dy * q; a.z -= dz * q; b.x += dx * q; b.y += dy * q; b.z += dz * q } }
    const P = [], L = []; const pt = (x, y, z, r, c, fresh = 0) => { P.push({ x, y, z, r, c, fresh, q: [(rn() - .5) * 620, (rn() - .5) * 900, (rn() - .5) * 420], dl: rn() }); return P.length - 1 }
    const ho = HUBS.map(h => pt(h[2], h[3], h[4], 11.5, 5)), so = S.map((s, i) => { s.key && byKey.set(s.key, i); return pt(s.x, s.y, s.z, 5 + Math.cbrt(s.m) * .55, i % 4 === 3 ? 2 : i % 3) })
    const link = (a, b, w, al) => L.push([a, b, w, al])
    S.forEach((s, i) => { link(so[i], ho[s.h], 1.05, .62); for (let k = 0; k < s.m; k++) { const d = dir(), l = s.r * (.55 + .45 * rn()); link(pt(s.x + d[0] * l, s.y + d[1] * l, s.z + d[2] * l, 1.5 + rn() * rn() * 3, Math.floor(rn() * 5)), so[i], .55, .42) } })
    for (let i = 0; i < 190; i++) { const d = dir(), l = 260 + rn() * 170; pt(d[0] * l, d[1] * l * 1.25, d[2] * l, 1 + rn() * 1.6, 4) }
    for (let i = 0; i < 44; i++) link(so[Math.floor(rn() * S.length)], so[Math.floor(rn() * S.length)], .7, .34)
    ;[[0, 1], [0, 2], [2, 3], [1, 3], [0, 3]].forEach(([a, b]) => link(ho[a], ho[b], 1.3, .6))
    for (const e of earned.slice(-3000)) { const i = byKey.get(e.key); if (i == null) continue; const s = S[i], d = dir(), l = s.r * (.7 + .55 * rn()); link(pt(s.x + d[0] * l, s.y + d[1] * l, s.z + d[2] * l, 3 + rn() * 1.1, 3, e.fresh ? 1 : 0), so[i], .7, .55) }
    return { P, L, names: [...HUBS.map((h, i) => ({ t: h[1], p: ho[i], hub: 1 })), ...S.map((s, i) => s.name && { t: s.name, p: so[i], show: s.show, h: s.h }).filter(Boolean)], byKey, so }
  }

  /* ---- the graphics chip */
  const MOVE = `precision highp float;uniform vec3 uAt;uniform vec2 uC,uV;uniform float uYaw,uPit,uD,uF,uFree,uNew,uDpr,uS;uniform vec3 uPal[6];
vec4 place(vec3 p,vec3 q,float dl,float nw){float e=clamp(uFree*1.4-dl*.4,0.,1.);e=e*e*(3.-2.*e);vec3 r=mix(p+normalize(p)*nw*uNew*420.*(.6+dl)-uAt,q,e);
float c=cos(uYaw),s=sin(uYaw),a=cos(uPit),b=sin(uPit);float x=(r.x*c+r.z*s)*mix(1.,uS,e),z=-r.x*s+r.z*c,y=r.y*a-z*b;z=r.y*b+z*a;float w=uD-z,f=uF/max(30.,w);return vec4(uC+vec2(x,y)*f,z,w);}
float fog(float z){return clamp((z+250.)/370.,.10,1.);}vec4 clip(vec2 p){return vec4(p/uV*2.-1.,0.,1.)*vec4(1.,-1.,1.,1.);}`
  const PV = MOVE + `attribute vec3 aP,aQ;attribute vec4 aI;uniform float uGlow,uMax;varying vec3 vC;varying float vK,vN,vPad,vR;
void main(){vec4 p=place(aP,aQ,aI.z,aI.w);float f=uF/max(30.,p.w),n=aI.y>4.5?0.:max(0.,(p.z-150.)/170.);n=n>.25?n:0.;float r=aI.x*f*(1.+n*.9);vPad=(uGlow>.02&&n==0.&&r>2.4)?3.4:1.15;
vR=r*uDpr;vK=fog(p.z)*step(40.,p.w);vN=n;int c=int(aI.y+.5);vC=c==0?uPal[0]:c==1?uPal[1]:c==2?uPal[2]:c==3?uPal[3]:c==4?uPal[4]:uPal[5];gl_Position=clip(p.xy);gl_PointSize=min(uMax,2.*vR*vPad+1.);if(p.w<40.)gl_Position=vec4(9.);}`
  const PF = `precision highp float;uniform float uGlow,uAl;uniform vec3 uSh;varying vec3 vC;varying float vK,vN,vPad,vR;
void main(){vec2 p=(gl_PointCoord*2.-1.)*vPad;float d=length(p);vec3 col=vC;float a;
if(vN>0.){a=.75*(1.-smoothstep(.2,1.,d));}else{a=1.-smoothstep(1.-1.2/max(vR,1.2),1.,d);
if(vR>2.){float h=length(p-vec2(-.36,-.42));float lum=vC.r+vC.g+vC.b;vec3 hi=mix(vC,vec3(1.),lum<.5?.55:.78),lo=mix(vC,uSh,.46);col=h<.42?mix(hi,vC,h/.42):mix(vC,lo,clamp((h-.42)/.95,0.,1.));}
if(vPad>2.){float g=.30*uGlow*max(0.,1.-d/3.4);g*=g*3.4;col=mix(vC,col,a);a=max(a,g);}}
a*=vK*uAl;gl_FragColor=vec4(col*a,a);}`
  const LV = MOVE + `attribute vec3 aA,aB,aQa,aQb;attribute vec4 aI;attribute vec4 aW;varying float vA;
void main(){vec4 a=place(aA,aQa,aI.x,aI.y),b=place(aB,aQb,aI.z,aI.w),p=mix(a,b,aW.y);float f=uF/max(30.,p.w),w=aW.z*f*uDpr;vec2 d=b.xy-a.xy,n=vec2(-d.y,d.x)/max(.001,length(d));float px=max(w,1.1);
vA=aW.w*fog(p.z)*min(1.,w/1.1)*(1.-uFree)*(1.-uFree)*step(40.,min(a.w,b.w));gl_Position=clip(p.xy+n*aW.x*px*.5/uDpr);}`
  const LF = `precision highp float;uniform vec3 uLn;uniform float uAl;varying float vA;void main(){float a=vA*uAl;gl_FragColor=vec4(uLn*a,a);}`

  return class Cloud {
    constructor(canvas, names) {
      this.c = canvas; this.names = names; this.nx = names?.getContext('2d'); this.mode = 'light'; this.look = Cloud.look('light'); this.cam = { yaw: .42, pit: -.16, d: 640, f: 1, cx: .5, cy: .5, at: [0, 0, 0], free: 0, fresh: 0, al: 1, lab: 1 }; this.moves = {}; this.spin = 0; this.auto = still ? 0 : .07
      const g = this.g = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false }); if (!g) return
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.start(); this.fill() }); this.start()
    }
    static look(m) { const p = PAL[m]; return JSON.parse(JSON.stringify({ n: p.n, ln: p.ln, lab: p.lab, halo: p.halo, sh: p.sh, glow: p.glow })) }
    static at(id) { const h = HUBS.find(x => x[0] === id); return [h[2], h[3], h[4]] }
    start() { const g = this.g, make = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS) && !g.isContextLost()) console.error(g.getShaderInfoLog(o)); g.attachShader(p, o) } g.linkProgram(p); const u = {}, a = {}; for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) || 0; i < n; i++) { const k = g.getActiveUniform(p, i).name.replace('[0]', ''); u[k] = g.getUniformLocation(p, k) } for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_ATTRIBUTES) || 0; i < n; i++) { const k = g.getActiveAttrib(p, i).name; a[k] = g.getAttribLocation(p, k) } return { p, u, a } }
      this.pp = make(PV, PF); this.lp = make(LV, LF); this.pb = g.createBuffer(); this.ib = g.createBuffer(); this.lb = g.createBuffer(); this.li = g.createBuffer(); this.max = g.getParameter(g.ALIASED_POINT_SIZE_RANGE)?.[1] || 64; g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA) }
    set(G) { this.G = G; this.order = new Uint16Array(G.P.length).map((_, i) => i); this.zs = new Float32Array(G.P.length); this.fill(); this.dirty = true }
    fill() { const { P, L } = this.G || {}, g = this.g; if (!P || !g || this.lost) return
      const a = new Float32Array(P.length * 10); P.forEach((p, i) => a.set([p.x, p.y, p.z, ...p.q, p.r, p.c, p.dl, p.fresh], i * 10)); g.bindBuffer(g.ARRAY_BUFFER, this.pb); g.bufferData(g.ARRAY_BUFFER, a, g.STATIC_DRAW)
      const b = new Float32Array(L.length * 4 * 20), ix = new Uint16Array(L.length * 6); L.forEach(([i, j, w, al], k) => { const A = P[i], B = P[j]; [[-1, 0], [1, 0], [-1, 1], [1, 1]].forEach(([s, e], n) => b.set([A.x, A.y, A.z, B.x, B.y, B.z, ...A.q, ...B.q, A.dl, A.fresh, B.dl, B.fresh, s, e, w, al], (k * 4 + n) * 20)); const o = k * 4; ix.set([o, o + 1, o + 2, o + 2, o + 1, o + 3], k * 6) }); this.nl = ix.length
      g.bindBuffer(g.ARRAY_BUFFER, this.lb); g.bufferData(g.ARRAY_BUFFER, b, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.li); g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW) }
    size(w, h, dpr) { if (this.w === w && this.h === h && this.dpr === dpr) return; this.w = w; this.h = h; this.dpr = dpr; for (const c of [this.c, this.names]) if (c) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr) } this.dirty = true }
    // glide to a new view; a second call picks up from wherever the first had got to
    to(o, ms = 1100, done) { if (still) ms = Math.min(ms, 1); for (const k in o) { if (k === 'yaw' || k === 'pit') this.spin = 0; this.moves[k] = { a: Array.isArray(o[k]) ? [...this.cam[k]] : this.cam[k], b: o[k], t: 0, ms } } if (done) this.done = { t: 0, ms, f: done } }
    colour(m, ms = 900) { if (m === this.mode && !this.cl) return; this.mode = m; this.cl = { a: JSON.parse(JSON.stringify(this.look)), b: Cloud.look(m), t: 0, ms } }
    step(dt) { const c = this.cam; for (const k in this.moves) { const m = this.moves[k]; m.t += dt; const e = ease(Math.min(1, m.t / m.ms)); c[k] = Array.isArray(m.b) ? m.b.map((v, i) => lerp(m.a[i], v, e)) : lerp(m.a, m.b, e); if (m.t >= m.ms) delete this.moves[k] }
      if (this.cl) { const q = this.cl; q.t += dt; const e = Math.min(1, q.t / q.ms), mx = (a, b) => Array.isArray(a) ? a.map((v, i) => mx(v, b[i])) : lerp(a, b, e); for (const k in q.b) this.look[k] = mx(q.a[k], q.b[k]); if (e >= 1) this.cl = null }
      if (!this.held) { if (!this.moves.yaw) c.yaw += (this.auto + this.spin) * dt / 1000; this.spin *= .955 ** (dt / 16.7) }
      if (this.done) { this.done.t += dt; if (this.done.t >= this.done.ms) { const f = this.done.f; this.done = null; f() } } }
    scale() { return Math.min(this.w / 390 * 640, this.h / 900 * 740) * this.cam.f }
    project(p, W = this.w, H = this.h) { const c = this.cam, X = p.x - c.at[0], Y = p.y - c.at[1], Z = p.z - c.at[2], a = Math.cos(c.yaw), s = Math.sin(c.yaw), cp = Math.cos(c.pit), sp = Math.sin(c.pit), x = X * a + Z * s, z = -X * s + Z * a, w = c.d - (Y * sp + z * cp), f = this.scale() / Math.max(30, w); return { x: c.cx * W + x * f, y: c.cy * H + (Y * cp - z * sp) * f, z: Y * sp + z * cp, w, f } }
    draw() { const g = this.g, G = this.G, c = this.cam; if (!g || !G || this.lost) return; const { P } = G, a = Math.cos(c.yaw), s = Math.sin(c.yaw), cp = Math.cos(c.pit), sp = Math.sin(c.pit), z = this.zs, N = P.length
      for (let i = 0; i < N; i++) { const p = P[i], e = c.free, X = lerp(p.x - c.at[0], p.q[0], e), Y = lerp(p.y - c.at[1], p.q[1], e), Z = lerp(p.z - c.at[2], p.q[2], e); z[i] = Y * sp + (-X * s + Z * a) * cp } this.order.sort((i, j) => z[i] - z[j])
      g.viewport(0, 0, this.c.width, this.c.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); const L = this.look, F = this.scale(), one = v => v.map(q => q / 255)
      const use = ({ p, u }) => { g.useProgram(p); g.uniform3fv(u.uAt, c.at); g.uniform2f(u.uC, c.cx * this.w, c.cy * this.h); g.uniform2f(u.uV, this.w, this.h); for (const [k, v] of [['uYaw', c.yaw], ['uPit', c.pit], ['uD', c.d], ['uF', F], ['uFree', c.free], ['uNew', c.fresh], ['uDpr', this.dpr], ['uAl', c.al], ['uGlow', L.glow], ['uMax', this.max], ['uS', Math.max(1, this.w / this.h * 1.9)]]) if (u[k]) g.uniform1f(u[k], v); if (u.uPal) g.uniform3fv(u.uPal, L.n.flat().map(v => v / 255)); if (u.uLn) g.uniform3fv(u.uLn, one(L.ln)); if (u.uSh) g.uniform3fv(u.uSh, one(L.sh)) }
      const feed = (at, st, list) => { let o = 0; for (const [k, n] of list) { const l = at[k]; if (l >= 0) { g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, st * 4, o * 4) } o += n } }, off = at => Object.values(at).forEach(l => g.disableVertexAttribArray(l))
      if (c.free < .98) { use(this.lp); g.bindBuffer(g.ARRAY_BUFFER, this.lb); feed(this.lp.a, 20, [['aA', 3], ['aB', 3], ['aQa', 3], ['aQb', 3], ['aI', 4], ['aW', 4]]); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.li); g.drawElements(g.TRIANGLES, this.nl, g.UNSIGNED_SHORT, 0); off(this.lp.a) }
      use(this.pp); g.bindBuffer(g.ARRAY_BUFFER, this.pb); feed(this.pp.a, 10, [['aP', 3], ['aQ', 3], ['aI', 4]]); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, this.order, g.DYNAMIC_DRAW); g.drawElements(g.POINTS, N, g.UNSIGNED_SHORT, 0); off(this.pp.a); if (this.nx) this.label() }
    label() { const x = this.nx, c = this.cam, L = this.look, al = c.lab * (1 - c.free) ** 3 * c.al; x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.clearRect(0, 0, this.w, this.h); if (al < .02 || !this.G) return
      const near = clamp((560 - c.d) / 130, 0, 1), W = this.w, big = this.w > 899 ? 1.15 : 1, rgb = (v, a) => `rgba(${v.map(Math.round)},${a})`, got = []; x.textAlign = 'center'; x.lineJoin = 'round'
      const put = (t, X, Y, px, wt, a, lw) => { x.font = `${wt} ${px}px "Instrument Sans",system-ui,sans-serif`; const w = x.measureText(t).width / 2; if (got.some(g => Math.abs(g[1] - Y) < (g[3] + px) * .52 && Math.abs(g[0] - X) < g[2] + w + 6)) return; got.push([X, Y, w, px]); x.lineWidth = lw; x.strokeStyle = rgb(L.halo, .86 * a); x.fillStyle = rgb(L.lab, a); x.strokeText(t, X, Y); x.fillText(t, X, Y) }
      const all = this.G.names.map(n => ({ n, q: this.project(this.G.P[n.p]) })).filter(o => o.q.w > 90).sort((a, b) => (b.n.hub || 0) - (a.n.hub || 0) || b.q.z - a.q.z)
      for (const { n, q } of all) { const r = this.G.P[n.p].r * q.f; if (q.x < -30 || q.x > W + 30) continue
        if (n.hub) put(n.t, clamp(q.x, 44, W - 44), q.y + r + lerp(24, 31, near) * big, lerp(23, 29, near) * big, 700, al * (q.x < 0 || q.x > W ? 0 : 1), 7)
        else { const a = al * clamp((q.z - 0) / 50, 0, 1) * (n.show ? 1 : near); if (a > .03 && q.x > 46 && q.x < W - 46) put(n.t, q.x, q.y + r + lerp(13, 19, near) * big, lerp(12.5, 16, near) * big, 600, a, lerp(4, 6, near)) } } }
    // a small still or moving picture of one part of the cloud, drawn into another canvas
    picture(to, cam, w, h, dpr) { Object.assign(this.cam, cam); this.size(w, h, dpr); this.draw(); const W = Math.round(w * dpr), H = Math.round(h * dpr); if (to.width !== W || to.height !== H) { to.width = W; to.height = H } const x = to.getContext('2d'); x.clearRect(0, 0, W, H); x.drawImage(this.c, 0, 0) }
    // fingers and mouse: drag to spin, pinch or scroll to go closer, tap to leave
    hands(el, tap) { const pts = new Map(); let moved = 0, t0 = 0, gap = 0, lx = 0, ly = 0, lt = 0
      const zoom = k => { delete this.moves.d; this.cam.d = clamp(this.cam.d * k, 250, 1000) }
      el.addEventListener('pointerdown', e => { if (e.button) return; el.setPointerCapture?.(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) { moved = 0; t0 = performance.now(); this.held = true; this.spin = 0; lx = e.clientX; ly = e.clientY; lt = t0 } else moved = 99; gap = 0 })
      el.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; const was = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(gap / d); gap = d; return }
        const dx = e.clientX - was[0], dy = e.clientY - was[1], now = performance.now(); moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return; delete this.moves.yaw; delete this.moves.pit; this.cam.yaw += dx * .0072; this.cam.pit = clamp(this.cam.pit - dy * .005, -1.2, 1.2); const v = dx * .0072 / Math.max(8, now - lt) * 1000; this.spin = lerp(this.spin, clamp(v, -7, 7), .5); lt = now })
      const up = e => { if (!pts.delete(e.pointerId)) return; if (pts.size) return; this.held = false; if (performance.now() - lt > 90) this.spin = 0; if (moved < 8 && performance.now() - t0 < 500 && e.type === 'pointerup') { this.spin = 0; tap?.() } }
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -60, 60) * .003)) }, { passive: false }) }
    static graph = graph; static still = still
  }
})()
