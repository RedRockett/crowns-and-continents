// CROWNS & CONTINENTS server: serves the page, keeps rooms, and is the clock for online matches.
// The server never simulates the game. It collects commands and sends everyone the same list 10 times per second.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { randomBytes, randomInt } from 'node:crypto'; import { WebSocketServer } from 'ws';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public'), PORT = process.env.PORT || 3000;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400); return r.end(); } if (p === '/health') { r.writeHead(200); return r.end('ok'); } if (p === '/online.json') { r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return r.end('{"online":true}'); } if (p === '/') p = '/index.html';
  const f = path.normalize(path.join(ROOT, p)); if (!f.startsWith(ROOT + path.sep)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end('Not found'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': p.startsWith('/lib/') ? 'public, max-age=604800' : 'no-cache' }); r.end(b); });
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16384 }), rooms = new Map();
const CIV = ['eng', 'nor', 'srb', 'byz', 'osm', 'mli', 'ind', 'mon', 'jpn', 'azt'], MAPS = ['hills', 'forest', 'lake', 'steppe', 'desert', 'winter'], MAX = 4, TICK = +process.env.TICK || 100, GRACE = +process.env.GRACE || 20000;
const code = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c; do c = Array.from({ length: 4 }, () => A[randomInt(A.length)]).join(''); while (rooms.has(c)); return c; };
const txt = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n), tx = (w, m) => { if (w && w.readyState === 1) w.send(typeof m === 'string' ? m : JSON.stringify(m)); }, all = (R, m) => { const s = JSON.stringify(m); for (const p of R.slots) if (p && p.ws) tx(p.ws, s); };
const freeColor = R => [0, 1, 2, 3].find(c => !R.slots.some(s => s && s.color === c)) ?? 0;
const pub = R => ({ t: 'room', code: R.code, host: R.slots.findIndex(s => s && s.key === R.host), set: R.set, run: !!R.run, slots: R.slots.map(s => s && { name: s.name, civ: s.civ, team: s.team, color: s.color, ready: s.ready, ai: s.ai, on: s.ai != null || !!s.ws, ping: s.ping }) });
const sync = R => { for (const [i, p] of R.slots.entries()) if (p && p.ws) tx(p.ws, { ...pub(R), you: i }); };
function start(R) {
  const P = []; R.map = []; R.slots.forEach((s, i) => { if (s) { R.map[i] = P.length; P.push({ name: s.name, civ: s.civ === 'rnd' ? CIV[randomInt(CIV.length)] : s.civ, team: s.team, color: s.color, ai: s.ai }); } });
  const cfg = { seed: randomInt(1, 2 ** 30), map: R.set.map === 'rnd' ? MAPS[randomInt(MAPS.length)] : R.set.map, speed: R.set.speed, popCap: R.set.pop, players: P }; R.run = { cfg, n: 0, buf: [], log: [], hash: new Map(), pause: false };
  R.slots.forEach((s, i) => { if (s && s.ws) tx(s.ws, { t: 'start', cfg, you: R.map[i] }); });
  R.t0 = Date.now() + 1500; R.iv = setInterval(() => { const g = R.run; if (!g || g.pause) { R.t0 = Date.now() - (g ? g.n * TICK : 0); return; } let k = 0; while (Date.now() - R.t0 > g.n * TICK && k++ < 5) { g.n++; const c = g.buf; g.buf = []; if (c.length) g.log.push([g.n, c]); all(R, c.length ? { t: 'k', c } : { t: 'k' }); } }, 25);
}
function stop(R) { clearInterval(R.iv); R.run = null; for (const s of R.slots) if (s && s.ai == null) s.ready = false; R.slots = R.slots.map(s => s && (s.ai != null || s.ws) ? s : null); if (!R.slots.some(s => s && s.key === R.host)) R.host = R.slots.find(s => s && s.ws)?.key; sync(R); }
function drop(R, i) { // player lost connection or left
  const s = R.slots[i]; if (!s) return; s.ws = null;
  if (!R.run) { R.slots[i] = null; } else { all(R, { t: 'sys', k: 'left', n: s.name }); clearTimeout(s.to); s.to = setTimeout(() => { if (!s.ws && R.run && !s.out) { s.bot = 1; R.run.buf.push([R.map[i], { c: 'ai', d: 1 }]); } }, GRACE); }
  if (!R.slots.some(x => x && x.ws)) { clearTimeout(R.end); R.end = setTimeout(() => { if (!R.slots.some(x => x && x.ws)) { clearInterval(R.iv); rooms.delete(R.code); } }, R.run ? 120000 : 15000); } else if (R.host === s.key) R.host = R.slots.find(x => x && x.ws).key; sync(R);
}
wss.on('connection', ws => {
  let R = null, me = -1, used = 0, at = Date.now(); ws.alive = 1; ws.on('pong', () => { ws.alive = 1; });
  const attach = (r, i) => { R = r; me = i; clearTimeout(R.end); };
  ws.on('message', d => {
    const now = Date.now(); if (now - at > 1000) { at = now; used = 0; } if (++used > 60) return; let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; const s = R && R.slots[me];
    if (m.t === 'ping') { if (s) s.ping = Math.min(9999, m.p | 0); return tx(ws, { t: 'pong', d: m.d }); }
    if (!R) {
      if (m.t === 'create') { if (rooms.size > 300) return tx(ws, { t: 'err', k: 'full' }); const key = randomBytes(9).toString('hex'); const r = { code: code(), host: key, slots: [null, null, null, null], set: { map: 'hills', speed: 1.5, pop: 125 }, run: null }; r.slots[0] = { name: txt(m.name, 16) || 'Player', key, civ: CIV.includes(m.civ) ? m.civ : 'eng', team: 0, color: 0, ready: false, ai: null, ws }; rooms.set(r.code, r); attach(r, 0); tx(ws, { t: 'key', key, code: r.code }); return sync(r); }
      if (m.t === 'join') { const r = rooms.get(txt(m.code, 4).toUpperCase()); if (!r) return tx(ws, { t: 'err', k: 'nocode' }); let i = m.key ? r.slots.findIndex(x => x && x.key === m.key) : -1;
        if (i >= 0) { const o = r.slots[i]; if (o.ws && o.ws !== ws) { const old = o.ws; o.ws = null; old.silent = 1; old.close(); } o.ws = ws; clearTimeout(o.to); attach(r, i); tx(ws, { t: 'key', key: o.key, code: r.code }); if (r.run) { tx(ws, { t: 'start', cfg: r.run.cfg, you: r.map[i], n: r.run.n, log: r.run.log }); if (o.bot) { o.bot = 0; r.run.buf.push([r.map[i], { c: 'human' }]); } all(r, { t: 'sys', k: 'back', n: o.name }); } return sync(r); }
        if (r.run) return tx(ws, { t: 'err', k: 'running' }); i = r.slots.findIndex(x => !x); if (i < 0) return tx(ws, { t: 'err', k: 'full' }); const key = randomBytes(9).toString('hex'), used = new Set(r.slots.filter(Boolean).map(x => x.team)); r.slots[i] = { name: txt(m.name, 16) || 'Player', key, civ: CIV.includes(m.civ) ? m.civ : 'byz', team: [0, 1, 2, 3].find(t => !used.has(t)) ?? 0, color: freeColor(r), ready: false, ai: null, ws }; attach(r, i); tx(ws, { t: 'key', key, code: r.code }); return sync(r); }
      return;
    }
    if (!s || s.ws !== ws) return; const host = R.host === s.key;
    switch (m.t) {
      case 'c': if (R.run && !s.bot && m.c && typeof m.c === 'object' && typeof m.c.c === 'string' && !['ai', 'human', 'go'].includes(m.c.c) && R.run.buf.length < 400) R.run.buf.push([R.map[me], m.c]); break;
      case 'h': { const g = R.run; if (!g) break; let h = g.hash.get(m.n); if (!h) g.hash.set(m.n, h = new Map()); h.set(me, m.h); if (new Set(h.values()).size > 1 && !g.bad) { g.bad = 1; console.warn('out of sync', R.code, m.n, [...h]); all(R, { t: 'sys', k: 'desync' }); } if (g.hash.size > 50) g.hash.delete(g.hash.keys().next().value); break; }
      case 'chat': { const q = txt(m.m, 160); if (q) for (const p of R.slots) if (p && p.ws && (!m.team || p.team === s.team)) tx(p.ws, { t: 'chat', n: s.name, c: s.color, m: q, team: !!m.team }); break; }
      case 'pingmap': for (const p of R.slots) if (p && p.ws && p.team === s.team) tx(p.ws, { t: 'pingmap', x: +m.x || 0, y: +m.y || 0, c: s.color }); break;
      case 'pause': if (host && R.run) { R.run.pause = !!m.v; all(R, { t: 'pause', v: R.run.pause, n: s.name }); } break;
      case 'leave': ws.close(); break;
      case 'tolobby': if (host && R.run) stop(R); break;
      case 'me': if (R.run) break; if (CIV.includes(m.civ) || m.civ === 'rnd') s.civ = m.civ; if (m.name) s.name = txt(m.name, 16) || s.name; if (m.ready != null) s.ready = !!m.ready; sync(R); break;
      case 'slot': { if (R.run || !(m.i >= 0 && m.i < MAX)) break; const o = R.slots[m.i]; if (o && m.team >= 0 && m.team < 4 && (host || o === s)) o.team = m.team | 0; if (o && m.color >= 0 && m.color < 4 && (host || o === s)) { const b = R.slots.find(x => x && x.color === (m.color | 0)); if (b) b.color = o.color; o.color = m.color | 0; } if (host) { if (m.bot != null && !o) { const t = new Set(R.slots.filter(Boolean).map(x => x.team)); R.slots[m.i] = { name: 'Computer ' + (m.i + 1), key: '-', civ: CIV[randomInt(CIV.length)], team: [0, 1, 2, 3].find(x => !t.has(x)) ?? 1, color: freeColor(R), ready: true, ai: Math.max(0, Math.min(2, m.bot | 0)) }; } else if (o && o.ai != null) { if (m.bot != null) o.ai = Math.max(0, Math.min(2, m.bot | 0)); if (CIV.includes(m.civ)) o.civ = m.civ; if (m.kick) R.slots[m.i] = null; } else if (o && m.kick && o !== s) { tx(o.ws, { t: 'err', k: 'kicked' }); const w = o.ws; R.slots[m.i] = null; w?.close(); } } sync(R); break; }
      case 'set': if (host && !R.run) { if (MAPS.includes(m.map) || m.map === 'rnd') R.set.map = m.map; if ([1, 1.5, 2].includes(m.speed)) R.set.speed = m.speed; if ([75, 125, 175].includes(m.pop)) R.set.pop = m.pop; sync(R); } break;
      case 'start': { if (!host || R.run) break; const P = R.slots.filter(Boolean); if (new Set(P.map(p => p.team)).size < 2) return tx(ws, { t: 'err', k: 'teams' }); if (P.some(p => p !== s && !p.ready)) return tx(ws, { t: 'err', k: 'ready' }); start(R); sync(R); break; }
    }
  });
  ws.on('close', () => { if (R && R.slots[me] && R.slots[me].ws === ws) drop(R, me); });
  ws.on('error', () => {});
});
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = 0; w.ping(); } }, 15000);
server.listen(PORT, () => console.log('Crowns & Continents on http://localhost:' + PORT));
