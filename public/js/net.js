// Where commands go and where simulation steps come from.
// Local: this browser is the clock. Online: the server is the clock and sends the same steps to everyone.
export class Local {
  constructor(cfg, me, log) { this.cfg = cfg; this.me = me; this.buf = []; this.log = log || []; this.n = 0; this.paused = false; this.online = false; }
  send(c) { if (!this.paused) this.buf.push([this.me, c]); }
  // how many steps are ready; step() gives the commands of the next one
  next() { const c = this.buf; this.buf = []; this.n++; if (c.length) this.log.push([this.n, c]); return c; }
  close() {}
}
export class Online {
  constructor(on) { this.on = on; this.q = []; this.online = true; this.ping = 0; this.paused = false; this.room = null; }
  open() { return new Promise((ok, no) => { const u = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'; let w; try { w = new WebSocket(u); } catch (e) { return no(e); } this.ws = w; w.onopen = () => { ok(); this.iv = setInterval(() => this.tx({ t: 'ping', d: Math.round(performance.now()), p: this.ping }), 3000); }; w.onerror = () => no(new Error('offline')); w.onclose = () => { clearInterval(this.iv); if (!this.bye) this.on({ t: 'closed' }); }; w.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'k') { this.q.push(m.c || null); return; } if (m.t === 'pong') { this.ping = Math.round(performance.now() - m.d); return; } this.on(m); }; }); }
  tx(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  send(c) { this.tx({ t: 'c', c }); }
  close() { this.bye = 1; clearInterval(this.iv); this.ws?.close(); }
}
export async function serverHere() { if (location.protocol === 'file:') return false; try { const r = await fetch('./online.json', { cache: 'no-store' }); return r.ok && (await r.json()).online === true; } catch { return false; } }
