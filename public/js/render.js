// Draws the match. Reads the simulation, never changes it.
import * as THREE from '../lib/three.module.min.js';
import * as M from './models.js';
import { UNITS, BLDS, COLORS, CIVS } from './data.js';

export const HS = .8; // height scale
const TH = { // ground colors per map: grass, grass 2, dry, dirt, sand
  hills: ['#6f9a3c', '#587f31', '#9aa84a', '#937048', '#c9b27a'], forest: ['#55803a', '#41682f', '#7c8f43', '#7b6040', '#b3a06e'],
  lake: ['#7ba446', '#63893a', '#b2b257', '#a07e50', '#dcc88c'], steppe: ['#a9ae4a', '#8c9a3c', '#d3b955', '#a47c48', '#d8c27e'],
  desert: ['#dcb876', '#cfa662', '#e8cc92', '#b98a54', '#a8b060'], winter: ['#e6edf3', '#d3dee8', '#c9d0c4', '#a8a199', '#c3d3de'] };
const STAT = ['t0', 't1', 't2', 't3', 't4', 'r_gold', 'r_stone', 'r_berry', 'd0', 'd1', 'd2'];
const KR = [new THREE.Vector3(1, 0, -1).normalize()];

const VPARS = `attribute float tm,aL,mt;attribute vec3 aP;attribute vec4 iA,iT;uniform float uTime,uN;uniform sampler2D uH;varying vec2 vW;varying vec3 vT,vL;varying vec4 vI;varying float vMt;varying vec3 vNl;
float gA;vec3 gP;
vec3 rotX(vec3 p,float a){float s=sin(a),c=cos(a);return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
vec3 rotZ(vec3 p,float a){float s=sin(a),c=cos(a);return vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z);}
float limbA(){float m=iA.x,p=iA.y,L=aL;if(L<.5)return 0.;
 if(m<.5){return L>2.5&&L<4.5?sin(uTime*1.6+iA.z)*.05-.08:(L>7.5&&L<8.5?iA.w:0.);}
 if(m<1.5){float s=sin(p);if(L<1.5)return s*.75;if(L<2.5)return -s*.75;if(L<3.5)return -s*.35-.25;if(L<4.5)return s*.45-.1;if(L<5.5)return s*.7;if(L<6.5)return -s*.7;return L<8.5?iA.w:0.;}
 if(m<2.5){return L>2.5&&L<3.5?-.75-1.75*smoothstep(.3,.95,p):(L>3.5&&L<4.5?-.5:0.);}
 if(m<3.5){return L>2.5&&L<4.5?-.7-1.5*abs(sin(p)):0.;}
 if(m<4.5){return L>2.5&&L<4.5?-.75-.45*sin(p):0.;}
 if(m<5.5){return L>2.5&&L<4.5?-2.3-.25*sin(uTime*3.):0.;}
 if(m<6.5){return L>2.5&&L<4.5?-1.5:0.;}
 if(m<7.5){return L>7.5&&L<8.5?iA.w:0.;} return 0.;}
`;
const VPOS = `gA=limbA();if(gA!=0.)transformed=rotX(transformed-aP,gA)+aP;
if(aL>8.5&&aL<9.5)transformed.z+=iA.x>1.5?-.35*smoothstep(.2,.9,iA.y):0.;
if(aL>9.5&&aL<10.5)transformed=rotZ(transformed-aP,uTime*.7+iA.z)+aP;
if(aL>10.5&&aL<11.5)transformed.y*=iA.y;
if(iA.x>1.5&&iA.x<2.5&&aL<.5)transformed.z+=.06*(1.-smoothstep(0.,.3,iA.y));
if(iA.x>7.5&&iA.x<8.5){float k=position.y*.035;transformed.x+=sin(uTime*1.3+iA.z)*k;transformed.z+=cos(uTime*1.1+iA.z)*k;}
vec4 wq=instanceMatrix*vec4(transformed,1.);if(iA.x>8.5)transformed.y+=texture2D(uH,(wq.xz+.5)/(uN+1.)).r-instanceMatrix[3].y;
`;
const FOGF = `float fg=texture2D(uFog,vW).r;float fv=smoothstep(.0,.5,fg);float ff=smoothstep(.5,1.,fg);`;
function patch(m, U, kind) { // kind: 'inst' | 'depth' | 'ground' | 'sil'
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    if (kind !== 'ground') {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VPOS + `vL=position;vI=iA;vT=iT.rgb;vMt=mt;vW=wq.xz/uN;`);
      if (kind === 'inst') s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat nA=limbA();if(nA!=0.)objectNormal=rotX(objectNormal,nA);vNl=normal;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=mix(vColor.rgb,iT.rgb*(vColor.rgb*.25+.8),tm);');
      s.vertexShader = s.vertexShader.replace('varying vec4 vI;', 'varying vec4 vI;varying float vP;').replace('vMt=mt;', 'vMt=mt;vP=iT.w;');
      const pars = `uniform sampler2D uFog;uniform float uTime;varying vec2 vW;varying vec3 vT,vL,vNl;varying vec4 vI;varying float vMt,vP;\n`;
      s.fragmentShader = pars + s.fragmentShader;
      const clip = 'if(vP<.999&&vL.y>vP)discard;';
      if (kind === 'depth') s.fragmentShader = s.fragmentShader.replace('void main() {', 'void main() {' + clip);
      if (kind === 'sil') s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight=vT*1.15+.12;\n#include <opaque_fragment>`);
      if (kind === 'inst') s.fragmentShader = s.fragmentShader.replace('void main() {', 'void main() {' + clip).replace('#include <color_fragment>', `#include <color_fragment>
        if(vMt>.5){vec2 q=abs(vNl.x)>abs(vNl.z)?vL.zy:vL.xy;float d=1.;
         if(vMt<1.5){q*=vec2(3.2,5.5);float r=floor(q.y);q.x+=mod(r,2.)*.5;vec2 f=fract(q);float e=min(min(f.x,1.-f.x)*1.7,min(f.y,1.-f.y));float h=fract(sin(dot(floor(q),vec2(12.9,78.2)))*437.5);d=mix(.72,.9+h*.22,smoothstep(.03,.12,e));}
         else if(vMt<2.5){vec2 w=vec2(abs(vNl.x)>abs(vNl.z)?vL.z:vL.x,vL.y)*vec2(7.,9.);float f=fract(w.y);float g=abs(fract(w.x+mod(floor(w.y),2.)*.5)-.5);float h=fract(sin(dot(floor(w+vec2(mod(floor(w.y),2.)*.5,0.)),vec2(3.9,58.2)))*137.5);d=(.78+.3*f)*(.88+.2*smoothstep(.5,.2,g))*(.93+h*.14);}
         else if(vMt<3.5){float f=fract(q.y*6.);d=mix(.7,1.02,smoothstep(0.,.14,f))*(.95+.1*fract(sin(floor(q.y*6.)*12.9)*43.));}
         else{float n=fract(sin(floor(q.x*26.)*12.9)*43.7);d=.82+.3*n*fract(q.y*3.+n);}
         diffuseColor.rgb*=d;}`).replace('#include <opaque_fragment>', FOGF + `outgoingLight=mix(mix(vec3(dot(outgoingLight,vec3(.3,.5,.2)))*.5,outgoingLight*.52,.55),outgoingLight,ff)*fv;outgoingLight+=vI.x<7.5&&vI.w>50.?vec3(.35):vec3(0.);\n#include <opaque_fragment>`);
    } else {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uN;varying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position.xz/uN;');
      s.fragmentShader = 'uniform sampler2D uFog,uDet;uniform float uN;varying vec2 vW;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat dt=texture2D(uDet,vW*uN*.28).r*.6+texture2D(uDet,vW*uN*.071).g*.4;diffuseColor.rgb*=.62+dt*.76;').replace('#include <opaque_fragment>', FOGF + 'outgoingLight=mix(mix(vec3(dot(outgoingLight,vec3(.3,.5,.2)))*.5,outgoingLight*.52,.55),outgoingLight,ff)*fv;\n#include <opaque_fragment>');
    }
  }; m.customProgramCacheKey = () => kind; return m;
}

// one draw call for all copies of a model
class Pool {
  constructor(view, geo, o = {}) { this.v = view; this.geo = geo; this.o = o; this.cap = 0; this.n = 0; this.grow(o.cap || 32); }
  grow(c) {
    const old = this.meshes; this.cap = c; const g = this.geo.clone(), A = new THREE.InstancedBufferAttribute(new Float32Array(c * 4), 4), T = new THREE.InstancedBufferAttribute(new Float32Array(c * 4), 4); A.setUsage(THREE.DynamicDrawUsage); T.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', A); g.setAttribute('iT', T);
    const m = new THREE.InstancedMesh(g, this.o.mat || this.v.mat, c); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = !this.o.noShadow; m.receiveShadow = true; m.customDepthMaterial = this.v.dmat; m.renderOrder = this.o.order || 0; this.meshes = [m]; this.v.scene.add(m);
    if (this.o.sil) { const s = new THREE.InstancedMesh(g, this.v.smat, c); s.instanceMatrix = m.instanceMatrix; s.frustumCulled = false; s.renderOrder = 1; this.v.scene.add(s); this.meshes.push(s); }
    if (old) { m.instanceMatrix.array.set(old[0].instanceMatrix.array); A.array.set(this.A.array); T.array.set(this.T.array); for (const x of old) { this.v.scene.remove(x); x.geometry.dispose(); x.dispose(); } } this.A = A; this.T = T; this.I = m.instanceMatrix;
  }
  begin() { this.n = 0; }
  add(x, y, z, ry, s, a0, a1, a2, a3, c, prog = 1, sy = s, tilt = 0) {
    if (this.n >= this.cap) this.grow(this.cap * 2); const i = this.n++, e = this.I.array, k = i * 16, S = Math.sin(ry), C = Math.cos(ry);
    if (tilt) { const t = Math.sin(tilt), u = Math.cos(tilt); e[k] = C * u * s; e[k + 1] = t * s; e[k + 2] = -S * u * s; e[k + 4] = -C * t * s; e[k + 5] = u * s; e[k + 6] = S * t * s; e[k + 8] = S * s; e[k + 9] = 0; e[k + 10] = C * s; } else { e[k] = C * s; e[k + 1] = 0; e[k + 2] = -S * s; e[k + 4] = 0; e[k + 5] = sy; e[k + 6] = 0; e[k + 8] = S * s; e[k + 9] = 0; e[k + 10] = C * s; }
    e[k + 3] = e[k + 7] = e[k + 11] = 0; e[k + 12] = x; e[k + 13] = y; e[k + 14] = z; e[k + 15] = 1; const A = this.A.array, T = this.T.array, j = i * 4; A[j] = a0; A[j + 1] = a1; A[j + 2] = a2; A[j + 3] = a3; T[j] = c.r; T[j + 1] = c.g; T[j + 2] = c.b; T[j + 3] = prog; return k;
  }
  aim(k, dx, dy, dz) { const e = this.I.array, L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; let rx = dz, rz = -dx, rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; const ux = dy * rz, uy = dz * rx - dx * rz, uz = -dy * rx; e[k] = rx; e[k + 1] = 0; e[k + 2] = rz; e[k + 4] = ux; e[k + 5] = uy; e[k + 6] = uz; e[k + 8] = dx; e[k + 9] = dy; e[k + 10] = dz; }
  end() { for (const m of this.meshes) m.count = this.n; if (this.n) { const u = (b, s) => { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * s); b.needsUpdate = true; }; u(this.I, 16); u(this.A, 4); u(this.T, 4); } }
}

const $ = i => document.getElementById(i), WHITE = new THREE.Color('#ffffff');
export class View {
  constructor(canvas, ov, opt = {}) {
    this.cv = canvas; this.ov = ov; this.g2 = ov && ov.getContext('2d'); this.opt = opt;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: opt.q !== 0, powerPreference: 'high-performance' }); this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.setQuality(opt.q ?? 2);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 220); this.tx = 30; this.tz = 30; this.zoom = 10; this.pings = []; this.colors = COLORS.map(c => new THREE.Color(c)); this.gray = new THREE.Color('#cfc7b4');
    this.U = { uTime: { value: 0 }, uN: { value: 1 }, uFog: { value: null }, uH: { value: null }, uDet: { value: detail() } };
    this.mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), this.U, 'inst'); this.dmat = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), this.U, 'depth');
    this.smat = patch(new THREE.MeshBasicMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, opacity: .5, depthFunc: THREE.GreaterDepth, depthWrite: false }), this.U, 'sil'); this.smat.transparent = false;
    this.resize();
  }
  setQuality(q) { this.q = q; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.25, 2][q])); this.r.shadowMap.enabled = q > 0; if (this.sun) { this.sun.castShadow = q > 0; } if (this.scene) this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); if (this.W) this.resize(); }
  resize() { const w = this.W = innerWidth, h = this.Hh = innerHeight; this.r.setSize(w, h, false); if (this.ov) { const d = this.od = Math.min(devicePixelRatio || 1, 2); this.ov.width = w * d; this.ov.height = h * d; } this.camera(); }
  dispose() { if (this.scene) this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  load(S, me) {
    this.dispose(); this.S = S; this.me = me; const N = S.N, sc = this.scene = new THREE.Scene(); sc.background = new THREE.Color('#000000'); this.U.uN.value = N;
    sc.add(new THREE.HemisphereLight('#dfe9ff', '#7a6a48', 1.55)); const sun = this.sun = new THREE.DirectionalLight('#ffeccb', 2.5); sun.castShadow = this.q > 0; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sc.add(sun, sun.target);
    this.fog = new Uint8Array(N * N); this.vis = new Uint8Array(N * N); this.seen = new Uint8Array(N * N); this.fogT = new THREE.DataTexture(this.fog, N, N, THREE.RedFormat); this.fogT.magFilter = this.fogT.minFilter = THREE.LinearFilter; this.fogT.unpackAlignment = 1; this.U.uFog.value = this.fogT; this.known = new Map(); this.reveal = me < 0;
    const hf = new Uint16Array((N + 1) * (N + 1)); for (let i = 0; i < hf.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(S.H[i] * HS); const ht = this.U.uH.value = new THREE.DataTexture(hf, N + 1, N + 1, THREE.RedFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
    this.ground(); this.pools = {}; this.fx = []; this.corpses = []; this.rub = []; this.vw = new Map(); this.proj = new Map();
    const P = (k, g, o) => this.pools[k] = new Pool(this, g, o); for (const t of [...Object.keys(UNITS), 'eagle', 'eagle2']) P('u_' + t, M.unitGeo(t), { order: 2, sil: !UNITS[t]?.food, cap: 32 }); this.sty = S.players.map(p => CIVS[p.civ].st); this.skin = S.players.map(p => CIVS[p.civ].skin || {}); P('b_farm', M.farmGeo(), { cap: 24, noShadow: 1 }); for (const st of new Set(this.sty)) for (const t in BLDS) if (t !== 'farm') P('b_' + st + t, M.bldGeo(t, st), { cap: t === 'wall' || t === 'pal' ? 64 : 8 });
    for (let i = 0; i < 5; i++) P('t' + i, M.treeGeo(i), { cap: 300 }); for (const t of ['gold', 'stone', 'berry', 'carcass', 'relic', 'road']) P('r_' + t, M.resGeo(t), { cap: t === 'road' ? 2 : 40 }); for (let i = 0; i < 3; i++) P('d' + i, M.decoGeo(i), { cap: 400, noShadow: 1 }); for (const t of ['rock', 'shot', 'jav', 'arrow']) P('p_' + t, M.projGeo(t), { cap: 64, order: 2 }); P('rubble', M.rubbleGeo(), { noShadow: 1 }); P('scaf', M.scaffoldGeo()); { const b = new M.B(); b.ball(.12, '#fff', 0, 0, 0, { team: 1, sy: .85, d: 0, smooth: 0 }); P('load', b.done(), { order: 2, cap: 64 }); }
    { const g = new THREE.RingGeometry(.86, 1, 28); g.rotateX(-Math.PI / 2); this.ringM = new THREE.MeshBasicMaterial({ transparent: true, opacity: .95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); this.rings = new THREE.InstancedMesh(g, this.ringM, 400); this.rings.frustumCulled = false; this.rings.renderOrder = 1; sc.add(this.rings); const q = new THREE.BufferGeometry(), a = [], F = .035; for (const [x0, z0, x1, z1] of [[-.5, -.5, .5, -.5 + F], [-.5, .5 - F, .5, .5], [-.5, -.5, -.5 + F, .5], [.5 - F, -.5, .5, .5]]) a.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0); q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); this.sqs = new THREE.InstancedMesh(q, this.ringM, 60); this.sqs.frustumCulled = false; this.sqs.renderOrder = 1; sc.add(this.sqs); }
    this.gmat = new THREE.MeshBasicMaterial({ transparent: true, opacity: .5, depthWrite: false }); this.ghostM = new THREE.InstancedMesh(M.bldGeo('house'), this.gmat, 80); this.ghostM.frustumCulled = false; this.ghostM.renderOrder = 3; this.ghostM.count = 0; sc.add(this.ghostM); this.ghostT = 'house';
    this.particles(); this.deco = []; const R = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5; return v - Math.floor(v); }; for (let i = 0; i < 1500 * (N / 88) ** 2; i++) { const x = R(i) * N, z = R(i + 9000) * N, k = (z | 0) * N + (x | 0); if (S.water[k] || S.occ[k]) continue; if ((S.cfg.map === 'desert' || S.cfg.map === 'winter') && R(i + 77) < .8) continue; this.deco.push([x, z, S.cfg.map === 'desert' || S.cfg.map === 'winter' ? 1 : R(i + 77) < .72 ? 0 : R(i + 78) < .5 ? 1 : 2, R(i + 5) * 6.3, .7 + R(i + 6) * .8]); }
    this.flags = []; this.miniBase = null; this.dirtyStatic = 1; this.fogTick = -99; const st = S.map.starts[Math.max(0, me)]; if (st) this.look(st[0], st[1]); this.updFog(1);
  }
  ground() {
    const S = this.S, N = S.N, W = N + 1, H = S.H, th = (TH[S.cfg.map] || TH.hills).map(c => new THREE.Color(c).convertLinearToSRGB()), pos = new Float32Array(W * W * 3), uv = new Float32Array(W * W * 2), idx = [];
    const wat = (x, y) => x >= 0 && y >= 0 && x < N && y < N && S.water[y * N + x]; this.any = 0;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const k = j * W + i, n = (wat(i, j) ? 1 : 0) + (wat(i - 1, j) ? 1 : 0) + (wat(i, j - 1) ? 1 : 0) + (wat(i - 1, j - 1) ? 1 : 0); this.any += n; pos[k * 3] = i; pos[k * 3 + 1] = H[k] * HS - (n === 4 ? .7 : n ? .16 : 0); pos[k * 3 + 2] = j; uv[k * 2] = i / N; uv[k * 2 + 1] = j / N; if (i < N && j < N) idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // painted ground: 8 pixels per tile
    const Z = 8, L = N * Z, c = document.createElement('canvas'); c.width = c.height = L; const x = c.getContext('2d'), im = x.createImageData(L, L), d = im.data, G = 64, lat = new Float32Array(G * G); for (let i = 0; i < G * G; i++) { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; lat[i] = v - Math.floor(v); }
    const ns = (a, b) => { const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, f = (p, q) => lat[((q % G + G) % G) * G + (p % G + G) % G], s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (f(i, j) * (1 - s) + f(i + 1, j) * s) * (1 - t) + (f(i, j + 1) * (1 - s) + f(i + 1, j + 1) * s) * t; };
    const tree = new Float32Array(N * N), shore = new Float32Array(N * N); for (const r of S.res) if (r.t === 'tree') tree[r.y * N + r.x] = 1; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let m = 9; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (wat(i + a, j + b)) m = Math.min(m, Math.max(Math.abs(a), Math.abs(b))); shore[j * N + i] = m > 2 ? 0 : m === 2 ? .35 : 1; }
    const bil = (A, px, py) => { px = Math.max(0, Math.min(N - 1.001, px - .5)); py = Math.max(0, Math.min(N - 1.001, py - .5)); const i = px | 0, j = py | 0, u = px - i, v = py - j; return (A[j * N + i] * (1 - u) + A[j * N + i + 1] * u) * (1 - v) + (A[(j + 1) * N + i] * (1 - u) + A[(j + 1) * N + i + 1] * u) * v; };
    for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { const px = i / Z, py = j / Z, a = ns(px / 6, py / 6), b = ns(px / 2.1 + 9, py / 2.1), e = ns(px * 1.3, py * 1.3 + 30); let m = [0, 0, 0]; const t1 = Math.max(0, Math.min(1, (a * .7 + b * .3 - .35) * 3)), dry = Math.max(0, Math.min(1, (ns(px / 9 + 20, py / 9 + 5) * .7 + b * .3 - .58) * 5)), tr = bil(tree, px, py); let dirt = Math.max(0, Math.min(1, (tr - .25 + e * .3) * 1.1)) * .55; for (const s of S.map.starts) { const q = Math.hypot(px - s[0], py - s[1]); dirt = Math.max(dirt, Math.max(0, Math.min(1, (5.2 - q + (b - .5) * 4) / 2.5)) * .8); } const sand = Math.max(0, Math.min(1, (bil(shore, px, py) - .3 + (b - .5) * .4) * 1.8)); for (let k = 0; k < 3; k++) { const q = ['r', 'g', 'b'][k]; let v = th[0][q] * (1 - t1) + th[1][q] * t1; v += (th[2][q] - v) * dry * .7; v += (th[3][q] * (tr > .3 ? .62 : 1) - v) * dirt; v += (th[4][q] - v) * sand; m[k] = v; } const o = (j * L + i) * 4; d[o] = m[0] * 255; d[o + 1] = m[1] * 255; d[o + 2] = m[2] * 255; d[o + 3] = 255; }
    x.putImageData(im, 0, 0); this.groundCv = c; const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const gm = new THREE.Mesh(g, patch(new THREE.MeshLambertMaterial({ map: t }), this.U, 'ground')); gm.receiveShadow = true; this.scene.add(gm);
    if (this.any) { const w = new THREE.Mesh(new THREE.PlaneGeometry(N, N).rotateX(-Math.PI / 2).translate(N / 2, -.13, N / 2), new THREE.ShaderMaterial({ uniforms: this.U, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vW;uniform float uN;void main(){vW=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vW;uniform float uTime,uN;uniform sampler2D uFog;float n(vec2 p){return sin(p.x*1.7+sin(p.y*2.1+uTime*.5))*sin(p.y*1.9+uTime*.4+sin(p.x*1.3));}void main(){float a=n(vW*1.3)+.5*n(vW*3.1+uTime*.25);vec3 c=mix(vec3(.10,.33,.44),vec3(.2,.5,.58),.5+.3*a);c+=smoothstep(1.02,1.25,a+.4*n(vW*6.))*.4;${FOGF.replace('vW)', 'vW/uN)')}gl_FragColor=vec4(pow(c,vec3(1.))*mix(.55,1.,ff)*fv,.84);}` })); w.renderOrder = 1; this.scene.add(w); }
  }
  particles() { const n = 1400, g = new THREE.BufferGeometry(); this.pn = n; this.pp = new Float32Array(n * 3); this.pc = new Float32Array(n * 4); this.ps = new Float32Array(n); g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.pc, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.ps, 1)); this.pg = g; const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } }, vertexShader: 'attribute vec4 col;attribute float sz;uniform float k;varying vec4 c;void main(){c=col;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=sz*k;}', fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.2,d));}' }); this.pm = m; const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 4; this.scene.add(p); this.parts = []; }
  puff(x, y, z, c, n = 6, o = {}) { if (this.parts.length > this.pn - n) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = (o.v ?? .6) * (.4 + Math.random() * .8); this.parts.push({ x: x + (Math.random() - .5) * (o.w ?? .2), y: y + Math.random() * (o.h ?? .2), z: z + (Math.random() - .5) * (o.w ?? .2), vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: (o.up ?? .6) * (.5 + Math.random()), g: o.g ?? 0, l: 0, L: (o.L ?? .9) * (.7 + Math.random() * .6), s: (o.s ?? .22) * (.7 + Math.random() * .7), gr: o.gr ?? 1, c, a: o.a ?? .7 }); } }

  // ---------------------------------------------------------------- camera and picking
  camera() {
    const a = this.W / this.Hh, z = this.zoom, d = 60, c = this.cam; c.left = -z * a; c.right = z * a; c.top = z; c.bottom = -z; const ty = this.S ? this.S.h(this.tx, this.tz) * HS * .5 : 0; c.position.set(this.tx + d, ty + d * 1.12, this.tz + d); c.lookAt(this.tx, ty, this.tz); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.PV = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const e = this.PV.elements; this.e = e; this.px = this.Hh / (2 * z);
  }
  look(x, z) { const N = this.S.N; this.tx = Math.max(2, Math.min(N - 2, x)); this.tz = Math.max(2, Math.min(N - 2, z)); this.dirtyStatic = 1; this.camera(); }
  pan(dx, dy) { const k = 1 / this.px, r = dx * k * Math.SQRT1_2, f = dy * k * Math.SQRT1_2 / .62; this.look(this.tx + r + f, this.tz - r + f); } // pixels
  setZoom(z, cx, cy) { const g = cx != null && this.groundAt(cx, cy); this.zoom = Math.max(5.5, Math.min(21, z)); this.camera(); if (g) { const h = this.groundAt(cx, cy); this.look(this.tx + g[0] - h[0], this.tz + g[1] - h[1]); } this.dirtyStatic = 1; }
  scr(x, y, z) { const e = this.e, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13]; return [(X + 1) / 2 * this.W, (1 - Y) / 2 * this.Hh]; }
  on(x, y, z, m = 1.5) { const e = this.e, X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], k = 1 + m / this.zoom; return X > -1 - m / (this.zoom * this.W / this.Hh) && X < 1 + m / (this.zoom * this.W / this.Hh) && Y > -k && Y < k; }
  ray(px, py) { const o = new THREE.Vector3(px / this.W * 2 - 1, 1 - py / this.Hh * 2, -1).unproject(this.cam), d = new THREE.Vector3(0, 0, -1).transformDirection(this.cam.matrixWorld); return [o, d]; }
  groundAt(px, py) { const [o, d] = this.ray(px, py); let y = 0, x, z; for (let i = 0; i < 7; i++) { const t = (y - o.y) / d.y; x = o.x + d.x * t; z = o.z + d.z * t; y = y * .3 + this.S.h(x, z) * HS * .7; } return [x, z]; }
  visAt(x, z) { const N = this.S.N, i = x | 0, j = z | 0; return this.reveal || (i >= 0 && j >= 0 && i < N && j < N && this.vis[j * N + i] > 0); }
  seenAt(x, z) { const N = this.S.N, i = x | 0, j = z | 0; return this.reveal || (i >= 0 && j >= 0 && i < N && j < N && this.seen[j * N + i] > 0); }
  pick(px, py, touch) { // thing under the cursor
    const S = this.S; let b = null, bd = touch ? 30 : 17; const k = Math.max(1, this.px / 42);
    for (const u of S.units) { if (u.in || u.dead || !this.visAt(u.x, u.y)) continue; const c = UNITS[u.t].cls, tall = c.includes('cav') ? .75 : c.includes('siege') ? .5 : .42; const s = this.scr(u.x, S.h(u.x, u.y) * HS + tall, u.y), d = Math.hypot((s[0] - px) * 1.15, (s[1] - py) * .8) / k - (c.includes('cav') || c.includes('siege') ? 5 : 0); if (d < bd) { bd = d; b = u; } } if (b) return b;
    { const g = this.groundAt(px, py), q = S.ent(S.foot[(g[1] | 0) * S.N + (g[0] | 0)]); if (q && q.done < 1 && S.ally(q.p, this.me)) return q; } // a building site wins over the trees around it
    const [o, d] = this.ray(px, py); let bt = 1e9; const box = (e, x, z, s, h, y, m) => { let a = -1e9, c = 1e9; for (const [p, v, l, r] of [[o.x, d.x, x + m, x + s - m], [o.y, d.y, y - .3, y + h], [o.z, d.z, z + m, z + s - m]]) { let t = (l - p) / v, q = (r - p) / v; if (t > q) [t, q] = [q, t]; a = Math.max(a, t); c = Math.min(c, q); } if (a < c && a < bt) { bt = a; b = e; } };
    for (const e of this.bldList()) box(e, e.x, e.y, e.s, e.t === 'farm' ? .1 : e.s > 3 ? 2 : e.s > 1 ? 1.3 : e.t === 'tower' ? 2.4 : 1, S.h(e.x + e.s / 2, e.y + e.s / 2) * HS, .1);
    for (const e of S.res) { if (e.dead || !this.on(e.x, 0, e.y, 3) || !this.seenAt(e.x, e.y)) continue; const c = e.t === 'carcass' || e.t === 'relic'; box(e, c ? e.x - .4 : e.x, c ? e.y - .4 : e.y, c ? .8 : 1, e.t === 'tree' ? 1.5 : .6, S.h(e.x, e.y) * HS, 0); } return b;
  }
  inRect(x0, y0, x1, y1, f) { const l = []; for (const u of this.S.units) if (!u.in && !u.dead && f(u)) { const s = this.scr(u.x, this.S.h(u.x, u.y) * HS + .4, u.y); if (s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1) l.push(u); } return l; }
  bldList() { if (this.reveal) return this.S.blds; const l = []; for (const b of this.S.blds) if (this.S.ally(b.p, this.me)) l.push(b); for (const b of this.known.values()) l.push(b.ref && !b.ref.dead && b.live ? b.ref : b); return l; }

  // ---------------------------------------------------------------- fog of war
  updFog(hard) {
    const S = this.S, N = S.N, V = this.vis; if (this.reveal) { V.fill(1); this.seen.fill(1); this.fog.fill(255); this.fogT.needsUpdate = true; return; } V.fill(0);
    const see = (x, y, r) => { const r2 = (r + .4) * (r + .4), X = x | 0, Y = y | 0; for (let j = Math.max(0, Y - r | 0); j <= Math.min(N - 1, Y + r); j++) { const w = Math.sqrt(Math.max(0, r2 - (j - Y) * (j - Y))) | 0; V.fill(1, j * N + Math.max(0, X - w), j * N + Math.min(N - 1, X + w) + 1); } };
    for (const u of S.units) if (!u.in && S.ally(u.p, this.me) && (u.t !== 'sheep' || u.p === this.me)) see(u.x, u.y, Math.round(S.ust(S.players[u.p], u.t).los)); for (const b of S.blds) if (S.ally(b.p, this.me)) see(b.x + b.s / 2, b.y + b.s / 2, b.done < 1 ? 2 : BLDS[b.t].los + b.s / 2 | 0);
    for (let i = 0; i < V.length; i++) if (V[i]) this.seen[i] = 1;
    for (const b of S.blds) { if (S.ally(b.p, this.me)) { this.known.delete(b.id); continue; } let v = 0; for (let j = 0; j < b.s && !v; j++) for (let i = 0; i < b.s; i++) if (V[(b.y + j) * N + b.x + i]) { v = 1; break; } const k = this.known.get(b.id); if (v) { if (k) { k.live = 1; k.hp = b.hp; k.done = b.done; k.p = b.p; } else this.known.set(b.id, { id: b.id, k: 1, t: b.t, p: b.p, x: b.x, y: b.y, s: b.s, hp: b.hp, done: b.done, q: [], gar: [], ref: b, live: 1, amt: b.amt }); } else if (k) k.live = 0; }
    for (const [id, k] of this.known) if (k.ref.dead) { k.live = 0; for (let j = 0; j < k.s; j++) for (let i = 0; i < k.s; i++) if (V[(k.y + j) * N + k.x + i]) { this.known.delete(id); j = 9; break; } }
    if (hard) { for (let i = 0; i < V.length; i++) this.fog[i] = V[i] ? 255 : this.seen[i] ? 128 : 0; this.fogT.needsUpdate = true; }
  }
  fadeFog(dt) { const F = this.fog, V = this.vis, s = Math.max(4, 420 * dt) | 0; let ch = 0; for (let i = 0; i < F.length; i++) { const t = V[i] ? 255 : this.seen[i] ? 128 : 0, f = F[i]; if (f !== t) { F[i] = f < t ? Math.min(t, f + s) : Math.max(t, f - s); ch = 1; } } if (ch) this.fogT.needsUpdate = true; }

  // ---------------------------------------------------------------- events from the simulation
  event(e) {
    const S = this.S, y = HS * S.h(e.x || 0, e.y || 0); if (e.x != null && !this.visAt(e.x, e.y)) return false; if (e.x != null && !this.on(e.x, y, e.y, 3)) return e.t === 'attack' || e.t === 'age';
    switch (e.t) {
      case 'die': { const v = this.vw.get(e.id); this.corpses.push({ t: e.p >= 0 && this.skin[e.p][e.ut] || e.ut, x: e.x, z: e.y, a: v ? v.a : 0, c: this.col(e.p), l: 0 }); if (!UNITS[e.ut].food) this.puff(e.x, y + .2, e.y, [.55, .45, .32], 5, { a: .5 }); break; }
      case 'raze': for (let i = 0; i < 5 * e.s; i++) this.puff(e.x + (Math.random() - .5) * e.s, y + .2, e.y + (Math.random() - .5) * e.s, [.62, .56, .46], 4, { s: .7, L: 1.8, up: .9, gr: 2, a: .7 }); this.rub.push({ x: e.x, z: e.y, s: e.s, l: 0 }); break;
      case 'hit': if (e.k === 1) this.puff(e.x + (Math.random() - .5), y + .6, e.y + (Math.random() - .5), [.7, .62, .5], 3, { s: .13, g: 3, L: .6 }); else this.puff(e.x, y + .5, e.y, [1, .9, .6], 2, { s: .08, L: .25, v: 1.4 }); break;
      case 'boom': this.puff(e.x, y + .1, e.y, [.55, .47, .36], 12, { s: .35, L: 1, up: 1.4, g: 2, v: 1.4, gr: 1.6 }); break;
      case 'fell': this.puff(e.x, y + .7, e.y, [.4, .58, .25], 9, { s: .16, g: 2, L: 1, w: .7, h: .7 }); break;
      case 'place': this.puff(e.x, y + .1, e.y, [.6, .5, .36], 8, { s: .3, w: 1.5 }); break;
      case 'built': case 'age': break;
      case 'convert': this.puff(e.x, y + .5, e.y, [1, .87, .35], 22, { s: .16, L: 1.3, up: 1, v: .8 }); break;
      case 'shoot': if (e.pt === 'shot') this.puff(e.x, y + .55, e.y, [.9, .9, .88], 6, { s: .25, L: .9, v: .3, up: .3, gr: 2 }); break;
    } return true;
  }
  col(p) { return p < 0 ? this.gray : this.colors[this.S.players[p].color]; }

  // ---------------------------------------------------------------- one frame
  // a: 0..1 between the last two simulation steps. ui: {sel:Set, ghost, rally, hover}
  frame(dt, a, ui) {
    const S = this.S, P = this.pools, t = this.U.uTime.value += dt, sel = ui.sel; if (S.tick - this.fogTick >= 3) { this.fogTick = S.tick; this.updFog(); } if (!this.reveal) this.fadeFog(dt);
    for (const k in P) if (k[0] !== 't' && k[0] !== 'd' && k[0] !== 'r' || k === 'rubble' || k === 'r_carcass' || k === 'r_relic' || k === 'r_road') P[k].begin();
    const ringC = new THREE.Color(), rm = new THREE.Matrix4(); let rn = 0, qn = 0; const ring = (x, y, z, r, c) => { if (rn >= 400) return; rm.makeScale(r, 1, r); rm.setPosition(x, y + .03, z); this.rings.setMatrixAt(rn, rm); this.rings.setColorAt(rn++, ringC.set(c)); };
    // static things: trees, mines, grass. refreshed only when something changed or the camera moved
    if (this.dirtyStatic || this.resVer !== S.resVer) {
      this.dirtyStatic = 0; this.resVer = S.resVer; for (const k of STAT) P[k].begin(); const kind = S.cfg.map, c = new THREE.Color();
      for (const r of S.res) { if (r.dead || r.t === 'carcass' || r.t === 'relic') continue; const x = r.x + .5, z = r.y + .5, y = S.h(x, z) * HS; if (!this.on(x, y, z, 3)) continue; const h = (r.id * 7919 % 100) / 100, h2 = (r.id * 104729 % 100) / 100; if (r.t === 'tree') { const v = kind === 'forest' ? (r.v ? 1 : 0) : kind === 'steppe' ? (r.v ? 2 : 0) : kind === 'desert' ? 3 : kind === 'winter' ? 4 : r.v; P['t' + v].add(x + (h - .5) * .35, y, z + (h2 - .5) * .35, h * 6.3, .88 + h2 * .4, 8, 0, h * 6, 0, WHITE); } else P['r_' + r.t].add(x, y, z, h * 6.3, 1, 0, 0, 0, 0, WHITE); }
      if (this.q > 0) for (const d of this.deco) { const y = S.h(d[0], d[1]) * HS; if (this.on(d[0], y, d[1], 1) && !S.occ[(d[1] | 0) * S.N + (d[0] | 0)] && !S.foot[(d[1] | 0) * S.N + (d[0] | 0)]) P['d' + d[2]].add(d[0], y, d[1], d[3], d[4], 0, 0, 0, 0, WHITE); } for (const k of STAT) P[k].end();
    }
    for (const r of S.res) if (!r.dead && (r.t === 'carcass' || r.t === 'relic')) { const y = S.h(r.x, r.y) * HS; if (this.on(r.x, y, r.y) && (r.t === 'carcass' ? this.visAt(r.x, r.y) : this.seenAt(r.x, r.y))) P['r_' + r.t].add(r.x, y, r.y, r.id, r.src === 'boar' ? 1.25 : r.t === 'relic' ? 1.25 : 1, 0, 0, 0, 0, WHITE); }
    const bars = []; if (S.cs?.road) { const [x, z] = S.cs.road; if (this.seenAt(x, z)) { P.r_road.add(x, S.h(x, z) * HS, z, .78, 1.15, 0, 0, 0, 0, WHITE); if (!S.cs.stone && Math.random() < dt * 5) this.puff(x, S.h(x, z) * HS + 1, z, [1, .87, .4], 1, { s: .12, L: 1.4, up: .5, v: .15 }); } }
    // units
    for (const u of S.units) {
      if (u.in || u.dead) continue; const x = u.px + (u.x - u.px) * a, z = u.py + (u.y - u.py) * a, y = S.h(x, z) * HS; let v = this.vw.get(u.id); const ta = Math.atan2(u.fx, u.fy); if (!v) this.vw.set(u.id, v = { a: ta, ph: u.id, x, z, arm: 0 }); let da = ta - v.a; da -= Math.round(da / 6.28318) * 6.28318; v.a += da * Math.min(1, dt * 11); const mv = Math.hypot(x - v.x, z - v.z); v.x = x; v.z = z; v.t = S.tick;
      if (!this.on(x, y, z) || !(S.ally(u.p, this.me) || this.visAt(x, z))) continue; const d = UNITS[u.t], cav = d.cls.includes('cav'), sg = d.cls.includes('siege'); v.ph += mv * (cav ? 5.5 : 8.5); let m = 0, p = 0, w = 0; const moving = mv > dt * .12;
      if (moving) { m = 1; p = v.ph; } else if (u.an === 2) { if (sg) { m = u.t === 'ram' ? 2 : 7; p = 1 - Math.max(0, u.cd) / d.rof; } else if (d.range || u.hunt && u.t === 'vil') { m = 6; } else { m = 2; p = 1 - Math.max(0, u.cd) / d.rof; } } else if (u.an === 3 || u.an === 4) { m = 3; p = t * 3.4 + u.id; } else if (u.an === 7) { m = 3; p = t * 5 + u.id; } else if (u.an === 5) { m = 4; p = t * 3 + u.id; } else if (u.an === 6) m = 5;
      if (u.t === 'mang' || u.t === 'treb') { const rest = u.t === 'treb' ? -.5 : .0, fire = u.t === 'treb' ? 1.9 : 1.25, q = u.an === 2 && u.cd > 0 ? 1 - u.cd / d.rof : 1; w = q < .08 ? rest + (fire - rest) * q / .08 : rest + (fire - rest) * Math.max(0, 1 - (q - .08) / .5); if (u.t === 'treb') w = -w; if (u.t === 'mang') w = w; }
      P['u_' + (u.p >= 0 && this.skin[u.p][u.t] || u.t)].add(x, y + (m === 1 && !sg ? Math.abs(Math.sin(v.ph)) * .035 : 0), z, v.a, 1, m, p, u.id % 7, S.time - (u.hitT ?? -9) < .14 ? 99 : w, this.col(u.p));
      if (u.t === 'vil' && u.c > 2) P.load.add(x - Math.sin(v.a) * .17, y + .56, z - Math.cos(v.a) * .17, v.a, 1, 0, 0, 0, 0, LOAD[u.ct]); if (u.rel) P.r_relic.add(x - Math.sin(v.a) * .2, y + .45, z - Math.cos(v.a) * .2, v.a, .7, 0, 0, 0, 0, WHITE); if (moving && cav && Math.random() < dt * 5) this.puff(x, y + .05, z, [.6, .5, .36], 1, { s: .16, a: .4, up: .2 }); if (u.an === 6 && Math.random() < dt * 6) this.puff(x, y + .9, z, [1, .88, .4], 1, { s: .09, L: .9, up: .5, v: .15 });
      if (sel.has(u.id)) { ring(x, y, z, u.r + .17, u.p === this.me ? '#ffffff' : u.p < 0 ? '#ffe27a' : S.ally(u.p, this.me) ? '#8fe0ff' : '#ff6a52'); bars.push([x, y + (cav ? 1.55 : sg ? 1.2 : 1.12), z, u.hp / S.cst(u).hp, .62]); } else if (u.p >= 0 && (S.time - (u.hitT ?? -99) < 4 && u.hp < S.cst(u).hp || d.cls.includes('hero'))) bars.push([x, y + (cav ? 1.55 : 1.12), z, u.hp / S.cst(u).hp, .5]);
    }
    if (S.tick % 300 === 0) for (const [id, v] of this.vw) if (S.tick - v.t > 200) this.vw.delete(id);
    // buildings
    for (const b of this.bldList()) {
      const s = b.s, x = b.x + s / 2, z = b.y + s / 2, y = S.h(x, z) * HS; if (!this.on(x, y, z, 5)) continue; const c = this.col(b.p), H = BH[b.t] || 2.4;
      if (b.t === 'farm') P.b_farm.add(x, y, z, 0, 1, 9, b.done < 1 ? .05 : .25 + .75 * Math.min(1, b.amt / 120), 0, 0, c, 1); else P['b_' + this.sty[b.p] + b.t].add(x, y, z, 0, 1, 0, 0, b.id, 0, c, b.done < 1 ? .12 + b.done * H : 1);
      if (b.done < 1 && b.t !== 'farm' && !BLDS[b.t].wall) P.scaf.add(x, y, z, 0, s * .94, 0, 0, 0, 0, WHITE, 1, H * Math.min(1, .25 + b.done));
      const S_ = S.bst(S.players[b.p], b.t), hp = b.hp / S_.hp, v = this.visAt(x, z); if (b.done >= 1 && hp < .6 && v && Math.random() < dt * (hp < .3 ? 16 : 7)) { const ox = x + Math.sin(b.id * 3 + (Math.random() * 3 | 0) * 2) * s * .3, oz = z + Math.cos(b.id * 5 + (Math.random() * 3 | 0) * 2) * s * .3; this.puff(ox, y + H * .5, oz, [1, .55, .15], 2, { s: .3, L: .55, up: 1.1, v: .15, a: .9, gr: .5 }); this.puff(ox, y + H * .6, oz, [.2, .19, .18], 1, { s: .5, L: 2, up: 1, v: .25, gr: 2, a: .5 }); }
      if (b.done >= 1 && v && (b.t === 'smith' || b.t === 'house' && b.id % 3 === 0) && Math.random() < dt * 2) this.puff(x + (b.t === 'smith' ? .5 : .42), y + 2.1, z - (b.t === 'smith' ? .95 : .3), [.75, .74, .72], 1, { s: .25, L: 2.4, up: .5, v: .12, gr: 2.2, a: .35 });
      if (sel.has(b.id)) { if (qn < 60) { rm.makeScale(s + .2, 1, s + .2); rm.setPosition(x, y + .07, z); this.sqs.setMatrixAt(qn, rm); this.sqs.setColorAt(qn++, ringC.set(b.p === this.me ? '#ffffff' : S.ally(b.p, this.me) ? '#8fe0ff' : '#ff6a52')); } bars.push([x, y + H + .3, z, hp, s * .5, 1]); } else if (v && (b.done < 1 || S.time - (b.hitT ?? -99) < 5) && !BLDS[b.t].wall) bars.push([x, y + H + .2, z, b.done < 1 ? b.done : hp, s * .4, b.done < 1 ? 2 : 1]);
    }
    for (const e of sel) { const r = S.ent(e); if (r && r.k === 2) { const c = r.t === 'carcass' || r.t === 'relic' ? 0 : .5; ring(r.x + c, S.h(r.x + c, r.y + c) * HS, r.y + c, .6, '#ffe27a'); } }
    // projectiles
    for (const q of S.proj) { const k = Math.min(1, (q.e + a * S.dt) / q.T), x = q.x + (q.tx - q.x) * k, z = q.y + (q.ty - q.y) * k; if (!this.visAt(x, z)) continue; const D = Math.hypot(q.tx - q.x, q.ty - q.y), h0 = S.h(q.x, q.y) * HS + .6 + q.z, h1 = S.h(q.tx, q.ty) * HS + .4, arc = q.t === 'shot' ? 0 : D * (q.t === 'rock' ? .3 : .13), y = h0 + (h1 - h0) * k + arc * 4 * k * (1 - k); if (!this.on(x, y, z)) continue; const i = P['p_' + q.t].add(x, y, z, 0, 1, 0, 0, 0, 0, this.col(q.a.p)); P['p_' + q.t].aim(i, (q.tx - q.x), (h1 - h0) + arc * 4 * (1 - 2 * k), (q.ty - q.y)); if (q.t === 'rock' && Math.random() < dt * 20) this.puff(x, y, z, [.6, .58, .55], 1, { s: .15, L: .5, v: .05, up: 0 }); }
    // fallen units and ruins
    this.corpses = this.corpses.filter(c => (c.l += dt) < 9); for (const c of this.corpses) { const y = S.h(c.x, c.z) * HS - Math.max(0, c.l - 6) * .12; if (this.on(c.x, y, c.z) && this.visAt(c.x, c.z)) P['u_' + c.t].add(c.x, y + .06, c.z, c.a, 1, 0, 0, 0, 0, c.c, 1, 1, Math.min(1.5, c.l * 4)); }
    this.rub = this.rub.filter(c => (c.l += dt) < 40); for (const c of this.rub) P.rubble.add(c.x, S.h(c.x, c.z) * HS - Math.max(0, c.l - 35) * .05, c.z, c.x, c.s, 0, 0, 0, 0, WHITE, 1, 1.4);
    for (const k in P) if (k[0] !== 't' && k[0] !== 'd' && k[0] !== 'r' || k === 'rubble' || k === 'r_carcass' || k === 'r_relic' || k === 'r_road') P[k].end();
    this.rings.count = rn; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true; this.sqs.count = qn; this.sqs.instanceMatrix.needsUpdate = true; if (this.sqs.instanceColor) this.sqs.instanceColor.needsUpdate = true;
    // placement ghost
    const G = this.ghostM; if (ui.ghost && ui.ghost.at.length) { if (this.ghostT !== ui.ghost.t) { G.geometry.dispose(); G.geometry = ui.ghost.t === 'farm' ? new THREE.BoxGeometry(2.9, .2, 2.9) : M.bldGeo(ui.ghost.t, this.sty[Math.max(0, this.me)]); this.ghostT = ui.ghost.t; } const s = BLDS[ui.ghost.t].s / 2; G.count = Math.min(80, ui.ghost.at.length); ui.ghost.at.slice(0, 80).forEach(([x, z, ok], i) => { rm.makeTranslation(x + s, S.h(x + s, z + s) * HS + .02, z + s); G.setMatrixAt(i, rm); G.setColorAt(i, ringC.set(ok ? '#9dffb0' : '#ff5a45')); }); G.instanceMatrix.needsUpdate = true; G.instanceColor.needsUpdate = true; } else G.count = 0;
    // particles
    let n = 0; this.parts = this.parts.filter(p => (p.l += dt) < p.L); for (const p of this.parts) { p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (n >= this.pn) break; const k = p.l / p.L; this.pp[n * 3] = p.x; this.pp[n * 3 + 1] = p.y; this.pp[n * 3 + 2] = p.z; this.pc[n * 4] = p.c[0]; this.pc[n * 4 + 1] = p.c[1]; this.pc[n * 4 + 2] = p.c[2]; this.pc[n * 4 + 3] = p.a * (1 - k); this.ps[n++] = p.s * (1 + k * p.gr); } this.pg.setDrawRange(0, n); for (const k of ['position', 'col', 'sz']) this.pg.attributes[k].needsUpdate = true; this.pm.uniforms.k.value = this.px * this.r.getPixelRatio() * 2;
    // sun follows the camera, snapped so that shadows don't shimmer
    const z = this.zoom * Math.max(1, this.W / this.Hh) * 1.15 + 3, sn = z * 2 / 2048 * 8, sx = Math.round(this.tx / sn) * sn, sz = Math.round(this.tz / sn) * sn, sc = this.sun.shadow.camera; this.sun.position.set(sx - 22, 46, sz + 16); this.sun.target.position.set(sx, 0, sz); if (sc.right !== z) { sc.left = -z; sc.right = z; sc.top = z; sc.bottom = -z; sc.near = 1; sc.far = 120; sc.updateProjectionMatrix(); }
    this.r.render(this.scene, this.cam); this.overlay(bars, ui);
  }
  overlay(bars, ui) {
    const g = this.g2; if (!g) return; g.setTransform(this.od, 0, 0, this.od, 0, 0); g.clearRect(0, 0, this.W, this.Hh); const S = this.S;
    for (const [x, y, z, f, w, k] of bars) { const s = this.scr(x, y, z), W = Math.max(18, w * this.px), h = k ? 5 : 4, q = Math.max(0, Math.min(1, f)); g.fillStyle = '#10141bcc'; g.fillRect(s[0] - W / 2 - 1, s[1] - 1, W + 2, h + 2); g.fillStyle = k === 2 ? '#8fc7ff' : q > .6 ? '#67d455' : q > .3 ? '#f0c23a' : '#ee4a35'; g.fillRect(s[0] - W / 2, s[1], W * q, h); }
    if (ui.rally) for (const r of ui.rally) { const a = this.scr(r[0], S.h(r[0], r[1]) * HS + .3, r[1]), b = this.scr(r[2], S.h(r[2], r[3]) * HS, r[3]); g.strokeStyle = '#fff'; g.setLineDash([7, 6]); g.lineWidth = 2; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]); g.fillStyle = ui.color; g.beginPath(); g.moveTo(b[0], b[1] - 26); g.lineTo(b[0] + 17, b[1] - 20); g.lineTo(b[0], b[1] - 14); g.fill(); g.fillStyle = '#fff'; g.fillRect(b[0] - 1, b[1] - 27, 2, 27); }
    for (const m of ui.marks || []) { const k = m.l / .6, s = this.scr(m.x, S.h(m.x, m.y) * HS, m.y), r = (1 - k) * 15 + 3; g.strokeStyle = m.c; g.globalAlpha = 1 - k; g.lineWidth = 3; g.beginPath(); g.ellipse(s[0], s[1], r, r * .62, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
    for (const f of ui.floats || []) { const s = this.scr(f.x, S.h(f.x, f.y) * HS + 1 + f.l, f.y); g.globalAlpha = Math.min(1, 2 - f.l * 1.3); g.font = '700 16px "Alegreya Sans",sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#0c1118'; g.strokeText(f.s, s[0], s[1]); g.fillStyle = f.c; g.fillText(f.s, s[0], s[1]); g.globalAlpha = 1; }
    if (ui.arrow) { // tutorial arrow: bounces over the target, sticks to the edge when the target is off screen
      const [x, y, h] = ui.arrow, p = this.scr(x, S.h(x, y) * HS + h, y), L = 34, R = this.W - 34, U = 110, D = this.Hh - ($('bar')?.offsetHeight || 190) - 30, ax = Math.max(L, Math.min(R, p[0])), ay = Math.max(U, Math.min(D, p[1])), off = ax !== p[0] || ay !== p[1], b = Math.abs(Math.sin(performance.now() / 260)) * 12, a = off ? Math.atan2(p[1] - ay, p[0] - ax) - Math.PI / 2 : 0; g.save(); g.translate(ax, ay); g.rotate(a); g.translate(0, -b - 4); g.beginPath(); g.moveTo(0, 0); g.lineTo(-19, -21); g.lineTo(-8, -21); g.lineTo(-8, -44); g.lineTo(8, -44); g.lineTo(8, -21); g.lineTo(19, -21); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#091b31'; g.stroke(); g.fillStyle = '#f0b73a'; g.fill(); g.restore(); }
    if (ui.box) { const [a, b, c, d] = ui.box; g.fillStyle = '#ffffff22'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.fillRect(a, b, c - a, d - b); g.strokeRect(a, b, c - a, d - b); }
  }
  // ---------------------------------------------------------------- minimap (a diamond, like the view)
  mini(cv) {
    const S = this.S, N = S.N, g = cv.getContext('2d'), w = cv.width, h = cv.height; if (!this.mc) { this.mc = document.createElement('canvas'); this.mi = null; } if (this.mc.width !== N) { this.mc.width = this.mc.height = N; this.mi = null; } const m = this.mc.getContext('2d');
    if (!this.mi) { const t = document.createElement('canvas'); t.width = t.height = N; const q = t.getContext('2d'); q.drawImage(this.groundCv, 0, 0, N, N); this.mb = q.getImageData(0, 0, N, N).data; this.mi = m.createImageData(N, N); } const d = this.mi.data, b = this.mb;
    const rc = { tree: [38, 72, 34], gold: [255, 208, 46], stone: [196, 202, 208], berry: [220, 60, 80] };
    for (let i = 0; i < N * N; i++) { const o = i * 4, s = this.reveal ? 1 : this.seen[i]; if (!s) { d[o] = 12; d[o + 1] = 16; d[o + 2] = 22; d[o + 3] = 255; continue; } let r = b[o], G = b[o + 1], B = b[o + 2]; if (S.water[i]) { r = 52; G = 118; B = 148; } const e = S.occ[i] && S.ents.get(S.occ[i]); if (e && e.k === 2) { const c = rc[e.t]; if (c) [r, G, B] = c; } const f = this.vis[i] ? 1 : .6; d[o] = r * f; d[o + 1] = G * f; d[o + 2] = B * f; d[o + 3] = 255; }
    const dot = (x, y, s, c) => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const X = (x | 0) + i, Y = (y | 0) + j; if (X >= 0 && Y >= 0 && X < N && Y < N) { const o = (Y * N + X) * 4; d[o] = c.r * 255; d[o + 1] = c.g * 255; d[o + 2] = c.b * 255; } } }; const cs = this.mcs ||= COLORS.map(c => { const q = new THREE.Color(c).convertLinearToSRGB(); return q; });
    for (const e of this.bldList()) if (e.t !== 'farm') dot(e.x, e.y, Math.max(1, e.s), cs[S.players[e.p].color]); for (const u of S.units) if (!u.in && u.p >= 0 && u.t !== 'sheep' && (S.ally(u.p, this.me) || this.visAt(u.x, u.y))) dot(u.x, u.y, 2, cs[S.players[u.p].color]); m.putImageData(this.mi, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); const k = w / (2 * N), kv = h / (2 * N); g.setTransform(k, kv, -k, kv, w / 2, 0); g.imageSmoothingEnabled = true; g.drawImage(this.mc, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    const c = [[0, 0], [this.W, 0], [this.W, this.Hh], [0, this.Hh]].map(p => { const q = this.groundAt(p[0], p[1]); return [(q[0] - q[1]) * k + w / 2, (q[0] + q[1]) * kv]; }); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); c.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.stroke();
    if (this.goal) { const x = (this.goal[0] - this.goal[1]) * k + w / 2, y = (this.goal[0] + this.goal[1]) * kv, r = 9 + Math.sin(performance.now() / 250) * 2; g.fillStyle = '#f0b73a'; g.strokeStyle = '#091b31'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * .6283 - 1.5708, q = i & 1 ? r * .45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); g.stroke(); }
    for (const p of this.pings || []) { const x = (p.x - p.y) * k + w / 2, y = (p.x + p.y) * kv, r = 4 + (p.l * 14) % 12; g.strokeStyle = p.c; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
  }
  miniPos(cv, mx, my) { const N = this.S.N, r = cv.getBoundingClientRect(), a = (mx - r.left) / r.width * 2 - 1, b = (my - r.top) / r.height * 2; return [(a + b) * N / 2, (b - a) * N / 2]; }
}
const LOAD = { f: new THREE.Color('#d8553a'), w: new THREE.Color('#9a6a3c'), g: new THREE.Color('#f4c430'), s: new THREE.Color('#b8bec4') };
export const BH = { tc: 2.6, house: 1.9, mill: 2.3, lumber: 1.3, mining: 1.1, farm: .4, barracks: 1.9, range: 1.5, stable: 1.6, smith: 2.1, market: 1.2, tower: 3, pal: 1, wall: 1.45, gate: 2, monastery: 2.9, siege: 1.8, castle: 4, wonder: 5 };
function detail() { const n = 256, d = new Uint8Array(n * n * 4); const R = new Float32Array(n * n); for (let i = 0; i < n * n; i++) R[i] = Math.random(); const at = (x, y) => R[((y % n + n) % n) * n + (x % n + n) % n]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let k = 0; k < 7; k++) v += at(x + (k >> 2), y + k); let s = 0; for (let k = 0; k < 6; k++) s += at((x >> 4) + k * 31, (y >> 4) + k * 17); const o = (y * n + x) * 4; d[o] = Math.min(255, v / 7 * 255); d[o + 1] = Math.min(255, (v / 7 * .5 + s / 6 * .5) * 255); d[o + 3] = 255; } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

// small pictures of every unit and building for the buttons
export function makeIcons(color, civ = 'eng', faces) {
  const C_ = CIVS[civ], SK = C_.skin || {};
  const cv = document.createElement('canvas'); cv.width = cv.height = 112; const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(112, 112, false); const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#e8f0ff', '#8a7a58', 1.9)); const s = new THREE.DirectionalLight('#ffeccb', 2.6); s.position.set(-3, 6, 5); sc.add(s);
  const one = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat); one.needsUpdate = true; const U = { uTime: { value: 0 }, uN: { value: 1 }, uFog: { value: one }, uH: { value: one }, uDet: { value: one } }, mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), U, 'inst'), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 50), out = {}, c = new THREE.Color(color);
  const shot = (k, g, zo, bld) => { g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 0, 0]), 4)); g.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array([c.r, c.g, c.b, 1]), 4)); const m = new THREE.InstancedMesh(g, mat, 1); m.setMatrixAt(0, new THREE.Matrix4().makeRotationY(bld ? 0 : .5)); m.frustumCulled = false; sc.add(m); const b = g.boundingBox, y0 = Math.max(0, b.min.y), y1 = b.max.y, cy = (y0 + y1) / 2 * (bld ? .92 : 1.08), R = bld ? Math.max(b.max.x * 1.28, (y1 - y0) * .6 + b.max.x * .32) : zo; cam.left = -R; cam.right = R; cam.top = R; cam.bottom = -R; cam.position.set(8, cy + (bld ? 8 : 4.6), 8); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); r.render(sc, cam); out[k] = cv.toDataURL(); sc.remove(m); g.dispose(); m.dispose(); };
  if (faces) { for (const k in faces) { const t = faces[k].u, cav = ['gusar', 'konjstrelac'].includes(t), big = t === 'hollow'; c.set(COLORS[faces[k].c]); const g = M.unitGeo(t); g.boundingBox.min.y = g.boundingBox.max.y = (cav ? 1.3 : big ? 1.05 : .8) / 1.08; shot('f_' + k, g, big ? .3 : .25, 0); } mat.dispose(); r.dispose(); r.forceContextLoss(); return out; }
  for (const t in UNITS) shot(t, M.unitGeo(SK[t] || t), t === 'slon' ? 1 : SK[t] ? .62 : UNITS[t].cls.includes('cav') ? .74 : UNITS[t].cls.includes('siege') ? .95 : UNITS[t].food ? .6 : .55); for (const t in BLDS) shot(t, t === 'farm' ? M.farmGeo() : M.bldGeo(t, C_.st), 0, t === 'farm' ? 2 : 1); for (const t of ['gold', 'stone', 'berry', 'carcass', 'relic']) shot(t, M.resGeo(t), .55); shot('tree', M.treeGeo(0), 1.05); mat.dispose(); r.dispose(); r.forceContextLoss(); return out;
}
