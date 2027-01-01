// Random map generator. Runs the same on every computer from the same seed.
// Only + - * / and sqrt are used here and in sim.js: sin/cos can differ between browsers.
export function rng(seed) { // mulberry32, state in s.v
  const s = { v: seed | 0 };
  s.next = () => { s.v = (s.v + 0x6D2B79F5) | 0; let t = Math.imul(s.v ^ (s.v >>> 15), 1 | s.v); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return s;
}
const c1 = Math.sqrt(2 + Math.sqrt(2)) / 2, s1 = Math.sqrt(2 - Math.sqrt(2)) / 2, q = Math.sqrt(.5);
const sq = v => v * v;
export const DIR = [[1, 0], [c1, s1], [q, q], [s1, c1], [0, 1], [-s1, c1], [-q, q], [-c1, s1], [-1, 0], [-c1, -s1], [-q, -q], [-s1, -c1], [0, -1], [s1, -c1], [q, -q], [c1, -s1]];

export function makeMap(cfg) {
  const R = rng(cfg.seed), rnd = R.next, n = cfg.players.length;
  const N = n <= 2 ? 88 : 112, kind = cfg.map;
  const H = new Float32Array((N + 1) * (N + 1)), water = new Uint8Array(N * N), used = new Uint8Array(N * N);
  const out = { N, H, water, res: [], animals: [], starts: [], relics: [] };
  const inb = (x, y) => x >= 1 && y >= 1 && x < N - 1 && y < N - 1;
  // value noise
  const G = 24, lat = new Float32Array(G * G); for (let i = 0; i < G * G; i++) lat[i] = rnd();
  const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), g = (a, b) => lat[((b % G + G) % G) * G + ((a % G + G) % G)]; return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v; };

  // start positions: corners, allies next to each other
  const lo = Math.round(N * .21), hi = N - lo, cor = [[lo, lo], [hi, lo], [hi, hi], [lo, hi]], rot = Math.floor(rnd() * 4);
  const pick = n === 2 ? [0, 2] : n === 1 ? [0] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3];
  const order = cfg.players.map((p, i) => i).sort((a, b) => cfg.players[a].team - cfg.players[b].team || a - b);
  order.forEach((pi, k) => { const c = cor[(pick[k] + rot) % 4]; out.starts[pi] = [Math.round(c[0] + (rnd() - .5) * 4), Math.round(c[1] + (rnd() - .5) * 4)]; });
  const dStart = (x, y) => { let m = 1e9; for (const s of out.starts) { const d = Math.sqrt(sq(x - s[0]) + sq(y - s[1])); if (d < m) m = d; } return m; };
  const C = N / 2, dC = (x, y) => Math.sqrt((x - C) * (x - C) + (y - C) * (y - C));

  // water
  const wr = kind === 'lake' ? N * .17 : 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let w = 0;
    if (wr) w = dC(x + .5, y + .5) < wr + (noise(x / 7, y / 7) - .5) * 9;
    else if (kind !== 'steppe') w = noise(x / 9 + 40, y / 9 + 17) > (kind === 'desert' ? .83 : .86) && dStart(x, y) > 22;
    if (w) { water[y * N + x] = 1; used[y * N + x] = 1; }
  }
  // hills
  const hill = { hills: 3.4, forest: 2.6, lake: 2.2, steppe: .5, desert: 2.4, winter: 3.2 }[kind];
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) {
    let h = (noise(x / 11 + 3, y / 11 + 9) - .52) * 2; h = h > 0 ? h * h * (3 - 2 * (h < 1 ? h : 1)) * hill : 0;
    let k = (dStart(x, y) - 13) / 9; k = k < 0 ? 0 : k > 1 ? 1 : k; h *= k;
    let nw = 0; for (let j = -3; j <= 2; j++) for (let i = -3; i <= 2; i++) { const a = x + i, b = y + j; if (a >= 0 && b >= 0 && a < N && b < N && water[b * N + a]) { const d = Math.max(Math.abs(i + .5), Math.abs(j + .5)); const f = d < 1 ? 1 : d < 2 ? .7 : .35; if (f > nw) nw = f; } }
    H[y * (N + 1) + x] = h * (1 - nw);
  }
  const free = (x, y) => inb(x, y) && !used[y * N + x];
  const put = (t, x, y, amt, v) => { used[y * N + x] = 1; out.res.push({ t, x, y, amt, v: v || 0 }); };
  const blob = (t, cx, cy, count, amt) => { // compact cluster
    const open = [[cx, cy]]; let c = 0, guard = 0;
    while (c < count && guard++ < 900) { const i = Math.floor(rnd() * Math.min(open.length, t === 'tree' ? 14 : 4)), p = open[i]; if (!p) break; open.splice(i, 1); if (!free(p[0], p[1])) continue; put(t, p[0], p[1], amt, Math.floor(rnd() * 3)); c++; for (const d of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (free(p[0] + d[0], p[1] + d[1])) open.push([p[0] + d[0], p[1] + d[1]]); }
    return c;
  };
  const clear = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!free(x + i, y + j)) return false; return true; };
  // keep town centers free
  for (const s of out.starts) for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) used[(s[1] + j) * N + s[0] + i] = 1;

  // the same set of resources for everyone, at the same distances, in shuffled directions
  const tr = kind === 'steppe' ? .7 : kind === 'desert' ? .85 : 1;
  const SET = [['berry', 9, 1, 6, 125], ['gold', 11, 1, 7, 800], ['stone', 13, 1, 5, 350], ['tree', 14, 3, Math.round(46 * tr), 100], ['tree', 15, 3, Math.round(46 * tr), 100], ['tree', 17, 3, Math.round(46 * tr), 100], ['gold', 20, 1, 4, 800], ['stone', 21, 1, 4, 350], ['boar', 13, 0], ['boar', 15, 0], ['deer', 18, 0]];
  for (const s of out.starts) {
    const taken = [];
    const place = (d, r, near) => { // pick direction far from what is already there
      for (let k = 0; k < 90; k++) {
        const a = Math.floor(rnd() * 16), dd = d + Math.floor(k / 12) * (near ? .5 : 1) * (k & 1 ? 1 : -.4), x = Math.round(s[0] + DIR[a][0] * dd), y = Math.round(s[1] + DIR[a][1] * dd);
        if (k < 60 && taken.some(t => t[2] < d + 6 && sq(t[0] - x) + sq(t[1] - y) < 42)) continue;
        if (clear(x, y, r)) { taken.push([x, y, d]); return [x, y]; }
      } return null;
    };
    for (const [t, d, r, c, amt] of SET) {
      const p = place(d, r, d < 14); if (!p) continue;
      if (t === 'boar') out.animals.push({ t, x: p[0] + .5, y: p[1] + .5 });
      else if (t === 'deer') for (let i = 0; i < 4; i++) out.animals.push({ t, x: p[0] + .5 + (i & 1) * 1.3, y: p[1] + .5 + (i >> 1) * 1.2 });
      else blob(t, p[0], p[1], c, amt);
    }
    for (let i = 0; i < 4; i++) { const a = DIR[Math.floor(rnd() * 16)], x = Math.round(s[0] + a[0] * 7), y = Math.round(s[1] + a[1] * 7); if (free(x, y)) put('tree', x, y, 100, i % 3); }
    for (let i = 0; i < 4; i++) out.animals.push({ t: 'sheep', x: s[0] + 3.4 + (i & 1) * .9, y: s[1] - 2 + (i >> 1) * .9 + i * .3 });
    for (let g = 0; g < 2; g++) { const p = place(12 + g * 4, 0); if (p) for (let i = 0; i < 2; i++) out.animals.push({ t: 'sheep', x: p[0] + .3 + i * .7, y: p[1] + .5 }); }
  }
  // neutral middle: gold, stone, relics
  const far = (min, f) => { for (let k = 0; k < 200; k++) { const x = 4 + Math.floor(rnd() * (N - 8)), y = 4 + Math.floor(rnd() * (N - 8)); if (dStart(x, y) > min && clear(x, y, 1) && (!f || f(x, y))) return [x, y]; } return null; };
  for (let i = 0; i < n + 2; i++) { const p = far(25); if (p) blob('gold', p[0], p[1], 4, 800); }
  for (let i = 0; i < n + 1; i++) { const p = far(24); if (p) blob('stone', p[0], p[1], 4, 350); }
  for (let i = 0; i < n + 1; i++) { const p = far(22); if (p) { out.relics.push([p[0] + .5, p[1] + .5]); for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) used[(p[1] + j) * N + p[0] + k] = 1; } }
  for (let i = 0; i < n; i++) { const p = far(24); if (p) for (let j = 0; j < 3; j++) out.animals.push({ t: 'deer', x: p[0] + .5 + j, y: p[1] + .5 + (j & 1) }); }
  // forests
  if (kind === 'forest') {
    // dense forest everywhere except bases and winding passes
    const road = new Uint8Array(N * N), carve = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && inb(x + i, y + j)) road[(y + j) * N + x + i] = 1; };
    const line = (a, b, r) => { let L = Math.ceil(Math.sqrt(sq(a[0] - b[0]) + sq(a[1] - b[1]))); for (let i = 0; i <= L; i++) { const t = i / L, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, w = t * (1 - t) * 4; carve(Math.round(x + (noise(x / 9, y / 9) - .5) * 16 * w), Math.round(y + (noise(y / 9 + 7, x / 9) - .5) * 16 * w), r); } };
    for (const s of out.starts) { line(s, [C, C], 3); }
    if (n > 2) for (let i = 0; i < 4; i++) { const a = cor[i], b = cor[(i + 1) % 4]; line(a, b, 2); } else { const a = out.starts[0], b = out.starts[1]; line(a, [a[0], b[1]], 2); line([a[0], b[1]], b, 2); line(a, [b[0], a[1]], 2); line([b[0], a[1]], b, 2); }
    carve(Math.round(C), Math.round(C), 7);
    for (const r of out.res) if (r.t !== 'tree') carve(r.x, r.y, 2); for (const r of out.relics) { carve(Math.round(r[0]), Math.round(r[1]), 2); line([r[0], r[1]], [C, C], 1); } for (const a of out.animals) carve(Math.floor(a.x), Math.floor(a.y), 2);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (free(x, y) && !road[y * N + x] && dStart(x, y) > 17 + noise(x / 4, y / 4) * 3) put('tree', x, y, 100, Math.floor(rnd() * 3));
  } else {
    const k = { hills: 17, lake: 14, steppe: 7, desert: 10, winter: 19 }[kind] * (N / 88);
    for (let i = 0; i < k; i++) { const p = far(21); if (p) blob('tree', p[0], p[1], 20 + Math.floor(rnd() * 45), 100); }
    for (let i = 0; i < 40; i++) { const p = far(10); if (p) put('tree', p[0], p[1], 100, i % 3); }
  }
  out.rngState = R.v;
  return out;
}
