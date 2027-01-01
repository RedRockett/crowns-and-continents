// Plays full computer-vs-computer matches without graphics. Run: npm test
import { Sim } from '../public/js/sim.js';
const arg = process.argv.slice(2), verbose = arg.includes('-v'), T = +(arg.find(a => a.startsWith('t='))?.slice(2) || 60) * 60;
const one = (seed, map, pl, log) => { const mk = () => new Sim({ seed, map, speed: 2, popCap: 125, players: pl.map((p, i) => ({ name: 'P' + i, ...p })) }); const S = mk(); const t0 = performance.now(); let worst = 0;
  while (!S.over && S.time < T) { const a = performance.now(); S.step1(); const d = performance.now() - a; if (d > worst) worst = d; if (log && S.tick % 600 === 0) console.log((S.time / 60).toFixed(0) + 'm', S.players.map(p => `${p.civ} A${p.age} v${p.vils} m${p.mil} ${p.pop}/${p.cap} f${p.res.f | 0} w${p.res.w | 0} g${p.res.g | 0} s${p.res.s | 0} idle${S.units.filter(u => u.p === p.i && u.t === 'vil' && !u.o).length} farm${S.blds.filter(b => b.p === p.i && b.t === 'farm').length} w${p.ai?.wave}`).join(' | ')); S.ev.length = 0; }
  console.log(`seed ${seed} ${map}: ${S.over ? 'team ' + S.over.team + ' wins by ' + S.over.why : 'no winner'} at ${(S.time / 60).toFixed(1)} min | ages ${S.players.map(p => p.st.ageT.slice(2).map(x => (x / 60).toFixed(1)).join('/')).join('  ')} | avg ${((performance.now() - t0) / S.tick).toFixed(2)} ms, worst ${worst.toFixed(0)} ms | hash ${S.hash()}`); return S.hash(); };
const P = (civ, team, ai) => ({ civ, team, ai });
if (verbose) one(+arg[0] || 7, arg[1] || 'hills', [P('srb', 0, 2), P('mon', 1, 1)], true);
else {
  const a = one(1, 'hills', [P('srb', 0, 2), P('byz', 1, 1)]), b = one(1, 'hills', [P('srb', 0, 2), P('byz', 1, 1)]);
  console.log(a === b ? 'same match twice: identical' : 'ERROR: NOT DETERMINISTIC'); if (a !== b) process.exitCode = 1;
  one(2, 'forest', [P('mon', 0, 1), P('osm', 1, 1)]); one(3, 'lake', [P('osm', 0, 2), P('byz', 1, 2)]); one(4, 'steppe', [P('mon', 0, 1), P('srb', 1, 0)]);
  one(5, 'hills', [P('srb', 0, 1), P('byz', 0, 1), P('mon', 1, 1), P('osm', 1, 1)]);
}
