/* La partida en línea vista desde el navegador: se comporta como el anfitrión local (mismas órdenes, mismos errores al instante), pero quien manda es el servidor.
   Las órdenes se apuntan aquí y se copian al servidor; los mandos esperan su respuesta. */
import { Host } from '../partida/anfitrion.js';

const ROOT = 'api/salas';
async function call(path, { token, body, method = body ? 'POST' : 'GET' } = {}) {
  try {
    const r = await fetch(ROOT + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(12e3) });
    return { status: r.status, ...(await r.json()) };
  } catch { return { ok: false, status: 0, error: 'No hay conexión con el servidor.' }; }
}
/* ¿Esta página la sirve un servidor de Hegemonía? Si no (un archivo suelto, otra web), no hay partidas en línea que ofrecer */
export async function lobby() { if (!globalThis.location?.protocol.startsWith('http')) return null; const r = await call(''); return r.juego === 'hegemonia' ? r.salas : null; }
export const peek = code => call('/' + encodeURIComponent(code));
export const open = body => call('', { body });
export const enter = (code, body) => call(`/${encodeURIComponent(code)}/entrar`, { body });

export class Remote extends Host {
  /* on = { room(sala), game(antes), line(hay conexión), out(motivo) } */
  constructor({ code, token, on }) { super(null); Object.assign(this, { code, token, on, room: null, me: null, plans: {}, seen: null, sent: '', offset: 0, sending: null, busy: null, closed: false }); }
  act(what, body = {}) { return call(`/${this.code}/${what}`, { token: this.token, body }); }
  connect() {
    const es = this.es = new EventSource(`${ROOT}/${this.code}/eventos?t=${this.token}`);
    es.addEventListener('sala', e => { const room = JSON.parse(e.data); this.offset = room.now - Date.now(); this.room = room; this.me = room.people.find(x => x.id === room.me)?.c ?? null; this.on.line(true); this.on.room(room); if (room.playing && room.rev !== this.seen) this.pull(); if (!room.playing) { this.state = null; this.seen = null; } });
    es.addEventListener('fuera', e => { this.close(); this.on.out(JSON.parse(e.data).why); });
    /* El navegador reintenta solo si se corta; si el servidor contesta que no, la sala ya no existe o ya no se está en ella */
    es.onerror = async () => { if (this.closed) return; this.on.line(false); if (es.readyState !== 2) return; const r = await call(`/${this.code}/partida`, { token: this.token }); if (this.closed) return; if (r.status === 401 || (r.status === 404 && !(await peek(this.code)).code)) { this.close(); this.on.out('cerrada'); } else setTimeout(() => { if (!this.closed) this.connect(); }, 3000); };
  }
  close() { this.closed = true; this.es?.close(); }
  get left() { return this.room?.deadline ? Math.max(0, (this.room.deadline - this.offset - Date.now()) / 1000) : null; }
  get done() { return !!this.room?.people.find(x => x.id === this.room.me)?.done; }
  /* Una sola petición a la vez; si llegó otro aviso mientras tanto, se vuelve a pedir */
  async pull() {
    if (this.busy) return; this.busy = true;
    try { while (!this.closed && this.room?.playing && this.seen !== this.room.rev) { const want = this.room.rev, g = await call(`/${this.code}/partida`, { token: this.token }); if (!g.state) { await new Promise(ok => setTimeout(ok, 1500)); continue; } this.take(g); if (this.seen !== want && this.seen === this.room.rev) break; } } finally { this.busy = false; }
  }
  take(g) {
    const before = this.state; this.state = g.state; this.plans = g.plans; this.seen = g.rev;
    /* Mismo turno: valen las órdenes que hay aquí, que pueden ir por delante de las del servidor */
    if (!before || before.turn !== g.state.turn || before.over || g.state.over || !this.orders[this.me]) { this.orders = { [this.me]: g.orders }; this.sent = JSON.stringify(g.orders); } else this.prune();
    this.on.game(before);
  }
  /* Copia las órdenes al servidor cuando cambian. Si rechaza alguna, manda su lista */
  sync() {
    if (this.sending || this.closed || !this.state || this.state.over) return; const list = this.orders[this.me], text = JSON.stringify(list), turn = this.state.turn; if (!list || text === this.sent) return;
    this.sending = this.act('ordenes', { turn, list }).then(r => {
      this.sending = null; if (this.state?.turn !== turn) return; if (r.ok) { this.sent = text; if (r.lost && JSON.stringify(this.orders[this.me]) === text) { this.orders[this.me] = r.orders; this.sent = JSON.stringify(r.orders); this.on.game(this.state); } this.sync(); } else if (!r.status) setTimeout(() => this.sync(), 2000);
    });
  }
  async settle() { for (let i = 0; i < 5 && this.sending; i++) { await this.sending; } }
  async command(c, cmd) {
    this.sync(); await this.settle(); const turn = this.state.turn, r = await this.act('mando', { turn, cmd }); if (!r.ok) return { ok: false, error: r.error };
    if (r.game && r.game.state.turn === this.state.turn) { this.state = r.game.state; this.plans = r.game.plans; this.seen = r.game.rev; this.prune(); } return r.result;
  }
  async finish(c, done = !this.done) { this.sync(); await this.settle(); return this.act('terminar', { turn: this.state.turn, done }); }
  resolve() { throw new Error('En línea, el turno lo resuelve el servidor.'); }
}
