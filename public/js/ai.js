// Computer players. They use the same commands as people and play by the same rules, except that
// the hard level gathers 20% faster (see gm in sim.js).
// They do know where things are on the map. Runs inside the simulation, so it must stay deterministic.
import { UNITS, BLDS, TECHS, CIVS, resOf } from './aidata.js';

// by level: villagers wanted per age, first attack time (game seconds), army needed for a wave, thinking pace
const LV = [
  { v: [0, 15, 22, 30, 36], first: 1500, army: 8, grow: 4, pace: 3, up: [0, 16, 24, 32] },
  { v: [0, 23, 36, 58, 66], first: 960, army: 12, grow: 6, pace: 1, up: [0, 21, 32, 56] },
  { v: [0, 26, 48, 80, 88], first: 780, army: 18, grow: 10, pace: 1, up: [0, 21, 30, 58] },
];
export function aiInit(d) { return { d, n: 0, mode: 0, wave: 0, t0: 0, size: 0, tgt: 0, last: 0, bell: 0, rx: 0, ry: 0 }; }
const D2 = (a, b, c, d) => (a - c) * (a - c) + (b - d) * (b - d);

export function aiThink(S, p) {
  const a = p.ai, L = LV[a.d]; a.n++; if (a.n % L.pace) return;
  const N = S.N, my = [], bl = {}, all = [], found = []; let enemies = [];
  for (const u of S.units) if (!u.dead) { if (u.p === p.i) my.push(u); else if (u.p >= 0 && !S.ally(u.p, p.i) && u.t !== 'sheep') enemies.push(u); }
  for (const b of S.blds) if (b.p === p.i && !b.dead) { all.push(b); if (b.done >= 1) (bl[b.t] ||= []).push(b); else found.push(b); }
  const vils = my.filter(u => u.t === 'vil'), tc = (bl.tc || [])[0], home = tc || all.find(b => !BLDS[b.t].wall) || my[0]; if (!home) return;
  const hx = home.x + 2, hy = home.y + 2, cnt = t => (bl[t] || []).length, pend = t => found.some(b => b.t === t), any = t => cnt(t) + (pend(t) ? 1 : 0);
  const cmd = c => S.cmd(p.i, c), have = (c, k = 1, rs) => { for (const r in c) if (p.res[r] - ((rs && rs[r]) || 0) < c[r] * k) return false; return true; };
  const working = vils.filter(u => !u.in);

  // ---- danger at home
  const threat = enemies.filter(e => UNITS[e.t].atk && D2(e.x, e.y, hx, hy) < 20 * 20 && e.t !== 'scout' && e.t !== 'vil');
  const army = my.filter(u => UNITS[u.t].cls.includes('mil') && !UNITS[u.t].cls.includes('hero') && u.t !== 'scout' && !u.in), scouts = my.filter(u => u.t === 'scout');
  const near = army.filter(u => D2(u.x, u.y, hx, hy) < 26 * 26);
  if (a.d > 0) { if (!p.bell && threat.length >= 3 && threat.length > near.length * 1.5 && S.time - a.bell > 110 && threat.some(e => D2(e.x, e.y, hx, hy) < 110)) { cmd({ c: 'bell' }); a.bell = S.time; } else if (p.bell && (threat.length < 2 || S.time - a.bell > 40)) cmd({ c: 'bell' }); }

  // ---- a few riders hunting villagers: the villagers gang up on them
  const raid = enemies.filter(e => e.t !== 'vil' && e.t !== 'monk' && !UNITS[e.t].range && D2(e.x, e.y, hx, hy) < 17 * 17 && working.some(v => D2(v.x, v.y, e.x, e.y) < 16));
  if (raid.length && raid.length < 3 && near.length < 2) { const e = raid[0], on = working.filter(v => v.o && v.o.c === 'atk').length; if (on < 5) { const g = working.filter(v => !(v.o && v.o.c === 'atk') && v.hp > 9 && D2(v.x, v.y, e.x, e.y) < 64).sort((u, v) => D2(u.x, u.y, e.x, e.y) - D2(v.x, v.y, e.x, e.y) || u.id - v.id).slice(0, 5 - on); if (g.length) { for (const v of g) v.busy = a.n; cmd({ c: 'act', u: g.map(v => v.id), id: e.id }); } } }

  // ---- age up
  const nextAge = 'age' + (p.age + 1), T = TECHS[nextAge]; let reserve = null, saving = false;
  if (T && !p.pend[nextAge] && tc) { const ready = S.ageReady(p); if (vils.length >= L.up[p.age] && ready) { if (have(T.cost)) cmd({ c: 'tech', b: tc.id, t: nextAge }); else { reserve = T.cost; saving = true; } } }

  // ---- villagers
  const want = Math.min(L.v[p.age], Math.floor((S.cfg.popCap || 125) * .62)); let queued = 0; for (const b of bl.tc || []) for (const q of b.q) if (q.u === 'vil') queued++;
  if (vils.length + queued < want) for (const b of bl.tc || []) if (b.q.filter(q => q.u).length < 1 && (!saving || b.q.length === 0) && p.res.f >= 50) cmd({ c: 'train', b: [b.id], t: 'vil' });
  if (tc && a.d && !p.tech.loom && vils.length >= 14 && have({ g: 50 }) && tc.q.length < 2) cmd({ c: 'tech', b: tc.id, t: 'loom' });

  // ---- places to build
  const pad = (x, y, s, m) => { for (let j = -m; j < s + m; j++) for (let i = -m; i < s + m; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= N || Y >= N) return false; const k = Y * N + X; if (S.occ[k] || S.foot[k] || S.water[k]) return false; } return true; };
  const spot = (t, cx, cy, r0, r1, m) => { const s = BLDS[t].s, o = s / 2; let best = null, bd = 1e9; for (let r = r0; r <= r1; r++) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const x = Math.floor(cx + i - o), y = Math.floor(cy + j - o); if (!S.canPlace(t, x, y, p.i) || (m && !pad(x, y, s, m))) continue; const d = D2(x + o, y + o, cx, cy) + D2(x + o, y + o, hx, hy) * .02; if (d < bd) { bd = d; best = [x, y]; } } if (best) return best; } return null; };
  const builder = (x, y) => { let b = null, bd = 1e9; for (const u of working) { if (u.busy === a.n || (u.o && (u.o.c === 'build' || u.o.c === 'gar'))) continue; let d = D2(u.x, u.y, x, y); if (u.o && u.o.rt === 'farm') d += 60; if (u.c > 5) d += 20; if (d < bd) { bd = d; b = u; } } return b; };
  const put = (t, at, n = 1) => { if (!at || S.whyBld(p, t) || found.length > 3) return false; const us = []; for (let i = 0; i < n; i++) { const u = builder(at[0], at[1]); if (u) { u.busy = a.n; us.push(u.id); } } if (!us.length) return false; cmd({ c: 'build', u: us, t, x: at[0], y: at[1] }); return true; };
  // abandoned foundations
  for (const b of found) if (!working.some(u => u.o && u.o.c === 'build' && u.o.id === b.id)) { const u = builder(b.x, b.y); if (u) { u.busy = a.n; cmd({ c: 'act', u: [u.id], id: b.id }); } }
  // houses first
  const prod = 2 + cnt('barracks') + cnt('range') + cnt('stable') + cnt('tc') * 2 + cnt('castle');
  let houses = 0; for (const b of found) if (b.t === 'house') houses++;
  if (p.cap < (S.cfg.popCap || 125) && p.cap + houses * 5 - p.pop < prod && houses < (p.age > 2 ? 2 : 1)) put('house', spot('house', hx, hy, 6, 16, 1));

  // ---- where are resources
  const tcs = (bl.tc || []).length ? bl.tc : [home];
  const srch = (rt, maxd) => { let b = null, bd = maxd * maxd; for (const r of S.res) if (r.t === rt && !r.dead) { const d = D2(r.x, r.y, hx, hy); if (d < bd && S.reachable(r.x, r.y)) { let dense = 1; if (rt === 'tree') { dense = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = (r.y + j) * N + r.x + i; if (r.y + j > 0 && r.y + j < N && r.x + i > 0 && r.x + i < N && S.occ[k]) dense++; } dense = dense >= 7 ? 1 : 0; } if (dense) { bd = d; b = r; } } } return b; };
  const dropNear = (x, y, c, R) => all.some(b => BLDS[b.t].drop && BLDS[b.t].drop.includes(c) && Math.max(Math.abs(b.x + b.s / 2 - x - .5), Math.abs(b.y + b.s / 2 - y - .5)) < R);
  const jobs = { f: 0, w: 0, g: 0, s: 0 }, kind = {}; const idle = [];
  for (const u of working) { if (u.busy === a.n) continue; if (!u.o) idle.push(u); else if (u.o.c === 'gather') { jobs[resOf(u.o.rt)]++; kind[u.o.rt] = (kind[u.o.rt] || 0) + 1; } }
  const campFor = (t, rt, c, maxd) => { const r = srch(rt, maxd); if (!r || dropNear(r.x, r.y, c, 5.5)) return; put(t, spot(t, r.x + .5, r.y + .5, 1, 5, 0), 1); };
  if (!pend('lumber') && p.res.w >= 100 && S.tick % 50 < 10 * L.pace) { const live = (bl.lumber || []).filter(b => S.findRes(working[0] || home, 'tree', b.x + 1, b.y + 1, 7)).length; if (vils.length > 7 && (live === 0 || jobs.w > live * 11)) { // forest edge without a camp
      let b = null, bd = 45 * 45; for (const r of S.res) if (r.t === 'tree' && !r.dead) { const d = D2(r.x, r.y, hx, hy); if (d < bd && d > 20 && !dropNear(r.x, r.y, 'w', 7) && S.reachable(r.x, r.y)) { let n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = r.x + i, Y = r.y + j; if (X > 0 && Y > 0 && X < N && Y < N && S.occ[Y * N + X]) n++; } if (n >= 7) { bd = d; b = r; } } } if (b) put('lumber', spot('lumber', b.x + .5, b.y + .5, 1, 5, 0)); } }
  if (!pend('mill') && vils.length > 9 && S.tick % 50 < 10 * L.pace) { const r = srch('berry', 24); if (r && !dropNear(r.x, r.y, 'f', 5)) campFor('mill', 'berry', 'f', 24); else if (!cnt('mill')) put('mill', spot('mill', hx, hy, 6, 12, 1)); }
  if (!pend('mining') && p.age > 1 && S.tick % 50 < 10 * L.pace) { const r = srch('gold', 40); if (r && !dropNear(r.x, r.y, 'g', 6)) campFor('mining', 'gold', 'g', 40); else if (p.age > 2) { const s = srch('stone', 40); if (s && !dropNear(s.x, s.y, 's', 6)) campFor('mining', 'stone', 's', 40); } }

  // ---- sheep to the town center, scout explores
  const sheep = my.filter(u => u.t === 'sheep'); for (const s of sheep) if (tc && !s.o && D2(s.x, s.y, hx, hy) > 20) cmd({ c: 'act', u: [s.id], id: tc.id });
  for (const s of scouts) if (s.st) cmd({ c: 'stance', u: [s.id], v: 0 }); // explore, don't pick fights
  for (const s of scouts) if (!s.o && a.n % 3 === 0) { let g = null, bd = 34 * 34; for (const u of S.units) if (u.t === 'sheep' && u.p < 0) { const d = D2(u.x, u.y, hx, hy); if (d < bd) { bd = d; g = u; } } if (g) cmd({ c: 'move', u: [s.id], x: g.x, y: g.y }); else if (S.time < 600) { const f = S.freeNear(4 + S.rnd() * (N - 8), 4 + S.rnd() * (N - 8), 6, p.i); if (f) cmd({ c: 'move', u: [s.id], x: f[0], y: f[1] }); } }

  // ---- what to gather
  let W = [null, { f: .66, w: .34, g: 0, s: 0 }, { f: .47, w: .33, g: .2, s: 0 }, { f: .47, w: .24, g: .21, s: .08 }, { f: .47, w: .2, g: .26, s: .07 }][p.age]; W = { ...W };
  if (vils.length < 10) W.f = 1.5; if (p.age === 1 && vils.length > 16) W.g = .05;
  let lack = 0; for (const t of p.age === 2 ? ['range', 'smith', 'stable'] : p.age === 3 ? ['siege', 'market'] : p.age === 1 ? ['barracks'] : []) if (!any(t)) lack = 1;
  for (const r in W) { const v = p.res[r]; if (v > 900) W[r] *= .25; else if (v > 500 && r !== 'f') W[r] *= .6; }
  if (saving) for (const r in reserve) if (p.res[r] < reserve[r]) W[r] = (W[r] + .1) * 1.8;
  if (p.res.w < 80) W.w += .12;
  const sum = W.f + W.w + W.g + W.s, tot = jobs.f + jobs.w + jobs.g + jobs.s + idle.length; for (const r in W) W[r] = W[r] / sum * tot;
  const campOf = t => (bl[t] || []);
  const give = (u, r) => {
    let e = null;
    if (r === 'f') {
      if ((kind.carcass || 0) < 8) e = S.findRes(u, 'carcass', hx, hy, 9) || (kind.carcass || 0) < 7 && S.findRes(u, 'carcass', hx, hy, 24);
      if (!e && (kind.berry || 0) < 6) for (const m of campOf('mill')) { e = S.findRes(u, 'berry', m.x + 1, m.y + 1, 7); if (e) break; }
      if (!e) e = S.findRes(u, 'farm', hx, hy, 40);
      if (!e && a.d && vils.length > 12 && vils.length < 32) { const near = idle.length + (kind.carcass || 0); if (near > 3) for (const x of S.units) if (x.t === 'boar' && !x.dead && D2(x.x, x.y, hx, hy) < 400) { const g = working.filter(v => v.hp > 20 && (!v.o || v.o.rt === 'carcass' || v.o.rt === 'berry')).slice(0, 7); if (g.length > 5) { for (const v of g) v.busy = a.n; cmd({ c: 'act', u: g.map(v => v.id), id: x.id }); kind.carcass = (kind.carcass || 0) + 7; return true; } } }
      if (!e && cnt('mill') && p.res.w >= 60 + (lack && cnt('farm') > 7 ? 180 : 0) && found.filter(b => b.t === 'farm').length < 3) { let at = null; for (const b of [...tcs, ...campOf('mill')]) { at = spot('farm', b.x + b.s / 2, b.y + b.s / 2, 2, b.t === 'tc' ? 6 : 5, 0); if (at) break; } if (!at) at = spot('farm', hx, hy, 6, 14, 0); if (at && !S.whyBld(p, 'farm')) { u.busy = a.n; cmd({ c: 'build', u: [u.id], t: 'farm', x: at[0], y: at[1] }); return true; } }
    } else if (r === 'w') { let bd = 1e9; for (const b of campOf('lumber')) { const q = S.findRes(u, 'tree', b.x + 1, b.y + 1, 8); if (q) { const d = D2(u.x, u.y, q.x, q.y); if (d < bd) { bd = d; e = q; } } } if (!e) e = S.findRes(u, 'tree', hx, hy, 24); }
    else { const t = r === 'g' ? 'gold' : 'stone'; for (const b of campOf('mining')) { e = S.findRes(u, t, b.x + 1, b.y + 1, 9); if (e) break; } }
    if (!e) return false; u.busy = a.n; cmd({ c: 'act', u: [u.id], id: e.id }); kind[e.t] = (kind[e.t] || 0) + 1; return true;
  };
  const short = () => Object.keys(W).sort((x, y) => (W[y] - jobs[y]) - (W[x] - jobs[x]));
  for (const u of idle) { if (u.busy === a.n) continue; for (const r of short()) if (give(u, r)) { jobs[r]++; break; } }
  if (a.n % 6 === 0) for (let m = 0; m < (tot > 30 ? 3 : 2); m++) { const o = short(), lo = o[0], hi = o[3]; if (W[lo] - jobs[lo] > 1.5 && jobs[hi] - W[hi] > 1.5) { const u = working.find(v => v.busy !== a.n && v.o && v.o.c === 'gather' && resOf(v.o.rt) === hi && v.c < 3); if (u && give(u, lo)) { jobs[lo]++; jobs[hi]--; } } }

  // ---- buildings by age
  const base = { barracks: 1 }, big = a.d === 2; if (p.age >= 2) { base.range = 1; base.smith = 1; if (a.d) base.stable = 1; } if (p.age >= 3) { base.siege = 1; base.monastery = a.d ? 1 : 0; base.market = 1; if (a.d) { base.range = 2; base.stable = 2; base.barracks = 2; } if (big) base.tc = 2; } if (p.age >= 4 && a.d) { base.stable = 3; base.barracks = 3; }
  if (!saving || p.res.w > 300) for (const t in base) if (any(t) < base[t] && !pend(t) && vils.length >= (p.age === 1 ? 16 : 20) && !S.whyBld(p, t) && found.length < 3) { const q = t === 'tc' ? spot('tc', hx + (N / 2 - hx) * .35, hy + (N / 2 - hy) * .35, 0, 12, 1) : spot(t, hx + (N / 2 - hx) * .12, hy + (N / 2 - hy) * .12, 6, 18, 1); if (put(t, q, t === 'tc' ? 3 : 2)) break; }
  if (p.age >= 3 && any('castle') < (big ? 2 : 1) && !S.whyBld(p, 'castle')) put('castle', spot('castle', hx + (N / 2 - hx) * .3, hy + (N / 2 - hy) * .3, 0, 14, 1), 5);
  if (p.age >= 2 && a.d && any('tower') < p.age - 1 && p.res.s > (p.age > 2 && !any('castle') ? 800 : 160) && !pend('tower')) { const m = (bl.mining || bl.lumber || [home])[0]; put('tower', spot('tower', m.x + 1, m.y + 1, 2, 5, 1), 1); }
  if (p.age === 4 && big && !any('wonder') && S.time > 2700 && have(BLDS.wonder.cost, 1.1)) put('wonder', spot('wonder', hx, hy, 6, 20, 1), 8);

  // ---- technologies
  if (a.n % 4 === 0) for (const k in TECHS) { const t = TECHS[k]; if (t.up || k === 'loom' || S.whyTech(p, k)) continue; if (p.age === 1 || (t.at === 'mining' && !jobs.g)) continue; if (['archer', 'skirm', 'sword', 'scout', 'knight', 'spear'].includes(t.to) && army.filter(u => u.t === t.to).length < 4) continue; if (k === 'elite' && army.length < 15) continue; const b = (bl[t.at] || []).find(x => x.q.length < 1); if (b && have(t.cost, t.at === 'tc' ? 1.1 : 1.2, reserve)) { cmd({ c: 'tech', b: b.id, t: k }); break; } }
  // ---- market
  if (cnt('market') && a.n % 5 === 0) { for (const r of ['f', 'w', 's']) if (p.res[r] > (r === 's' ? 900 : 1100) && p.res.g < 800) cmd({ c: 'sell', r }); if (p.res.g > 450 + (saving ? 400 : 0)) for (const r of ['f', 'w']) if (p.res[r] < 200) cmd({ c: 'buy', r }); }

  // ---- army
  let ec = 1, ea = 1, ei = 1; for (const e of enemies) { const c = UNITS[e.t].cls; if (c.includes('cav')) ec++; else if (c.includes('arc') || e.t === 'janjicar') ea++; else if (c.includes('inf')) ei++; } const es = ec + ea + ei;
  const uu = CIVS[p.civ].uu, w = { sword: 1 + ei / es, spear: .5 + 4 * ec / es, archer: 1.6 + 1.5 * ei / es, skirm: .3 + 3.5 * ea / es, knight: 3 + 1.5 * ea / es, [uu]: 3.5, ram: army.filter(u => u.t === 'ram').length < 3 + p.age ? 2.5 : 0, mang: .6, treb: army.filter(u => u.t === 'treb').length < 3 ? 2 : 0 };
  const arcs = army.filter(u => UNITS[u.t].rng).length; if (arcs > 5 && arcs > army.length * .45) { w.archer *= .25; w.skirm *= .4; if (UNITS[uu].rng) w[uu] *= .4; } if (p.age > 2 && a.d && !cnt('siege')) w.archer *= .6;
  const armyCap = (S.cfg.popCap || 125) - want, need = p.age === 1 ? 0 : p.age === 2 ? (a.d ? 10 : 5) : 99;
  if (p.age > 1 && army.length < armyCap && !(saving && army.length >= need)) for (const t of ['barracks', 'range', 'stable', 'siege', 'castle']) for (const b of bl[t] || []) { if (b.q.length > (big ? 1 : 0)) continue; let k = null, kv = 0; for (const x in w) if (UNITS[x].at === t && w[x] && !S.whyUnit(p, x)) { const v = w[x] * (.6 + S.rnd()); if (v > kv) { kv = v; k = x; } } if (k && (kv > .8 || p.res.f > 600) && have(S.ust(p, k).cost, 1, saving && army.length > 5 ? reserve : null)) cmd({ c: 'train', b: [b.id], t: k }); }
  a.rx = hx + (N / 2 - hx) * .28; a.ry = hy + (N / 2 - hy) * .28; const rp = S.freeNear(a.rx, a.ry, 8, p.i) || [hx, hy + 4];
  if (a.n % 7 === 0) for (const t of ['barracks', 'range', 'stable', 'siege', 'castle']) for (const b of bl[t] || []) if (!b.rally || D2(b.rally.x, b.rally.y, rp[0], rp[1]) > 9) cmd({ c: 'rally', b: [b.id], x: rp[0], y: rp[1] });
  // monks fetch relics
  if (cnt('monastery')) { const monks = my.filter(u => u.t === 'monk'); if (monks.length < (big ? 3 : 1) && have({ g: 100 }, 1.5, reserve) && !bl.monastery[0].q.length) cmd({ c: 'train', b: [bl.monastery[0].id], t: 'monk' }); for (const m of monks) if (!m.o) { let r = null, bd = 50 * 50; for (const x of S.res) if (x.t === 'relic' && !x.dead) { const d = D2(x.x, x.y, hx, hy); if (d < bd) { bd = d; r = x; } } if (m.rel) cmd({ c: 'act', u: [m.id], id: bl.monastery[0].id }); else if (r) cmd({ c: 'act', u: [m.id], id: r.id }); } }

  const ids = l => l.map(u => u.id);
  if (threat.length && near.length) { const e = threat[0], free = near.filter(u => !u.o || u.o.c === 'move'); if (free.length && near.length * 1.6 >= threat.length) cmd({ c: 'amove', u: ids(free), x: e.x, y: e.y }); }
  const size = L.army + Math.min(a.wave, 6) * L.grow;
  if (a.mode === 0) {
    if (S.time > L.first && (army.length >= size || p.pop >= p.cap - 3 && p.cap >= (S.cfg.popCap || 125) && army.length > 15) && !threat.length) { a.mode = 1; a.wave++; a.t0 = S.time; a.size = army.length; a.tgt = 0; a.last = 0; }
    else if (a.n % 5 === 0) { const far = army.filter(u => !u.o && D2(u.x, u.y, rp[0], rp[1]) > 90); if (far.length) cmd({ c: 'amove', u: ids(far), x: rp[0], y: rp[1] }); }
  }
  if (a.mode === 1) {
    let t = a.tgt && S.ent(a.tgt); if (!t || t.dead) { // nearest enemy building that matters
      let ax = 0, ay = 0; for (const u of army) { ax += u.x; ay += u.y; } ax /= army.length || 1; ay /= army.length || 1; let bd = 1e9; t = null; for (const b of S.blds) if (!b.dead && !S.ally(b.p, p.i) && !BLDS[b.t].wall && b.t !== 'farm') { const d = Math.sqrt(D2(b.x, b.y, ax, ay)) + (b.t === 'house' ? 12 : 0) + (b.t === 'castle' ? 10 : 0); if (d < bd) { bd = d; t = b; } } if (!t) t = enemies[0]; a.tgt = t ? t.id : 0; a.last = 0; }
    if (!t || army.length < Math.max(3, a.size * (big ? .45 : .3))) { a.mode = 0; if (army.length) cmd({ c: 'move', u: ids(army), x: rp[0], y: rp[1] }); }
    else if (!a.last || S.time - a.last > 9) { const go = army.filter(u => !u.o || (!a.last && u.o.c !== 'atk')); if (go.length) { const sg = go.filter(u => u.t === 'ram' || u.t === 'treb'), ot = go.filter(u => u.t !== 'ram' && u.t !== 'treb'), x = t.x + (t.s || 0) / 2, y = t.y + (t.s || 0) / 2; if (sg.length && t.k === 1) cmd({ c: 'act', u: ids(sg), id: t.id }); if (ot.length) { const atB = ot.filter(u => t.k === 1 && S.dist(u, t) < 3), mv = ot.filter(u => !atB.includes(u)); if (atB.length) cmd({ c: 'act', u: ids(atB), id: t.id }); if (mv.length) cmd({ c: 'amove', u: ids(mv), x, y }); } } a.last = S.time; }
  }
}
