// The rules of the game. Deterministic: same seed + same commands = same match on every computer.
// That is what makes online play work: only commands travel over the network ("lockstep").
// Never use Math.random, Math.sin/cos/hypot/pow, Date or anything from the screen in this file.
import { CIVS, UNITS, BLDS, TECHS, RATE, CAP, AGEREQ, WONDER_T } from './data.js';
import { makeMap, rng } from './map.js';
import { setupMission, runMission } from './campaign.js';
import { aiThink, aiInit } from './ai.js';

for (const k in UNITS) { const u = UNITS[k]; u.id = k; u.cost ||= {}; if (u.cls.includes('cav') && !u.rng) u.cls.push('cavm'); }
for (const k in BLDS) BLDS[k].id = k;
for (const k in TECHS) TECHS[k].id = k;
const sqrt = Math.sqrt, floor = Math.floor, abs = Math.abs, max = Math.max, min = Math.min;
export const TPS = 10;                 // ticks per real second
const D8 = [1, 0, 0, 1, -1, 0, 0, -1, 1, 1, -1, 1, -1, -1, 1, -1];
const GATHERABLE = { tree: 'w', gold: 'g', stone: 's', berry: 'f', carcass: 'f', farm: 'f' };
export const resOf = t => GATHERABLE[t];

export class Sim {
  // cfg: {seed, map, speed, popCap, players:[{name, civ, team, color, ai:null|0|1|2}]}
  constructor(cfg) {
    this.cfg = cfg; this.tick = 0; this.time = 0; this.dt = (cfg.speed || 1.5) / TPS; this.nid = 1; this.over = null; this.ev = [];
    const m = this.map = makeMap(cfg); this.N = m.N; this.H = m.H; this.water = m.water; this.R = rng(cfg.seed ^ 0x5bd1e995);
    const N = this.N;
    this.blk = new Uint8Array(N * N);   // 0 free, 1 solid, 10+player = gate
    this.occ = new Int32Array(N * N);   // entity standing on a tile (solid things)
    this.foot = new Int32Array(N * N);  // building footprint, also farms and foundations
    this.resv = new Int32Array(N * N);  // work spot taken by a unit
    for (let i = 0; i < N * N; i++) if (m.water[i]) this.blk[i] = 1;
    this.ents = new Map(); this.units = []; this.blds = []; this.res = []; this.proj = []; this.resVer = 0; this.bldVer = 0;
    this.pq = []; this.corp = {}; this.blkVer = 1;
    this.players = cfg.players.map((p, i) => ({ i, name: p.name, civ: p.civ, team: p.team, color: p.color ?? i, res: { f: 250, w: 200, g: 100, s: 200 }, age: 1, tech: {}, pend: {}, pop: 0, cap: 0, alive: true, human: p.ai == null, ai: p.ai == null ? null : aiInit(p.ai), market: { f: 100, w: 100, s: 130 }, st: { kills: 0, lost: 0, razed: 0, gath: 0, tech: 0, maxv: 0, ageT: [0, 0] }, hist: [], sc: {}, ec: {}, bc: {}, gm: p.ai === 2 ? 1.2 : 1 })); // gm: the hard computer gathers 20% faster
    for (const r of m.res) this.addRes(r.t, r.x, r.y, r.amt, r.v);
    for (const a of m.animals) this.addUnit(a.t, -1, a.x, a.y);
    for (const r of m.relics) this.addRes('relic', r[0], r[1], 1, 0);
    cfg.players.forEach((c, i) => { const p = this.players[i]; if (c.age) p.age = c.age; if (c.res) p.res = { ...c.res }; for (const t of c.tech || []) p.tech[t] = 1; });
    this.players.forEach((p, i) => {
      if (cfg.players[i].none) return; const [x, y] = m.starts[i];
      const b = this.addBld('tc', i, x - 2, y - 2); b.done = 1; b.hp = this.bst(p, 'tc').hp; this.solidify(b);
      for (let k = 0; k < 3; k++) this.addUnit('vil', i, x - 1.5 + k, y + 2.7);
      this.addUnit('scout', i, x + 3.2, y + 2.8);
    });
    if (cfg.tut) this.setupTutorial(); if (cfg.mis != null) setupMission(this); this.buildGrid(); this.countPop();
  }
  setupTutorial() { // player 1 is a small bandit camp instead of a kingdom
    for (const u of this.units) if (u.p === 1) u.dead = 1; for (const u of this.units) if (u.dead) this.ents.delete(u.id); for (const b of this.blds.slice()) if (b.p === 1) this.rmBld(b); this.units = clean(this.units); this.blds = clean(this.blds);
    const s = this.map.starts[0], C = this.N / 2, dx = C - s[0], dy = C - s[1], L = sqrt(dx * dx + dy * dy), x = floor(s[0] + dx / L * 23), y = floor(s[1] + dy / L * 23);
    for (let r = 0; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (max(abs(i), abs(j)) !== r || !this.canPlace('barracks', x + i, y + j, 1)) continue; const b = this.addBld('barracks', 1, x + i, y + j); b.done = 1; b.hp = 320; this.solidify(b); for (let k = 0; k < 4; k++) { const f = this.freeNear(b.x + k, b.y + 4, 4, 1); const u = this.addUnit('scout', 1, f[0], f[1]); u.st = 0; } return; }
  }
  c_gift(p, c) { if (this.cfg.tut) for (const r in c.r) if (r in p.res) p.res[r] = max(p.res[r], c.r[r] | 0); }
  // ------------------------------------------------------------- basics
  rnd() { return this.R.next(); }
  ent(id) { return this.ents.get(id); }
  ally(a, b) { return a === b || (a >= 0 && b >= 0 && this.players[a].team === this.players[b].team); }
  h(x, y) { const N = this.N, W = N + 1; x = max(0, min(N - .001, x)); y = max(0, min(N - .001, y)); const i = floor(x), j = floor(y), u = x - i, v = y - j, H = this.H; return (H[j * W + i] * (1 - u) + H[j * W + i + 1] * u) * (1 - v) + (H[(j + 1) * W + i] * (1 - u) + H[(j + 1) * W + i + 1] * u) * v; }
  emit(t, o) { if (!this.quiet) { o.t = t; this.ev.push(o); } }
  addRes(t, x, y, amt, v) {
    const e = { id: this.nid++, k: 2, t, x, y, amt, max: amt, v };
    if (t !== 'carcass' && t !== 'relic') { const i = y * this.N + x; this.occ[i] = e.id; this.blk[i] = 1; this.blkVer++; }
    this.ents.set(e.id, e); this.res.push(e); this.resVer++; return e;
  }
  rmRes(e) { if (e.dead) return; e.dead = 1; if (e.t !== 'carcass' && e.t !== 'relic') { const i = e.y * this.N + e.x; this.occ[i] = 0; this.blk[i] = 0; this.blkVer++; } this.ents.delete(e.id); this.resVer++; }
  addUnit(t, p, x, y) {
    const d = UNITS[t], u = { id: this.nid++, k: 0, t, p, x, y, px: x, py: y, fx: 0, fy: 1, hp: p < 0 ? d.hp : this.ust(this.players[p], t).hp, o: null, q: [], cd: 0, an: 0, c: 0, ct: null, st: 1, path: null, pi: 0, pk: 0, pf: 0, rs: -1, in: 0, r: d.r };
    this.ents.set(u.id, u); this.units.push(u); return u;
  }
  addBld(t, p, x, y) {
    const d = BLDS[t], b = { id: this.nid++, k: 1, t, p, x, y, s: d.s, hp: 1, done: 0, solid: 0, q: [], gar: [], cd: 0, rally: null, amt: 0, w: 0, rel: 0, bn: 0, hitT: -99 };
    this.ents.set(b.id, b); this.blds.push(b); this.bldVer++;
    for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) this.foot[(y + j) * this.N + x + i] = b.id;
    return b;
  }
  solidify(b) {
    if (b.solid || b.t === 'farm') return; b.solid = 1; this.blkVer++;
    for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) { const k = (b.y + j) * this.N + b.x + i; this.occ[k] = b.id; this.blk[k] = b.t === 'gate' ? 10 + b.p : 1; }
    if (b.t !== 'gate') for (const u of this.units) if (!u.in && u.x > b.x && u.x < b.x + b.s && u.y > b.y && u.y < b.y + b.s) { const f = this.freeNear(u.x, u.y, 8, u.p); if (f) { u.x = f[0]; u.y = f[1]; } }
  }
  free(tx, ty, p) { if (tx < 0 || ty < 0 || tx >= this.N || ty >= this.N) return false; const b = this.blk[ty * this.N + tx]; return b === 0 || (b >= 10 && p >= 0 && this.ally(b - 10, p)); }
  freeNear(x, y, R, p) { const tx = floor(x), ty = floor(y); if (this.free(tx, ty, p)) return [x, y]; for (let r = 1; r <= R; r++) { let best = null, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (max(abs(i), abs(j)) !== r || !this.free(tx + i, ty + j, p)) continue; const d = (tx + i + .5 - x) * (tx + i + .5 - x) + (ty + j + .5 - y) * (ty + j + .5 - y); if (d < bd) { bd = d; best = [tx + i + .5, ty + j + .5]; } } if (best) return best; } return null; }

  // ------------------------------------------------------------- stats with upgrades
  fxOf(p) { const l = []; for (const f of CIVS[p.civ].fx) if (!f[4] || p.age >= f[4]) l.push(f); for (const k in p.tech) for (const f of TECHS[k].fx) l.push(f); return l; }
  ust(p, t) {
    if (p.sc[t]) return p.sc[t]; const d = UNITS[t], s = { ...d, bonus: { ...d.bonus }, conv: 1, lv: 1, cost: { ...d.cost } };
    for (const [w, k, op, v] of this.fxOf(p)) if (w === t || d.cls.includes(w)) {
      if (k === 'cost') { for (const r in s.cost) s.cost[r] = Math.round(s.cost[r] * v); }
      else if (k.slice(0, 2) === 'b_') s.bonus[k.slice(2)] = (s.bonus[k.slice(2)] || 0) + v;
      else if (k === 'range' && !d.range) continue;
      else s[k] = op === 'add' ? (s[k] || 0) + v : (s[k] || 0) * v;
    }
    const own = CIVS[p.civ].names?.[t]; if (own) s.n = own; for (const k in p.tech) if (TECHS[k].to === t) { s.lv++; if (!own) s.n = TECHS[k].n; }
    if (t === 'vil' && p.age > 1) s.los += 0; s.hp = Math.round(s.hp); return p.sc[t] = s;
  }
  bst(p, t) {
    if (p.bc[t]) return p.bc[t]; const d = BLDS[t], s = { ...d, cost: { ...d.cost } };
    for (const [w, k, op, v] of this.fxOf(p)) if (w === t || (w === 'bld' && t !== 'farm')) {
      if (k === 'cost') { for (const r in s.cost) s.cost[r] = Math.round(s.cost[r] * v); }
      else if ((k === 'atk' || k === 'range') && !d.atk) continue;
      else s[k] = op === 'add' ? (s[k] || 0) + v : (s[k] || 0) * v;
    }
    if (CIVS[p.civ].names?.[t]) s.n = CIVS[p.civ].names[t]; s.hp = Math.round(s.hp * (t === 'farm' || t === 'wonder' ? 1 : .8 + .1 * p.age)); return p.bc[t] = s;
  }
  eco(p, k) { if (p.ec[k] != null) return p.ec[k]; let v = { cap: CAP, farm: BLDS.farm.food }[k] ?? 1; for (const [w, kk, op, a] of this.fxOf(p)) if (w === 'eco' && kk === k) v = op === 'add' ? v + a : v * a; return p.ec[k] = v; }
  refresh(p, fn) { // change upgrades, keep current damage on living units
    const old = {}, ob = {}; for (const u of this.units) if (u.p === p.i) old[u.t] = this.ust(p, u.t).hp; for (const b of this.blds) if (b.p === p.i) ob[b.t] = this.bst(p, b.t).hp;
    fn(); p.sc = {}; p.ec = {}; p.bc = {};
    for (const u of this.units) if (u.p === p.i) u.hp += this.ust(p, u.t).hp - old[u.t]; for (const b of this.blds) if (b.p === p.i && b.done >= 1) b.hp += this.bst(p, b.t).hp - ob[b.t];
  }
  can(p, c) { for (const r in c) if (p.res[r] < c[r]) return false; return true; }
  pay(p, c) { for (const r in c) p.res[r] -= c[r]; }
  refund(p, c, f = 1) { for (const r in c) p.res[r] += Math.round(c[r] * f); }
  has(p, t) { for (const b of this.blds) if (b.p === p.i && b.t === t && b.done >= 1) return true; return false; }
  ageReady(p) { const a = p.age + 1, req = AGEREQ[a]; if (!req) return false; if (a === 4 && this.has(p, 'castle')) return true; let n = 0; for (const t of req) if (this.has(p, t)) n++; return n >= 2; }
  // '' if allowed, otherwise the reason: 'age', 'req', 'done', 'res', 'pop'
  whyTech(p, k) { const t = TECHS[k]; if (t.up > (this.cfg.maxAge || 4)) return 'done'; if (p.tech[k] || p.pend[k] || (t.up && p.age >= t.up)) return 'done'; if (t.pre && !p.tech[t.pre]) return 'pre'; if (t.up) { if (p.age !== t.up - 1) return 'pre'; if (!this.ageReady(p)) return 'req'; } else if (p.age < t.age) return 'age'; return this.can(p, t.cost) ? '' : 'res'; }
  whyUnit(p, t) { const d = this.ust(p, t); if (p.age < d.age) return 'age'; if (d.cls.includes('uniq') && CIVS[p.civ].uu !== t) return 'civ'; return this.can(p, d.cost) ? '' : 'res'; }
  whyBld(p, t) { const d = this.bst(p, t); if (p.age < d.age) return 'age'; if (d.req && !this.has(p, d.req)) return 'req'; return this.can(p, d.cost) ? '' : 'res'; }
  canPlace(t, x, y, p) {
    const s = BLDS[t].s, N = this.N; let lo = 99, hi = -99;
    if (x < 1 || y < 1 || x + s > N - 1 || y + s > N - 1) return false;
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const k = (y + j) * N + x + i; if (this.water[k]) return false; if (this.occ[k] || this.foot[k]) { if (t === 'gate') { const b = this.ent(this.occ[k] || this.foot[k]); if (b && b.k === 1 && b.p === p && (b.t === 'wall' || b.t === 'pal')) continue; } return false; } }
    for (let j = 0; j <= s; j++) for (let i = 0; i <= s; i++) { const h = this.H[(y + j) * (N + 1) + x + i]; if (h < lo) lo = h; if (h > hi) hi = h; }
    return hi - lo < (s === 1 ? 1.2 : .9);
  }
  // ------------------------------------------------------------- grid of units
  buildGrid() { const G = this.GN = Math.ceil(this.N / 4); const g = this.grid = new Array(G * G); for (const u of this.units) { if (u.in || u.dead) continue; const k = floor(u.y / 4) * G + floor(u.x / 4); (g[k] ||= []).push(u); } }
  near(x, y, r, fn) { const G = this.GN, x0 = max(0, floor((x - r) / 4)), x1 = min(G - 1, floor((x + r) / 4)), y0 = max(0, floor((y - r) / 4)), y1 = min(G - 1, floor((y + r) / 4)); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const c = this.grid[j * G + i]; if (c) for (const u of c) if (!u.dead && !u.in) fn(u); } }
  dist(u, e) { // gap between a unit and another thing
    if (e.k === 0) { const dx = u.x - e.x, dy = u.y - e.y; return sqrt(dx * dx + dy * dy) - e.r - u.r; }
    if (e.k === 2 && (e.t === 'carcass' || e.t === 'relic')) { const dx = u.x - e.x, dy = u.y - e.y; return sqrt(dx * dx + dy * dy) - .3 - u.r; }
    const s = e.k === 1 ? e.s : 1, dx = max(e.x - u.x, 0, u.x - e.x - s), dy = max(e.y - u.y, 0, u.y - e.y - s); return sqrt(dx * dx + dy * dy) - u.r;
  }
  // ------------------------------------------------------------- paths
  comps() { // connected areas, so impossible trips are refused at once (gates count as open)
    if (this._cv === this.blkVer) return this._cp; this._cv = this.blkVer; const N = this.N, W = N * N, c = this._cp ||= new Int32Array(W), st = this._cs ||= new Int32Array(W), b = this.blk; c.fill(0); let n = 0;
    for (let i = 0; i < W; i++) { if (c[i] || b[i] === 1) continue; n++; let t = 0; st[t++] = i; c[i] = n; while (t) { const k = st[--t], x = k % N; for (const q of [x > 0 ? k - 1 : -1, x < N - 1 ? k + 1 : -1, k - N, k + N]) if (q >= 0 && q < W && !c[q] && b[q] !== 1) { c[q] = n; st[t++] = q; } } }
    return c;
  }
  // goal rectangle in tiles; adj=1 means "stand next to it", excl = avoid spots other workers use
  findPath(u, g, adj, excl) {
    const N = this.N, p = u.p, W = N * N; if (!this._g) { this._g = new Float64Array(W); this._f = new Int32Array(W); this._s = new Int32Array(W); this._c = new Uint8Array(W); this._n = 0; this._h = []; this._hk = []; }
    const G = this._g, F = this._f, S = this._s, C = this._c, run = ++this._n, blk = this.blk, pl = this.players;
    const pass = k => { const b = blk[k]; return b === 0 || (b >= 10 && p >= 0 && pl[b - 10].team === pl[p].team); };
    const cp = this.comps(), me = cp[floor(u.y) * N + floor(u.x)]; let far = 0;
    if (me) { let hit = false; if (adj) { for (let j = g[1] - 1; j <= g[3] + 1 && !hit; j++) for (let i = g[0] - 1; i <= g[2] + 1; i++) { if (i < 0 || j < 0 || i >= N || j >= N || (i >= g[0] && i <= g[2] && j >= g[1] && j <= g[3])) continue; const k = j * N + i; if (cp[k] === me && !(excl && this.resv[k] && this.resv[k] !== u.id)) { hit = true; break; } } if (!hit && excl) return { ok: false, path: [], end: 0 }; } else for (let j = g[1]; j <= g[3]; j++) for (let i = g[0]; i <= g[2]; i++) if (cp[j * N + i] === me) hit = true;
      if (!hit) { const gx = (g[0] + g[2]) >> 1, gy = (g[1] + g[3]) >> 1; let b = null, bd = 1e9; for (let r = 1; r < N && !b; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (max(abs(i), abs(j)) !== r) continue; const a = gx + i, c = gy + j; if (a < 0 || c < 0 || a >= N || c >= N || cp[c * N + a] !== me) continue; if (i * i + j * j < bd) { bd = i * i + j * j; b = [a, c, a, c]; } } if (b) { g = b; adj = 0; far = 1; } } }
    const [x0, y0, x1, y1] = g, hh = (x, y) => { const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0, dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0; return dx > dy ? dx + .41421356 * dy : dy + .41421356 * dx; };
    const hk = [], hv = []; // binary heap
    const push = (k, v) => { let i = hk.length; hk.push(k); hv.push(v); while (i > 0) { const q = (i - 1) >> 1; if (hk[q] <= k) break; hk[i] = hk[q]; hv[i] = hv[q]; i = q; } hk[i] = k; hv[i] = v; };
    const pop = () => { const r = hv[0], k = hk.pop(), v = hv.pop(), n = hk.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; } return r; };
    let sx = floor(u.x), sy = floor(u.y); const st = sy * N + sx; S[st] = run; G[st] = 0; F[st] = -1; C[st] = 0; push(hh(sx, sy), st);
    let best = st, bh = hh(sx, sy), goal = -1, cnt = 0; const LIM = 5200;
    while (hk.length) {
      const k = pop(); if (C[k]) { if (S[k] === run) continue; } C[k] = 1; cnt++; const x = k % N, y = (k - x) / N, h = hh(x, y);
      if (h < bh) { bh = h; best = k; }
      if (adj ? h < 1.5 && h > 0 && !(excl && this.resv[k] && this.resv[k] !== u.id) : h === 0) { goal = k; break; }
      if (cnt > LIM) break;
      for (let d = 0; d < 16; d += 2) {
        const ax = D8[d], ay = D8[d + 1], nx = x + ax, ny = y + ay; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const nk = ny * N + nx; if (!pass(nk)) continue;
        if (ax && ay && (!pass(y * N + nx) || !pass(ny * N + x))) continue;
        const ng = G[k] + (ax && ay ? 1.41421356 : 1); if (S[nk] === run && (C[nk] || G[nk] <= ng)) continue;
        S[nk] = run; C[nk] = 0; G[nk] = ng; F[nk] = k; push(ng + hh(nx, ny) * 1.001, nk);
      }
    }
    this.pcost += cnt; const ok = goal >= 0; let k = ok ? goal : best; const pts = [];
    while (k >= 0) { pts.push(k); k = F[k]; } pts.reverse();
    // straighten: skip points you can walk past in a straight line
    const out = []; let i = 0, cx = u.x, cy = u.y;
    while (i < pts.length - 1) { let j = min(pts.length - 1, i + 14); while (j > i + 1) { const a = pts[j] % N; if (this.walkable(cx, cy, a + .5, (pts[j] - a) / N + .5, p)) break; j--; } const a = pts[j] % N; cx = a + .5; cy = (pts[j] - a) / N + .5; out.push(cx, cy); i = j; }
    return { ok: ok && !far, path: out, end: ok ? goal : best };
  }
  walkable(x0, y0, x1, y1, p) { const dx = x1 - x0, dy = y1 - y0, L = sqrt(dx * dx + dy * dy), n = Math.ceil(L * 3); if (!n) return true; const ox = -dy / L * .24, oy = dx / L * .24; for (let i = 0; i <= n; i++) { const x = x0 + dx * i / n, y = y0 + dy * i / n; if (!this.free(floor(x + ox), floor(y + oy), p) || !this.free(floor(x - ox), floor(y - oy), p)) return false; } return true; }
  clearPath(u) { u.path = null; u.pk = 0; u.pf = 0; if (u.rs >= 0) { if (this.resv[u.rs] === u.id) this.resv[u.rs] = 0; u.rs = -1; } }
  // walk toward a goal. returns 1 when the path has been walked to its end
  walk(u, g, adj, excl, exact) {
    const key = g[0] + g[1] * 200 + (adj ? 1e6 : 0) + 1;
    if (u.pk !== key) { this.clearPath(u); u.pk = key; u.pw = 1; this.pq.push(u.id); u.pg = [g, adj, excl, exact || null]; }
    if (u.pw) { u.an = 0; return 0; }
    if (u.pi >= u.path.length) return 1;
    u.an = 1; const s = this.spd(u) * this.dt; let left = s;
    for (let it = 0; it < 3 && left > 0; it++) {
      const wx = u.path[u.pi], wy = u.path[u.pi + 1], dx = wx - u.x, dy = wy - u.y, d = sqrt(dx * dx + dy * dy);
      if (d <= left + .02) { if (!this.step(u, wx, wy)) break; left -= d; u.pi += 2; u.stk = 0; if (u.pi >= u.path.length) return 1; }
      else { u.fx = dx / d; u.fy = dy / d; if (!this.step(u, u.x + dx / d * left, u.y + dy / d * left)) break; left = 0; }
    }
    // stuck detection
    u.stk = (u.stk || 0) + 1; if (u.stk > 60) { u.stk = 0; u.pk = 0; u.rt = (u.rt || 0) + 1; }
    return 0;
  }
  step(u, x, y) { if (!this.free(floor(x), floor(y), u.p)) { if (this.free(floor(u.x), floor(u.y), u.p)) { u.pk = 0; return false; } } u.x = x; u.y = y; return true; }
  spd(u) { if (u.p < 0) return UNITS[u.t].sp; const s = this.ust(this.players[u.p], u.t).sp; return u.gs && u.gs < s ? u.gs : s; }
  rect(e) { return e.k === 1 ? [e.x, e.y, e.x + e.s - 1, e.y + e.s - 1] : [floor(e.x), floor(e.y), floor(e.x), floor(e.y)]; }
  // straight chase when close, path otherwise. returns gap
  chase(u, e, reach, excl) {
    const d = this.dist(u, e); if (d <= reach) return d;
    const solid = e.k === 1 && e.t !== 'farm' || e.k === 2 && e.t !== 'carcass' && e.t !== 'relic';
    if (!solid && d < 5 && this.walkable(u.x, u.y, e.x, e.y, u.p)) { this.clearPath(u); const hs = e.k === 1 ? e.s / 2 : 0, dx = e.x + hs - u.x, dy = e.y + hs - u.y, L = sqrt(dx * dx + dy * dy) || 1, s = min(this.spd(u) * this.dt, d - reach + .02); u.fx = dx / L; u.fy = dy / L; u.an = 1; this.step(u, u.x + u.fx * s, u.y + u.fy * s); return d; }
    if (e.k === 0) { if (!u.cg || abs(u.cg[0] - e.x) + abs(u.cg[1] - e.y) > 1.5 + d * .2) { u.cg = [floor(e.x), floor(e.y)]; } const r = this.walk(u, [u.cg[0], u.cg[1], u.cg[0], u.cg[1]], 0); if (r) { u.cg = null; u.pk = 0; u.rt = (u.rt || 0) + 1; } return d; }
    if (this.walk(u, this.rect(e), solid ? 1 : 0, excl)) { // arrived on the nearest tile: lean in
      const s = e.k === 1 ? e.s : 1, tx = max(e.x, min(e.x + s, u.x)), ty = max(e.y, min(e.y + s, u.y)), dx = tx - u.x, dy = ty - u.y, L = sqrt(dx * dx + dy * dy) || 1;
      if (L - u.r > reach) { if (L < 1.7) { u.x += dx / L * min(.06, L - u.r - reach + .01); u.y += dy / L * min(.06, L - u.r - reach + .01); if (!u.pf) return d; } u.pf = 1; u.rt = (u.rt || 0) + 1; u.pk = 0; }
    }
    return d;
  }
  // ------------------------------------------------------------- commands
  cmd(pi, c) { const p = this.players[pi]; if (!p || !p.alive || this.over && c.c !== 'ai') return; const f = this['c_' + c.c]; if (f) { try { f.call(this, p, c); } catch (e) { if (typeof console !== 'undefined') console.warn('bad command', c, e); } } }
  mine(p, ids, k = 0) { const l = []; if (Array.isArray(ids)) for (const id of ids.slice(0, 400)) { const u = this.ent(id); if (u && u.k === k && u.p === p.i && !u.dead && (k || !u.in)) l.push(u); } return l; }
  order(u, o, q) { if (q && (u.o || u.q.length)) { if (u.q.length < 60) u.q.push(o); return; } u.q = []; this.setO(u, o); }
  setO(u, o) { u.o = o; this.clearPath(u); u.cg = null; u.rt = 0; u.gs = 0; u.tg = 0; u.an = 0; if (o && o.gs) u.gs = o.gs; u.dep = 0; }
  next(u) { const o = u.q.shift() || null; this.setO(u, o); }
  spread(us, x, y) { // formation: sturdy units in front, shooters behind, siege last
    const N = us.length; if (N === 1) return [[us[0], x, y]];
    let cx = 0, cy = 0; for (const u of us) { cx += u.x; cy += u.y; } let dx = x - cx / N, dy = y - cy / N, L = sqrt(dx * dx + dy * dy); if (L < .5) { dx = 0; dy = 1; L = 1; } dx /= L; dy /= L;
    const rank = u => { const c = UNITS[u.t]; return c.cls.includes('siege') ? 3 : c.range ? 2 : c.cls.includes('cav') ? 0 : 1; }, l = us.slice().sort((a, b) => rank(a) - rank(b) || a.id - b.id);
    const gap = l.some(u => u.r > .4) ? 1.05 : l.some(u => u.r > .28) ? .85 : .65, w = Math.ceil(sqrt(N * 1.8)), out = [];
    l.forEach((u, i) => { const row = floor(i / w), n = min(w, N - row * w), col = i % w - (n - 1) / 2; const tx = x + (-dy) * col * gap - dx * row * gap, ty = y + dx * col * gap - dy * row * gap; const f = this.freeNear(tx, ty, 6, u.p) || [x, y]; out.push([u, f[0], f[1]]); });
    return out;
  }
  c_move(p, c) { this.c_go(p, c, 'move'); }
  c_amove(p, c) { this.c_go(p, c, 'amove'); }
  c_go(p, c, t) { const us = this.mine(p, c.u); if (!us.length || !(c.x >= 0 && c.y >= 0 && c.x < this.N && c.y < this.N)) return; const mil = us.filter(u => u.t !== 'sheep'); let gs = 0; if (mil.length > 1 && !c.free) { gs = 99; for (const u of mil) gs = min(gs, this.ust(p, u.t).sp); } for (const [u, x, y] of this.spread(us, c.x, c.y)) { u.hold = 0; this.order(u, { c: u.t === 'vil' || u.t === 'monk' || u.t === 'sheep' ? 'move' : t, x, y, gs }, c.q); } }
  c_stop(p, c) { for (const u of this.mine(p, c.u)) { u.q = []; this.setO(u, null); u.hx = u.x; u.hy = u.y; } }
  c_stance(p, c) { for (const u of this.mine(p, c.u)) u.st = c.v ? 1 : 0; }
  c_act(p, c) {
    const e = this.ent(c.id); if (!e || e.dead) return;
    for (const u of this.mine(p, c.u)) { const o = this.actFor(u, e, c.f, c.g); if (o) this.order(u, o, c.q); }
  }
  // what a unit does when told to interact with e
  actFor(u, e, force, gar) { // gar: really go inside
    const d = UNITS[u.t], rel = { c: 'relic', id: e.id };
    if (e.k === 2) { if (e.t === 'relic') return u.t === 'monk' ? rel : { c: 'move', x: e.x, y: e.y }; if (u.t === 'vil') return { c: 'gather', id: e.id, rt: e.t, x: e.x, y: e.y }; const f = this.freeNear(e.x + .5, e.y + .5, 4, u.p); return f && { c: 'move', x: f[0], y: f[1] }; }
    if (e.k === 0) {
      if (e.p === -1 || (e.t === 'sheep' && u.t === 'vil')) { if (u.t === 'vil' && d && UNITS[e.t].food) return { c: 'gather', id: e.id, rt: 'carcass', x: e.x, y: e.y }; if (u.t === 'monk' || u.t === 'sheep') return { c: 'move', x: e.x, y: e.y }; return e.t === 'boar' ? { c: 'atk', id: e.id } : { c: 'move', x: e.x, y: e.y }; }
      if (this.ally(u.p, e.p)) return u.t === 'monk' && e !== u ? { c: 'heal', id: e.id } : { c: 'follow', id: e.id };
      if (u.t === 'monk') return UNITS[e.t].cls.includes('hero') ? { c: 'move', x: u.x, y: u.y } : { c: 'conv', id: e.id }; return u.t === 'sheep' ? null : { c: 'atk', id: e.id };
    }
    const S = this.bst(this.players[e.p], e.t);
    if (!this.ally(u.p, e.p)) return u.t === 'monk' || u.t === 'sheep' ? { c: 'move', x: u.x, y: u.y } : { c: 'atk', id: e.id };
    if (u.t === 'sheep') return { c: 'move', x: e.x + e.s / 2 + (u.id % 5 - 2) * .5, y: e.y + e.s + .6 };
    if (u.t === 'monk') { if (u.rel && e.t === 'monastery' && e.done >= 1) return { c: 'gar', id: e.id, rl: 1 }; }
    if (u.t === 'vil') {
      if (e.p === u.p && e.done < 1) return { c: 'build', id: e.id };
      if (e.p === u.p && e.t === 'farm') return { c: 'gather', id: e.id, rt: 'farm', x: e.x, y: e.y };
      if (e.p === u.p && u.c > 0 && S.drop && S.drop.includes(u.ct) && !force) return { c: 'ret', id: e.id };
      if (e.hp < S.hp && !force) return { c: 'build', id: e.id };
    }
    if (gar && S.gar && e.done >= 1 && !d.cls.includes('siege')) return { c: 'gar', id: e.id };
    return { c: 'move', x: e.x + e.s / 2, y: e.y + e.s + .7 };
  }
  c_build(p, c) {
    const d = BLDS[c.t]; if (!d) return; const us = this.mine(p, c.u).filter(u => u.t === 'vil'), x = c.x | 0, y = c.y | 0;
    if (!us.length || this.whyBld(p, c.t) || !this.canPlace(c.t, x, y, p.i)) { this.emit('deny', { p: p.i }); return; }
    const old = c.t === 'gate' && this.ent(this.occ[y * this.N + x] || this.foot[y * this.N + x]); if (old) this.rmBld(old);
    this.pay(p, this.bst(p, c.t).cost); const b = this.addBld(c.t, p.i, x, y); this.emit('place', { x: x + d.s / 2, y: y + d.s / 2, p: p.i });
    for (const u of us) this.order(u, { c: 'build', id: b.id }, c.q);
  }
  c_wall(p, c) {
    const t = c.t; if (!BLDS[t] || !BLDS[t].wall) return; const us = this.mine(p, c.u).filter(u => u.t === 'vil'); if (!us.length) return; let first = 1, n = 0;
    for (const [x, y] of this.wallLine(c.x0 | 0, c.y0 | 0, c.x1 | 0, c.y1 | 0)) {
      if (n++ > 70 || this.whyBld(p, t)) break; if (!this.canPlace(t, x, y, p.i)) continue; this.pay(p, this.bst(p, t).cost); const b = this.addBld(t, p.i, x, y);
      for (const u of us) this.order(u, { c: 'build', id: b.id }, c.q || !first); first = 0;
    }
  }
  wallLine(x0, y0, x1, y1) { const l = [], dx = abs(x1 - x0), dy = abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx - dy, x = x0, y = y0; for (let g = 0; g < 300; g++) { l.push([x, y]); if (x === x1 && y === y1) break; const e2 = 2 * e; let m = 0; if (e2 > -dy) { e -= dy; x += sx; m = 1; } if (e2 < dx) { if (m) l.push([x, y]); e += dx; y += sy; } } return l; }
  c_del(p, c) { for (const id of (c.u || []).slice(0, 200)) { const e = this.ent(id); if (e && e.p === p.i && !e.dead) { if (e.k === 0) this.die(e, -1); else if (e.k === 1) { if (e.done < 1) this.refund(p, this.bst(p, e.t).cost, 1 - e.done); this.raze(e, -1); } } } }
  c_train(p, c) { // spreads over the chosen buildings, shortest queue first
    const d = UNITS[c.t]; if (!d || !d.time || d.cls.includes('anim')) return; const bs = this.mine(p, Array.isArray(c.b) ? c.b : [c.b], 1).filter(b => b.t === d.at && b.done >= 1); if (!bs.length) return;
    for (let i = 0; i < min(20, c.n || 1); i++) { let b = null; for (const x of bs) if (x.q.length < 15 && (!b || x.q.length < b.q.length)) b = x; if (!b || this.whyUnit(p, c.t)) { if (!i) this.emit('deny', { p: p.i }); return; } const s = this.ust(p, c.t); this.pay(p, s.cost); b.q.push({ u: c.t, c: s.cost, r: s.time, m: s.time }); }
  }
  c_tech(p, c) { const t = TECHS[c.t], b = this.mine(p, [c.b], 1)[0]; if (!t || !b || b.t !== t.at || b.done < 1 || b.q.length >= 15 || this.whyTech(p, c.t)) { this.emit('deny', { p: p.i }); return; } this.pay(p, t.cost); p.pend[c.t] = 1; b.q.push({ k: c.t, c: t.cost, r: t.time, m: t.time }); }
  c_cancel(p, c) { const b = this.mine(p, [c.b], 1)[0]; if (!b) return; const q = b.q[c.i]; if (!q) return; b.q.splice(c.i, 1); this.refund(p, q.c); if (q.k) delete p.pend[q.k]; }
  c_rally(p, c) { for (const b of this.mine(p, c.b, 1)) b.rally = c.x >= 0 ? { x: +c.x, y: +c.y, id: c.id | 0 } : null; }
  c_ungar(p, c) { for (const b of this.mine(p, c.b, 1)) this.ungar(b); }
  c_bell(p) {
    const on = p.bell = !p.bell; this.emit('bell', { p: p.i, on });
    if (!on) { for (const b of this.blds) if (b.p === p.i && b.gar.length) this.ungar(b, 1); for (const u of this.units) if (u.p === p.i && u.bo !== undefined) { const o = u.bo; delete u.bo; u.q = []; this.setO(u, o); } return; }
    const gs = this.blds.filter(b => b.p === p.i && b.done >= 1 && BLDS[b.t].gar), room = new Map(gs.map(b => [b.id, BLDS[b.t].gar - b.gar.length]));
    for (const u of this.units) if (u.p === p.i && u.t === 'vil' && !u.in) { let best = null, bd = 30; for (const b of gs) { const d = this.dist(u, b); if (room.get(b.id) > 0 && d < bd) { bd = d; best = b; } } if (best) { room.set(best.id, room.get(best.id) - 1); u.bo = u.o && u.o.c === 'gar' ? null : u.o; u.q = []; this.setO(u, { c: 'gar', id: best.id }); } }
  }
  c_buy(p, c) { const m = p.market; if (!(c.r in m) || !this.has(p, 'market')) return; const g = Math.round(m[c.r] * 1.3); if (p.res.g < g) { this.emit('deny', { p: p.i }); return; } p.res.g -= g; p.res[c.r] += 100; for (const q of this.players) q.market[c.r] = min(600, q.market[c.r] + 3); }
  c_sell(p, c) { const m = p.market; if (!(c.r in m) || !this.has(p, 'market') || p.res[c.r] < 100) return; p.res[c.r] -= 100; p.res.g += Math.round(m[c.r] * .7); for (const q of this.players) q.market[c.r] = max(20, q.market[c.r] - 3); }
  c_tribute(p, c) { const t = this.players[c.to], n = Math.max(0, min(1000, c.n | 0)); if (!t || !t.alive || t === p || !this.ally(p.i, t.i) || !(c.r in p.res) || p.res[c.r] < n) return; p.res[c.r] -= n; t.res[c.r] += n; this.emit('tribute', { p: p.i, to: t.i, r: c.r, n }); }
  c_resign(p) { this.defeat(p, 'resign'); }
  c_ai(p, c) { p.ai = aiInit(c.d ?? 1); p.human = false; this.emit('takeover', { p: p.i }); } // a player left: the computer plays on
  c_human(p) { p.ai = null; p.human = true; this.emit('back', { p: p.i }); }

  // ------------------------------------------------------------- damage
  cst(e) { return e.k === 0 ? (e.p < 0 ? UNITS[e.t] : this.ust(this.players[e.p], e.t)) : this.bst(this.players[e.p], e.t); }
  damage(a, e, mul = 1) { // a: attacker stats snapshot {atk, rng, bonus, h}
    const s = this.cst(e); let d = max(0, a.atk - (a.rng ? s.pa : s.ma)); const cls = e.k === 1 ? ['bld'] : UNITS[e.t].cls.concat(e.t);
    for (const k of cls) if (a.bonus && a.bonus[k]) d += max(0, a.bonus[k] - ((s.res && s.res[k]) || 0));
    const dh = a.h - (e.k === 0 ? this.h(e.x, e.y) : this.h(e.x + e.s / 2, e.y + e.s / 2)); if (dh > .6) d *= 1.25; else if (dh < -.6) d *= .8;
    return max(1, d) * mul;
  }
  hit(a, e, mul) {
    if (e.dead || e.in) return; e.hp -= this.damage(a, e, mul); e.hitT = this.time; const src = this.ent(a.id);
    if (e.p >= 0) { const p = this.players[e.p]; if (!this.ally(a.p, e.p)) { if (this.time - (p.alarm || -99) > 12) this.emit('attack', { p: e.p, x: e.x, y: e.y }); p.alarm = this.time; p.ax = e.x; p.ay = e.y; p.aid = a.id; } }
    if (e.hp <= 0) { if (e.k === 0) this.die(e, a.p); else this.raze(e, a.p); return; }
    if (e.k === 0 && src && !src.dead && src.k === 0 && !this.ally(a.p, e.p)) { // hit back
      if (e.t === 'boar' && !e.o) this.setO(e, { c: 'atk', id: src.id, au: 1 });
      else if (e.p >= 0 && e.t !== 'sheep' && e.t !== 'monk' && UNITS[e.t].atk && (!e.o || (e.o.c === 'atk' && e.o.au && (this.ent(e.o.id)?.k !== 0)))) { if (e.t !== 'vil' || !UNITS[src.t].range) { if (e.st || this.dist(e, src) < 1) this.setO(e, { c: 'atk', id: src.id, au: 1, hx: e.x, hy: e.y }); } }
    }
  }
  die(u, by) {
    if (u.dead) return; u.dead = 1; u.hp = 0; this.clearPath(u); this.ents.delete(u.id); this.emit('die', { id: u.id, ut: u.t, x: u.x, y: u.y, p: u.p, fx: u.fx, fy: u.fy });
    if (u.rel) this.addRes('relic', u.x, u.y, 1, 0);
    if (u.in) { const b = this.ent(u.in); if (b) b.gar = b.gar.filter(i => i !== u.id); }
    const f = UNITS[u.t].food; if (f && by !== -2) { const c = this.addRes('carcass', u.x, u.y, f, 0); c.src = u.t; this.corp[u.id] = c.id; }
    else if (!f) { if (u.p >= 0) this.players[u.p].st.lost++; if (by >= 0 && by !== u.p) this.players[by].st.kills++; }
  }
  rmBld(b) { b.dead = 1; this.blkVer++; this.ents.delete(b.id); this.bldVer++; for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) { const k = (b.y + j) * this.N + b.x + i; if (this.foot[k] === b.id) this.foot[k] = 0; if (this.occ[k] === b.id) { this.occ[k] = 0; this.blk[k] = 0; } } }
  raze(b, by) {
    if (b.dead) return; const p = this.players[b.p]; this.rmBld(b); this.ungar(b); for (const q of b.q) { this.refund(p, q.c); if (q.k) delete p.pend[q.k]; }
    for (let i = 0; i < b.rel; i++) this.addRes('relic', b.x + .5 + i % 3, b.y + 1.5, 1, 0);
    this.emit('raze', { id: b.id, bt: b.t, x: b.x + b.s / 2, y: b.y + b.s / 2, s: b.s, p: b.p }); if (by >= 0 && by !== b.p) this.players[by].st.razed++;
  }
  ungar(b, work) { const l = b.gar; b.gar = []; for (const id of l) { const u = this.ent(id); if (!u) continue; u.in = 0; this.exit(b, u); this.setO(u, null); if (b.rally && !work) this.goRally(b, u); } }
  exit(b, u) { // free tile on the edge, toward the rally point
    const tx = b.rally ? b.rally.x : b.x + b.s / 2 + (u.id % 3 - 1), ty = b.rally ? b.rally.y : b.y + b.s + 2; let best = null, bd = 1e9;
    for (let r = 1; r < 5 && !best; r++) for (let j = -r; j < b.s + r; j++) for (let i = -r; i < b.s + r; i++) { if (i > -r && j > -r && i < b.s + r - 1 && j < b.s + r - 1) continue; const x = b.x + i, y = b.y + j; if (!this.free(x, y, b.p)) continue; const d = (x + .5 - tx) * (x + .5 - tx) + (y + .5 - ty) * (y + .5 - ty); if (d < bd) { bd = d; best = [x, y]; } }
    if (!best) best = [b.x, b.y + b.s]; u.x = u.px = best[0] + .3 + this.rnd() * .4; u.y = u.py = best[1] + .3 + this.rnd() * .4;
  }
  goRally(b, u) { const r = b.rally, e = r.id && this.ent(r.id); let o = null; if (e && !e.dead) o = this.actFor(u, e); if (r.id && !e && u.t === 'vil' && r.rt) { const n = this.findRes(u, r.rt, r.x, r.y, 9); if (n) o = { c: 'gather', id: n.id, rt: r.rt, x: n.x, y: n.y }; } if (e && e.k === 2) r.rt = e.t; if (!o) { const f = this.freeNear(r.x + (u.id % 5 - 2) * .5, r.y + (u.id % 7 - 3) * .4, 5, u.p); if (f) o = { c: 'move', x: f[0], y: f[1] }; } this.setO(u, o); }

  // ------------------------------------------------------------- unit behaviour
  enemyOf(u, e) { return e.p >= 0 && u.p >= 0 && !this.ally(u.p, e.p); }
  acquire(u, s, R) {
    let best = null, bd = 1e9; const sieg = s.cls.includes('siege'), ram = u.t === 'ram';
    if (!ram && u.t !== 'treb') this.near(u.x, u.y, R + 1, e => { if (!this.enemyOf(u, e) || e.t === 'sheep') return; const d = this.dist(u, e); if (d > R || (s.min && d < s.min)) return; let w = d; const c = UNITS[e.t]; if (!c.atk && e.t !== 'monk') w += 3; if (e.t === 'vil') w += 2; if (s.rng && c.cls.includes('siege') && e.t === 'ram') w += 6; for (const k of c.cls) if (s.bonus[k]) w -= 1.5; if (w < bd) { bd = w; best = e; } });
    if (!best || sieg) for (const b of this.blds) { if (b.dead || this.ally(u.p, b.p) || (b.t === 'farm')) continue; const d = this.dist(u, b); if (d > R || (s.min && d < s.min)) continue; if (s.rng && !u.o?.c) continue; let w = d + (BLDS[b.t].wall ? 8 : 0) - (BLDS[b.t].atk ? 3 : 0) + (sieg ? -4 : 20); if (w < bd) { bd = w; best = b; } }
    return best;
  }
  attack(u, s, e) { // returns gap
    const reach = s.range + (s.range ? .2 : .3), d = this.dist(u, e);
    if (s.min && d < s.min) { // too close: step back
      if (e.k === 0 && !u.hold) { const dx = u.x - e.x, dy = u.y - e.y, L = sqrt(dx * dx + dy * dy) || 1, k = this.spd(u) * this.dt; u.fx = dx / L; u.fy = dy / L; u.an = 1; this.step(u, u.x + dx / L * k, u.y + dy / L * k); } return d; }
    if (d > reach) { u.dep = 0; if (u.hold) return d; return this.chase(u, e, reach - .05); }
    this.clearPath(u); u.rt = 0; const cx = e.k === 1 ? e.x + e.s / 2 : e.x, cy = e.k === 1 ? e.y + e.s / 2 : e.y, dx = cx - u.x, dy = cy - u.y, L = sqrt(dx * dx + dy * dy) || 1; u.fx = dx / L; u.fy = dy / L; u.an = 2;
    if (s.setup && (u.dep = (u.dep || 0) + this.dt) < s.setup) { u.an = 0; return d; }
    if (u.cd <= 0) {
      u.cd = s.rof; const a = { atk: s.atk, rng: s.rng, bonus: s.bonus, h: this.h(u.x, u.y), id: u.id, p: u.p };
      if (s.proj) { let tx = cx, ty = cy; if (s.acc && e.k === 0 && this.rnd() > s.acc) { tx += this.rnd() * 3 - 1.5; ty += this.rnd() * 3 - 1.5; } this.shoot(s.proj, u.x, u.y, tx, ty, e.id, a, s.splash || 0); }
      else { this.hit(a, e); this.emit('hit', { x: cx, y: cy, k: e.k, ut: u.t }); }
    }
    return d;
  }
  shoot(t, x, y, tx, ty, id, a, splash, z) { const d = sqrt((tx - x) * (tx - x) + (ty - y) * (ty - y)), v = t === 'shot' ? 22 : t === 'rock' ? 5.5 : 9; this.proj.push({ t, x, y, tx, ty, id, a, s: splash, T: max(.12, d / v), e: 0, z: z || 0 }); this.emit('shoot', { pt: t, x, y }); }
  upUnit(u) {
    const p = u.p >= 0 ? this.players[u.p] : null, s = p ? this.ust(p, u.t) : UNITS[u.t], dt = this.dt; u.px = u.x; u.py = u.y; if (u.cd > 0) u.cd -= dt; let o = u.o;
    if (u.fa > 0) u.fa -= dt; // healer's faith
    if (s.regen && u.hp < s.hp) u.hp = min(s.hp, u.hp + s.regen * dt);
    if (!o) {
      u.an = 0; if (u.p < 0) { if (u.t === 'deer' && (this.tick + u.id * 7) % 90 === 0 && this.rnd() < .3) { const f = this.freeNear(u.x + this.rnd() * 2 - 1, u.y + this.rnd() * 2 - 1, 1, -1); if (f && this.walkable(u.x, u.y, f[0], f[1], -1)) this.setO(u, { c: 'move', x: f[0], y: f[1] }); } return; }
      if (u.q.length) { this.next(u); return; }
      if (u.t === 'vil' || u.t === 'sheep') return;
      if ((this.tick + u.id) % 5 === 0) {
        if (u.t === 'monk') { let b = null, bd = 99; this.near(u.x, u.y, 7, e => { if (e !== u && e.p >= 0 && this.ally(u.p, e.p) && e.t !== 'sheep' && !UNITS[e.t].cls.includes('siege') && e.hp < this.cst(e).hp - .5) { const d = this.dist(u, e); if (d < bd) { bd = d; b = e; } } }); if (b) this.setO(u, { c: 'heal', id: b.id, au: 1 }); return; }
        const e = this.acquire(u, s, u.st ? max(s.los, s.range + 1) : s.range + .3); if (e) this.setO(u, { c: 'atk', id: e.id, au: 1, hx: u.x, hy: u.y });
      } return;
    }
    switch (o.c) {
      case 'move': case 'amove': {
        if (o.c === 'amove' && (this.tick + u.id) % 5 === 0) { const e = this.acquire(u, s, max(s.los, s.range + 1)); if (e) { u.q.unshift(o); const q = u.q; this.setO(u, { c: 'atk', id: e.id, au: 1, am: 1 }); u.q = q; return; } }
        const tx = floor(o.x), ty = floor(o.y); if (this.walk(u, [tx, ty, tx, ty], 0, 0, [o.x, o.y]) || (u.rt || 0) > 4) this.next(u); return;
      }
      case 'atk': {
        const e = this.ent(o.id); if (!e || e.dead || e.in || (e.p >= 0 && this.ally(u.p, e.p)) || (u.rt || 0) > 5) { this.afterKill(u, o, s); return; }
        u.hold = o.au && !u.st ? 1 : 0; const d = this.attack(u, s, e);
        if (o.au && !o.am && o.hx != null && d > s.range + 2) { const dx = u.x - o.hx, dy = u.y - o.hy; if (dx * dx + dy * dy > 120) this.setO(u, { c: 'move', x: o.hx, y: o.hy }); } // don't chase forever
        if (o.au && u.hold && d > s.range + .5) this.setO(u, null);
        if (o.au && e.k === 1 && (this.tick + u.id) % 10 === 0 && !s.cls.includes('siege')) { const n = this.acquire(u, s, s.los); if (n && n.k === 0) { const am = o.am, q = u.q; this.setO(u, { ...o, id: n.id }); u.q = q; } }
        if (o.au && e.k === 0 && d > s.range + .6 && (this.tick + u.id) % 10 === 0) { const n = this.acquire(u, s, s.los); if (n && n !== e && this.dist(u, n) + 1 < d) { const q = u.q; this.setO(u, { ...o, id: n.id }); u.q = q; } }
        return;
      }
      case 'follow': { const e = this.ent(o.id); if (!e || e.dead || e.in) return this.next(u); if (this.dist(u, e) > 1.2) this.chase(u, e, 1); else { this.clearPath(u); u.an = 0; if (u.q.length) this.next(u); } return; }
      case 'gather': return this.gather(u, p, s, o);
      case 'ret': { const b = this.ent(o.id); if (!b || b.dead || !u.c) return this.next(u); if (this.chase(u, b, .25) <= .3) { this.deposit(u, p); this.resume(u, p); } else if (u.rt > 4) this.next(u); return; }
      case 'build': return this.build(u, p, o);
      case 'gar': { const b = this.ent(o.id); if (!b || b.dead || b.done < 1) return this.next(u); if (this.chase(u, b, .3) <= .35) { if (o.rl) { if (u.rel) { u.rel = 0; b.rel++; this.emit('relic', { p: u.p, x: b.x + 1, y: b.y + 1 }); } return this.next(u); } const S = BLDS[b.t]; if (b.gar.length < S.gar) { this.setO(u, null); u.in = b.id; b.gar.push(u.id); if (u.c && S.drop && S.drop.includes(u.ct)) this.deposit(u, p); } else this.next(u); } else if (u.rt > 4) this.next(u); return; }
      case 'relic': { const e = this.ent(o.id); if (!e || e.dead || u.rel) return this.next(u); if (this.chase(u, e, .3) <= .35) { this.rmRes(e); u.rel = 1; let b = null, bd = 1e9; for (const x of this.blds) if (x.p === u.p && x.t === 'monastery' && x.done >= 1) { const d = this.dist(u, x); if (d < bd) { bd = d; b = x; } } this.setO(u, b ? { c: 'gar', id: b.id, rl: 1 } : null); } else if (u.rt > 4) this.next(u); return; }
      case 'heal': { const e = this.ent(o.id); if (!e || e.dead || e.in) return this.next(u); const m = this.cst(e).hp; if (e.hp >= m) return o.au ? this.setO(u, null) : this.next(u); if (this.chase(u, e, 4) <= 4.1) { this.clearPath(u); u.an = 6; e.hp = min(m, e.hp + s.heal * dt); this.face(u, e.x, e.y); } return; }
      case 'conv': { const e = this.ent(o.id); if (!e || e.dead || e.in || this.ally(u.p, e.p)) return this.next(u); if (u.fa > 0) { u.an = 0; if (this.dist(u, e) > s.range) this.chase(u, e, s.range - .1); return; }
        if (this.chase(u, e, s.range - .1) <= s.range) { this.clearPath(u); u.an = 6; this.face(u, e.x, e.y); u.cv = (u.cv || 0) + dt * s.conv; if (u.cv > 4 && (this.tick + u.id) % TPS === 0 && (this.rnd() < .22 * s.conv * (this.dt * TPS) || u.cv > 14)) { u.cv = 0; u.fa = 40; const was = e.p; this.setO(e, null); e.q = []; e.p = u.p; e.hp = min(e.hp, this.cst(e).hp); this.emit('convert', { x: e.x, y: e.y, p: u.p, was }); this.players[u.p].st.kills++; this.next(u); } } else u.cv = 0; return; }
      default: this.next(u);
    }
  }
  face(u, x, y) { const dx = x - u.x, dy = y - u.y, L = sqrt(dx * dx + dy * dy); if (L > .01) { u.fx = dx / L; u.fy = dy / L; } }
  afterKill(u, o, s) {
    if (u.t === 'vil') { if (u.q.length) this.next(u); else if (o.bk) this.setO(u, o.bk); else this.setO(u, null); return; }
    const e = u.t === 'boar' || u.p < 0 ? null : this.acquire(u, s, s.los); if (e && (!u.q.length || o.am)) { const q = u.q; this.setO(u, { c: 'atk', id: e.id, au: 1, am: o.am, hx: o.hx ?? u.x, hy: o.hy ?? u.y }); u.q = q; return; }
    if (u.q.length) return this.next(u); if (o.au && o.hx != null) this.setO(u, { c: 'move', x: o.hx, y: o.hy }); else this.setO(u, null);
  }
  // ------------------------------------------------------------- economy
  deposit(u, p) { p.res[u.ct] += u.c; p.st.gath += u.c; u.c = 0; }
  resume(u, p) { if (u.q.length) return this.next(u); const o = u.lo; if (o) { u.lo = null; this.setO(u, { c: 'gather', id: o.id, rt: o.rt, x: o.x, y: o.y }); } else this.setO(u, null); }
  drop(u, r) { let b = null, bd = 1e9; for (const x of this.blds) { if (x.p !== u.p || x.done < 1 || x.dead) continue; const D = BLDS[x.t].drop; if (!D || !D.includes(r)) continue; const d = this.dist(u, x); if (d < bd) { bd = d; b = x; } } return b; }
  reachable(x, y) { for (let d = 0; d < 16; d += 2) { const a = x + D8[d], b = y + D8[d + 1]; if (a >= 0 && b >= 0 && a < this.N && b < this.N && this.blk[b * this.N + a] === 0 && !this.resv[b * this.N + a]) return true; } return false; }
  farmFree(b, u) { if (!b.w || b.w === u.id) return true; const w = this.ent(b.w); return !(w && w.o && ((w.o.c === 'gather' && w.o.id === b.id) || w.bo && w.bo.id === b.id)); }
  findRes(u, rt, x, y, R) {
    let best = null, bd = R * R;
    if (rt === 'farm') { for (const b of this.blds) if (b.t === 'farm' && b.p === u.p && b.done >= 1 && this.farmFree(b, u)) { const d = (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y); if (d < bd) { bd = d; best = b; } } return best; }
    if (rt === 'carcass') {
      for (const r of this.res) if (r.t === 'carcass' && !r.dead) { const d = (r.x - x) * (r.x - x) + (r.y - y) * (r.y - y); if (d < bd) { bd = d; best = r; } }
      if (!best) this.near(x, y, R, e => { if (UNITS[e.t].food && (e.p === u.p || e.p < 0) && e.t !== 'boar') { const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y); if (d < bd) { bd = d; best = e; } } }); return best;
    }
    const X = floor(x), Y = floor(y), N = this.N;
    for (let r = 0; r <= R && !(best && r * r > bd); r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (max(abs(i), abs(j)) !== r) continue; const a = X + i, b = Y + j; if (a < 0 || b < 0 || a >= N || b >= N) continue; const id = this.occ[b * N + a]; if (!id) continue; const e = this.ent(id); if (!e || e.k !== 2 || e.t !== rt) continue; const d = (a + .5 - x) * (a + .5 - x) + (b + .5 - y) * (b + .5 - y) + ((a + .5 - u.x) * (a + .5 - u.x) + (b + .5 - u.y) * (b + .5 - u.y)) * .15; if (d < bd && this.reachable(a, b)) { bd = d; best = e; } }
    return best;
  }
  gather(u, p, s, o) {
    let r = this.ent(o.id); const cap = this.eco(p, 'cap');
    if (!r && this.corp[o.id]) { o.id = this.corp[o.id]; r = this.ent(o.id); this.clearPath(u); }
    if (r && r.dead) r = null;
    if (r && r.k === 1 && r.t === 'farm') { if (r.p !== u.p || !this.farmFree(r, u)) r = null; }
    if (r && u.ct && u.ct !== 'f' && GATHERABLE[o.rt] !== u.ct && !o.rt2) { u.c = 0; u.ct = null; }
    if (r && u.c >= cap || (!r && u.c > 0 && o.rtn) || o.rtn) { // carry home
      o.rtn = 1; if (!u.c) { o.rtn = 0; this.clearPath(u); return; }
      let b = o.d && this.ent(o.d); if (!b || b.dead) { b = this.drop(u, u.ct); if (!b) { this.setO(u, null); this.emit('nodrop', { p: u.p, x: u.x, y: u.y }); return; } o.d = b.id; }
      u.cr = 1; if (this.chase(u, b, .25) <= .3) { this.deposit(u, p); o.rtn = 0; o.d = 0; u.cr = 0; u.rt = 0; this.clearPath(u); } else if (u.rt > 6) { this.setO(u, null); } return;
    }
    if (!r) { // used up: look for more of the same
      const n = this.findRes(u, o.rt, o.x + .5, o.y + .5, o.rt === 'farm' ? 14 : o.rt === 'tree' ? 16 : 10);
      if (n) { o.id = n.id; o.x = n.x; o.y = n.y; o.rtn = 0; u.rt = 0; this.clearPath(u); return; }
      if (u.c > 0) { o.rtn = 1; return; } if (u.q.length) this.next(u); else { this.setO(u, null); this.emit('idle', { p: u.p, x: u.x, y: u.y }); } return;
    }
    if (u.rt > 3) { // cannot get there: try another one
      u.rt = 0; const n = this.findRes(u, o.rt, u.x, u.y, 12); if (n && n.id !== o.id) { o.id = n.id; o.x = n.x; o.y = n.y; this.clearPath(u); } else if ((o.tr = (o.tr || 0) + 1) > 2) this.setO(u, null); return;
    }
    if (r.k === 0) { // living animal
      const R = r.t === 'sheep' ? .4 : 3.5; if (r.p >= 0 && r.p !== u.p) return this.setO(u, null);
      if (this.chase(u, r, R) > R + .1) return; this.clearPath(u); this.face(u, r.x, r.y); u.an = 2; u.hunt = r.t !== 'sheep';
      if (u.cd <= 0) { u.cd = s.rof; const a = { atk: s.atk + 2, rng: 0, bonus: {}, h: this.h(u.x, u.y), id: u.id, p: u.p }; if (r.t === 'sheep') this.hit({ ...a, atk: 99 }, r); else this.shoot('arrow', u.x, u.y, r.x, r.y, r.id, a, 0); } return;
    }
    u.cr = 0;
    if (r.t === 'farm') {
      r.w = u.id; const tx = r.x + .7 + ((u.id * 7 + floor(this.time / 6) * 5) % 9) / 5, ty = r.y + .7 + ((u.id * 3 + floor(this.time / 6) * 7) % 9) / 5, dx = tx - u.x, dy = ty - u.y, d = sqrt(dx * dx + dy * dy);
      if (u.x < r.x || u.y < r.y || u.x > r.x + 3 || u.y > r.y + 3) { this.chase(u, r, -.5); return; } this.clearPath(u); if (d > .15) { u.an = 1; const k = min(d, this.spd(u) * this.dt * .6); this.step(u, u.x + dx / d * k, u.y + dy / d * k); u.fx = dx / d; u.fy = dy / d; } else u.an = 5;
      this.take(u, r, 'f', RATE.farm * this.eco(p, 'farmr'));
      if (r.amt <= 0) { if (p.res.w >= 60) { p.res.w -= 60; r.amt = this.eco(p, 'farm'); } else { r.amt = 0; o.rtn = u.c > 0 ? 1 : 0; if (!o.warn) { o.warn = 1; this.emit('nofarm', { p: u.p, x: u.x, y: u.y }); } } } return;
    }
    const R = r.t === 'carcass' ? .25 : .3; if (this.chase(u, r, R, 1) > R + .06) return;
    if (u.rs < 0) { const k = floor(u.y) * this.N + floor(u.x); if (!this.resv[k]) { this.resv[k] = u.id; u.rs = k; } }
    const sz = r.t === 'carcass' ? 0 : .5; this.face(u, r.x + sz, r.y + sz); u.an = r.t === 'tree' ? 3 : r.t === 'gold' || r.t === 'stone' ? 4 : 5;
    const rt = r.t === 'tree' ? RATE.wood * this.eco(p, 'wood') : r.t === 'gold' ? RATE.gold * this.eco(p, 'gold') : r.t === 'stone' ? RATE.stone * this.eco(p, 'stone') : r.t === 'berry' ? RATE.berry : r.src === 'sheep' ? RATE.sheep : RATE.hunt * this.eco(p, 'hunt');
    this.take(u, r, GATHERABLE[r.t], rt); if (r.amt <= 0) { this.rmRes(r); if (r.t === 'tree') this.emit('fell', { x: r.x + .5, y: r.y + .5 }); }
  }
  take(u, r, k, rate) { if (u.ct !== k) { u.c = 0; u.ct = k; } const a = min(rate * this.dt * this.players[u.p].gm, r.amt, this.eco(this.players[u.p], 'cap') - u.c); u.c += a; r.amt -= a; if (r.amt < 1e-6) r.amt = 0; if (this.eco(this.players[u.p], 'cap') - u.c < 1e-6) u.c = this.eco(this.players[u.p], 'cap'); }
  build(u, p, o) {
    const b = this.ent(o.id); if (!b || b.dead) return this.built(u, p, null);
    const S = this.bst(p, b.t); if (b.done >= 1 && b.hp >= S.hp) return this.built(u, p, b);
    if (b.p !== u.p && b.done < 1) return this.next(u);
    const R = b.t === 'farm' ? .3 : .3; if (this.chase(u, b, R, 1) > R + .06) { if (u.rt > 4) this.next(u); return; }
    if (!b.solid) this.solidify(b); u.an = 7; this.face(u, b.x + b.s / 2, b.y + b.s / 2); b.bn++;
  }
  built(u, p, b) { // finished: pick sensible follow-up work
    if (u.q.length) return this.next(u); if (!b) return this.setO(u, null); const D = BLDS[b.t], go = (rt, R) => { const n = this.findRes(u, rt, b.x + b.s / 2, b.y + b.s / 2, R); if (n) { this.setO(u, { c: 'gather', id: n.id, rt, x: n.x, y: n.y }); return true; } };
    if (u.c > 0 && D.drop && D.drop.includes(u.ct) && this.dist(u, b) < 1) this.deposit(u, p);
    for (const x of this.blds) if (x.p === u.p && x.done < 1 && !x.dead && this.dist(u, x) < 9) return this.setO(u, { c: 'build', id: x.id });
    if (b.t === 'farm' && !b.w) return this.setO(u, { c: 'gather', id: b.id, rt: 'farm', x: b.x, y: b.y });
    if (b.t === 'lumber' && go('tree', 12) || b.t === 'mining' && (go('gold', 8) || go('stone', 8)) || b.t === 'mill' && (go('berry', 9) || go('carcass', 8) || go('farm', 9))) return;
    this.setO(u, null);
  }
  // ------------------------------------------------------------- buildings
  upBld(b) {
    const p = this.players[b.p], S = this.bst(p, b.t), dt = this.dt;
    if (b.bn) { const r = (b.bn + 2) / 3 * dt * (this.cfg.tut ? 3 : 1); if (b.done < 1) { const k = min(1 - b.done, r / S.time); b.done += k; b.hp = min(S.hp, b.hp + k * S.hp); if (b.done > .999999) { b.done = 1; b.hp = min(S.hp, b.hp + 1); this.bldVer++; if (b.t === 'farm') b.amt = this.eco(p, 'farm'); this.emit('built', { p: b.p, bt: b.t, x: b.x + b.s / 2, y: b.y + b.s / 2 }); if (b.t === 'wonder') { b.wt = WONDER_T; this.emit('wonder', { p: b.p }); } } } else { const h = S.hp / S.time * .5 * r, c = S.cost.w || S.cost.s || 0, r0 = S.cost.w ? 'w' : 's', f = h / S.hp * c * .5; if (p.res[r0] >= f) { p.res[r0] -= f; b.hp = min(S.hp, b.hp + h); } } b.bn = 0; }
    if (b.done < 1) return;
    if (b.wt != null && !this.over) { b.wt -= dt; if (b.wt <= 0) this.win(p.team, 'wonder'); }
    if (b.rel) p.res.g += b.rel * .5 * dt;
    if (b.gar.length) for (const id of b.gar) { const u = this.ent(id); if (u) { u.px = u.x = b.x + b.s / 2; u.py = u.y = b.y + b.s / 2; const m = this.ust(p, u.t).hp; if (u.hp < m) u.hp = min(m, u.hp + .2 * dt); } }
    if (b.q.length) { let q = b.q[0], qi = 0; if (q.u && q.r === q.m) { const n = UNITS[q.u].pop || 1; if (p.pop + n > min(p.cap, this.cfg.popCap || 125)) { if (!b.hs) { b.hs = 1; this.emit('housed', { p: b.p }); } qi = b.q.findIndex(z => z.k); if (qi < 0) return; q = b.q[qi]; } else { p.pop += n; b.hs = 0; } } q.r -= dt * (this.cfg.tut ? 3 : 1);
      if (q.r <= 0) { b.q.splice(qi, 1); if (q.u) { const u = this.addUnit(q.u, b.p, b.x, b.y); this.exit(b, u); if (b.rally) this.goRally(b, u); this.emit('train', { p: b.p, ut: q.u, x: u.x, y: u.y }); } else { const T = TECHS[q.k]; delete p.pend[q.k]; this.refresh(p, () => { p.tech[q.k] = 1; if (T.up) p.age = T.up; }); p.st.tech++; if (T.up) p.st.ageT[T.up] = this.time; this.bldVer++; this.emit(T.up ? 'age' : 'tech', { p: b.p, k: q.k, age: T.up }); } } }
    if (S.atk) { b.cd -= dt; if (b.cd <= 0 && (this.tick + b.id) % 3 === 0) { const cx = b.x + b.s / 2, cy = b.y + b.s / 2, R = S.range + b.s / 2; let n = S.arrows; for (const id of b.gar) { const u = this.ent(id); if (u && (u.t === 'vil' || UNITS[u.t].range)) n++; } n = min(n, S.maxA); const l = []; this.near(cx, cy, R + 1, e => { if (e.p < 0 || this.ally(b.p, e.p) || e.t === 'sheep') return; const dx = e.x - cx, dy = e.y - cy, d = sqrt(dx * dx + dy * dy); if (d <= R) l.push([d + (e.t === 'ram' ? 20 : 0), e]); });
      if (l.length) { l.sort((a, c) => a[0] - c[0] || a[1].id - c[1].id); b.cd = 2; const a = { atk: S.atk, rng: 1, bonus: {}, h: this.h(cx, cy) + .7, id: b.id, p: b.p }; for (let i = 0; i < n; i++) { const e = l[i % min(l.length, 4)][1]; this.shoot('arrow', cx + this.rnd() - .5, cy + this.rnd() - .5, e.x, e.y, e.id, a, 0, b.s > 1 ? 3 : 2.6); } } } }
  }
  // ------------------------------------------------------------- one step
  // cmds: [[player, command], ...]
  step1(cmds) {
    this.tick++; this.time += this.dt; if (cmds) for (const [p, c] of cmds) this.cmd(p, c);
    this.buildGrid();
    // path requests, limited per step so the game never stutters
    this.pcost = 0; let i = 0; for (; i < this.pq.length && this.pcost < 9000; i++) { const u = this.ent(this.pq[i]); if (!u || !u.pw) continue; u.pw = 0; if (!u.pk) continue; const [g, adj, excl, ex] = u.pg, r = this.findPath(u, g, adj, excl); u.path = r.path; u.pi = 0; if (r.ok && ex) { const n = u.path.length; if (n) { u.path[n - 2] = ex[0]; u.path[n - 1] = ex[1]; } else u.path = [ex[0], ex[1]]; } if (excl && r.ok) { this.resv[r.end] = u.id; u.rs = r.end; } if (!r.ok && !u.path.length) u.rt = (u.rt || 0) + 2; } if (i) this.pq.splice(0, i);
    for (let k = 0, n = this.units.length; k < n; k++) { const u = this.units[k]; if (!u.dead && !u.in) this.upUnit(u); }
    this.separate();
    for (let k = 0, n = this.proj.length; k < n; k++) { const a = this.proj[k]; a.e += this.dt; if (a.e < a.T) continue; a.dead = 1;
      if (a.s) { this.near(a.tx, a.ty, a.s + .5, e => { const dx = e.x - a.tx, dy = e.y - a.ty, d = sqrt(dx * dx + dy * dy); if (d < a.s + e.r) this.hit(a.a, e, d < a.s * .5 ? 1 : .5); }); const b = this.ent(a.id) || this.bldAt(a.tx, a.ty); if (b && b.k === 1 && !this.ally(a.a.p, b.p)) this.hit(a.a, b); this.emit('boom', { x: a.tx, y: a.ty }); }
      else { const e = this.ent(a.id); if (e && !e.dead && !e.in) { this.hit(a.a, e); } } }
    for (const b of this.blds) if (!b.dead) this.upBld(b);
    this.units = clean(this.units); this.blds = clean(this.blds); this.proj = clean(this.proj); if (this.tick % 20 === 0) this.res = clean(this.res);
    this.countPop(); if (this.tick % 5 === 0) this.herd();
    for (const p of this.players) if (p.ai && p.alive && !this.over && (this.tick + p.i * 3) % 10 === 0) aiThink(this, p);
    if (this.cfg.mis != null && this.tick % 5 === 0) runMission(this); if (this.tick % 10 === 0) this.check(); if (this.tick % 150 === 1) for (const p of this.players) p.hist.push([this.time, p.vils, p.mil, Math.round(p.st.gath)]);
  }
  bldAt(x, y) { const id = this.occ[floor(y) * this.N + floor(x)]; return id && this.ent(id); }
  separate() {
    for (const u of this.units) { if (u.in || u.dead || u.an === 3 || u.an === 4 || u.an === 5 || u.an === 7 || (u.t === 'vil' && u.o)) continue;
      this.near(u.x, u.y, 1, e => { if (e.id <= u.id || e.an === 3 || e.an === 4 || e.an === 5 || e.an === 7 || (e.t === 'vil' && e.o)) return; let dx = e.x - u.x, dy = e.y - u.y, d2 = dx * dx + dy * dy, R = (u.r + e.r) * .92; if (d2 >= R * R) return; let d = sqrt(d2); if (d < .01) { dx = (u.id % 7 - 3) * .1 + .05; dy = (e.id % 5 - 2) * .1 + .03; d = sqrt(dx * dx + dy * dy); } const push = min(.12, (R - d) * .5), ux = dx / d * push, uy = dy / d * push, a = u.an === 2 ? .35 : 1, b = e.an === 2 ? .35 : 1;
        const tx = u.x - ux * a, ty = u.y - uy * a, sx = e.x + ux * b, sy = e.y + uy * b; if (this.free(floor(tx), floor(ty), u.p)) { u.x = tx; u.y = ty; } if (this.free(floor(sx), floor(sy), e.p)) { e.x = sx; e.y = sy; } }); }
    const N = this.N; for (const u of this.units) { u.x = max(.3, min(N - .3, u.x)); u.y = max(.3, min(N - .3, u.y)); }
  }
  countPop() { for (const p of this.players) { p.pop = 0; p.cap = 0; p.vils = 0; p.mil = 0; } for (const u of this.units) if (u.p >= 0 && u.t !== 'sheep' && !u.dead) { const p = this.players[u.p]; p.pop += UNITS[u.t].pop || 1; if (u.t === 'vil') p.vils++; else if (u.t !== 'monk') p.mil++; } for (const b of this.blds) if (b.done >= 1) { const p = this.players[b.p]; p.cap += BLDS[b.t].pop || 0; const q = b.q[0]; if (q && q.u && q.r < q.m) p.pop += UNITS[q.u].pop || 1; } const M = this.cfg.popCap || 125; for (const p of this.players) { if (this.cfg.tut && p.age > 1) p.cap += 15; p.cap = min(p.cap, M); if (p.vils > p.st.maxv) p.st.maxv = p.vils; } }
  herd() { for (const a of this.units) if (a.t === 'sheep' && !a.dead) { let own = null, bd = 99; this.near(a.x, a.y, 6, e => { if (e.p < 0 || e.t === 'sheep') return; const d = this.dist(a, e); if (e.p === a.p) { bd = -1; own = null; } else if (d < bd && d < 5.5) { bd = d; own = e; } }); if (own && bd > 0 && own.p !== a.p) { if (a.p >= 0) { a.q = []; this.setO(a, null); } const first = a.p < 0; a.p = own.p; if (first) this.emit('sheep', { p: own.p, x: a.x, y: a.y }); } } }
  check() {
    if (this.over) return; const M = this.cfg.mis != null; for (const p of this.players) if (p.alive && !(M && (p.i === 0 || this.cfg.players[p.i].none))) { let ok = false; for (const b of this.blds) if (b.p === p.i && b.t !== 'farm' && !BLDS[b.t].wall && b.t !== 'house') { ok = true; break; } if (!ok) for (const u of this.units) if (u.p === p.i && u.t !== 'sheep') { ok = true; break; } if (!ok) this.defeat(p, 'conquest'); }
    if (M) return; const t = new Set(this.players.filter(p => p.alive).map(p => p.team)); if (t.size <= 1 && this.players.length > 1) this.win(t.size ? [...t][0] : -1, 'conquest');
  }
  defeat(p, why) { if (!p.alive) return; p.alive = false; p.ai = null; p.st.end = this.time; this.emit('defeat', { p: p.i, why }); for (const u of this.units) if (u.p === p.i) this.die(u, -2); for (const b of this.blds.slice()) if (b.p === p.i) this.raze(b, -1); if (this.cfg.mis != null && p.i === 0) this.win(1, 'fail'); else this.check(); }
  win(team, why) { if (this.over) return; this.over = { team, why, time: this.time }; this.emit('over', this.over); }
  hash() { let h = this.R.v | 0; const mix = v => { h = Math.imul(h ^ (v | 0), 16777619); }; for (const u of this.units) { mix(u.id); mix(u.x * 4096); mix(u.y * 4096); mix(u.hp * 64); } for (const b of this.blds) { mix(b.id); mix(b.hp * 16); } for (const p of this.players) for (const r in p.res) mix(p.res[r] * 16); return h >>> 0; }
}
function clean(a) { let k = 0; for (let i = 0; i < a.length; i++) if (!a[i].dead) a[k++] = a[i]; a.length = k; return a; }
