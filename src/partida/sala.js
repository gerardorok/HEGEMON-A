/* Sala en línea: quién está, qué país lleva cada uno, el reloj, los mensajes y la partida. No sabe nada de la red: el servidor le pasa lo que pide cada persona,
   le dice la hora y quién sigue conectado, y ella contesta. Por eso se prueba sin abrir ni un puerto. */
import { DIFFICULTIES } from '../datos/balance.js';
import { COUNTRIES } from '../datos/paises.js';
import { clean, full, toConfig } from '../datos/reglas.js';
import * as M from '../motor/index.js';
import { Host } from './anfitrion.js';
import { readCommand, readOrders, tidyText } from './entrada.js';
import { tidyName } from './ajustes.js';
import { plansFor, viewFor } from './vista.js';

export const SEATS = 12, NAME = 18, TEXT = 240;
const LOG = 80, BURST = [6, 10e3], MIN = 30e3;
/* grace: quien se corta unos segundos (cambió de aplicación, entró en un túnel) sigue contando como presente */
export const TIMES = { grace: 45e3, seat: 3 * 60e3, lobby: 30 * 60e3, game: 24 * 3600e3 };
const fail = (error, status = 400) => ({ status, body: { ok: false, error } }), fine = (more = {}) => ({ status: 200, body: { ok: true, ...more } });
/* En línea siempre hay reloj (sin él, bastaría con que alguien se fuera a cenar) y no se puede pausar: por eso, si nadie lo toca, da más tiempo que jugando solo */
const rules = raw => { const x = clean(raw); x.seconds = x.seconds === 0 ? 300 : x.seconds ?? 180; return x; };

export class Room {
  /* key() da un texto imposible de adivinar; lo pone el servidor */
  constructor({ code, open = false, difficulty = 'normal', setup = {}, key, now = 0 }) {
    Object.assign(this, { code, open: !!open, difficulty: Object.hasOwn(DIFFICULTIES, difficulty) ? difficulty : 'normal', setup: rules(setup), key, seats: [], chat: [], host: null, rev: 1, deadline: null, left: null, idle: now, next: 1, said: 1, beat: 0 });
  }
  get playing() { return !!this.host; }
  get over() { return !!this.host?.state.over; }
  get boss() { return this.seats.find(x => x.boss) || null; }
  seat(token) { return typeof token === 'string' && token.length > 15 ? this.seats.find(x => x.token === token) || null : null; }
  alive(x) { return !!x.c && !!this.host?.state.countries[x.c].alive; }

  /* ── Entrar y salir ── */
  join(name, c, now) {
    if (this.playing) return fail('Esa partida ya empezó.', 409); if (this.seats.length >= SEATS) return fail('La sala está llena.', 409);
    const clean = tidyName(tidyText(name, NAME)).slice(0, NAME) || 'Sin nombre'; let n = clean, k = 2; while (this.seats.some(x => x.name.toLowerCase() === n.toLowerCase())) n = `${clean} ${k++}`;
    const x = { id: this.next++, token: this.key(), name: n, c: null, boss: !this.seats.length, on: false, gone: now, talk: [], peek: 0 };
    this.seats.push(x); if (this.free(c)) x.c = c; this.touch(); return fine({ code: this.code, token: x.token });
  }
  free(c, but = null) { return typeof c === 'string' && Object.hasOwn(COUNTRIES, c) && !this.seats.some(x => x.c === c && x !== but); }
  drop(x) {
    if (this.playing && x.c) { this.host.abandon(x.c); this.note(`${x.name} dejó la partida. Su país sigue a cargo de la máquina.`); }
    this.seats = this.seats.filter(y => y !== x); if (x.boss) this.crown(); this.touch(this.playing);
  }
  crown() { for (const y of this.seats) y.boss = false; const y = this.seats.find(y => y.on) || this.seats[0]; if (y) y.boss = true; }
  /* rev cambia con cualquier cosa de la sala; beat, solo con la partida: así un mensaje no obliga a pedirla entera otra vez */
  touch(game = false) { this.rev++; if (game) this.beat++; }
  note(text) { this.say(null, text); }
  say(x, text, to = null) { this.chat.push({ id: this.said++, from: x?.id ?? 0, name: x?.name ?? '', c: x?.c ?? null, to, text }); if (this.chat.length > LOG) this.chat.shift(); }

  /* ── Conexión ── el servidor avisa cuando alguien abre o pierde la línea */
  online(x, on, now) { if (x.on === on) return; x.on = on; if (!on) x.gone = now; this.touch(); }
  present(x, now) { return x.on || now - x.gone < TIMES.grace; }
  waiting(now) { return this.seats.filter(x => this.alive(x) && this.present(x, now) && !this.host.ready.has(x.c)); }

  /* ── Lo que puede pedir una persona sentada ── */
  act(x, what, d, now) {
    const s = this.host?.state, mine = x.c, lobby = !this.playing;
    switch (what) {
      case 'pais': if (!lobby) return fail('La partida ya empezó.', 409); if (d.c !== null && !this.free(d.c, x)) return fail('Ese país ya lo eligió otra persona.', 409); x.c = d.c; this.touch(); return fine();
      case 'reglas':
        if (!x.boss) return fail('Solo lo cambia quien creó la sala.', 403); if (!lobby) return fail('La partida ya empezó.', 409);
        if (Object.hasOwn(DIFFICULTIES, d.difficulty ?? '')) this.difficulty = d.difficulty; if (d.setup && typeof d.setup === 'object') this.setup = rules(d.setup); if (typeof d.open === 'boolean') this.open = d.open; this.touch(); return fine();
      case 'sacar': { const y = this.seats.find(y => y.id === d.id); if (!x.boss || !lobby || !y || y === x) return fail('No puedes sacar a esa persona.', 403); this.drop(y); return fine(); }
      case 'salir': this.drop(x); return fine();
      case 'empezar': return this.start(x, now);
      case 'mensaje': {
        const text = tidyText(d.text, TEXT), to = d.to ? this.seats.find(y => y.id === d.to) : null; if (!text) return fail('Escribe algo primero.'); if (d.to && !to) return fail('Esa persona ya no está.');
        x.talk = x.talk.filter(t => now - t < BURST[1]); if (x.talk.length >= BURST[0]) return fail('Más despacio: espera unos segundos.', 429); x.talk.push(now); this.say(x, text, to?.id ?? null); return fine();
      }
    }
    if (lobby) return fail('La partida no ha empezado.', 409);
    if (what === 'otra') { if (!x.boss || !s.over) return fail('Solo quien creó la sala, y al terminar.', 403); this.host = null; this.deadline = this.left = null; this.touch(true); return fine(); }
    if (what === 'seguir') { const c = s.over && this.seats.find(y => this.alive(y))?.c; if (!x.boss || !c || !this.host.goOn(c)) return fail('Esta partida no se puede seguir.', 403); this.deadline = now + this.seconds; this.touch(true); return fine(); }
    if (what === 'cerrar') { if (!x.boss || !mine || !this.host.retire(mine)) return fail('Solo quien creó la sala puede cerrar la partida.', 403); this.deadline = null; this.touch(true); return fine(); }
    if (!this.alive(x)) return fail('Tu país ya no está en el mapa.', 409);
    if (s.over) return fail('La partida ha terminado.', 409);
    if (d.turn !== s.turn) return fail('Ese turno ya se cerró.', 409);
    switch (what) {
      case 'ordenes': { const r = M.sanitize(s, mine, readOrders(d.list)); this.host.orders[mine] = r.ok; this.peeked(mine); return fine({ orders: r.ok, lost: r.bad.length }); }
      case 'mando': {
        const cmd = readCommand(d.cmd); if (!cmd) return fail('Mando no válido.'); const r = this.host.command(mine, cmd); if (!r.ok) return fail(r.error, 409); this.touch(true);
        return fine({ result: { ok: true, accepted: r.accepted, no: r.no, verdict: r.verdict ? { factors: r.verdict.factors } : null, joined: r.joined, bloc: r.bloc && { name: r.bloc.name }, asked: cmd.t === 'proponer' && !s.countries[cmd.to].ai } });
      }
      case 'terminar': d.done ? this.host.ready.add(mine) : this.host.ready.delete(mine); this.touch(); return fine();
    }
    return fail('No se reconoce esa acción.', 404);
  }
  get seconds() { return full(this.setup).seconds * 1000; }
  start(x, now) {
    if (!x.boss) return fail('Empieza quien creó la sala.', 403); if (this.playing) return fail('La partida ya empezó.', 409);
    const late = this.seats.find(y => !y.c); if (late) return fail(`${late.name} no ha elegido país.`, 409);
    const num = () => parseInt(this.key().replace(/[^0-9a-f]/g, '').slice(0, 8), 16) || 1;
    this.host = Host.create({ humans: this.seats.map(y => y.c), difficulty: this.difficulty, seed: num(), sealed: num(), ...toConfig(this.setup) });
    this.deadline = now + this.seconds; this.left = null; this.touch(true); return fine();
  }
  /* Quien espía a una persona ve cambiar sus planes */
  peeked(c) { const s = this.host.state; for (const y of this.seats) if (y.c && y.c !== c && this.alive(y) && M.informed(s, y.c, c)) y.peek++; }

  /* ── Reloj ── devuelve true si cambió algo. El turno se cierra cuando terminan todos los presentes o cuando se acaba el tiempo; si no queda nadie, el reloj se para */
  tick(now) {
    if (this.seats.some(x => x.on)) this.idle = now;
    if (!this.playing || this.over) {
      /* Fuera del juego no se espera a quien se fue: se libera su sitio, y si era quien mandaba en la sala, manda otra persona */
      const lost = this.playing ? [] : this.seats.filter(x => !x.on && now - x.gone > TIMES.seat); if (lost.length && lost.length < this.seats.length) { for (const x of lost) this.drop(x); return true; }
      if (this.boss && !this.present(this.boss, now) && this.seats.some(x => x.on)) { this.crown(); this.touch(); return true; } return false;
    }
    const here = this.seats.filter(x => this.alive(x) && this.present(x, now));
    if (!here.length) { if (this.deadline === null) return false; this.left = Math.max(0, this.deadline - now); this.deadline = null; this.touch(); return true; }
    if (this.deadline === null) { this.deadline = now + Math.max(MIN, this.left ?? this.seconds); this.left = null; this.touch(); return true; }
    if (this.waiting(now).length && now < this.deadline) return false;
    this.host.away = new Set(this.seats.filter(x => this.alive(x) && !this.present(x, now)).map(x => x.c));
    this.host.resolve(); this.deadline = this.over ? null : now + this.seconds; this.touch(true); return true;
  }
  stale(now) { return !this.seats.length || now - this.idle > (this.playing ? TIMES.game : TIMES.lobby); }

  /* ── Lo que se ve ── */
  face(now) { return { code: this.code, name: this.boss?.name ?? '', difficulty: this.difficulty, setup: this.setup, countries: this.seats.map(x => x.c).filter(Boolean), people: this.seats.length, seats: SEATS, playing: this.playing, now }; }
  view(x, now) {
    const s = this.host?.state;
    return {
      code: this.code, open: this.open, difficulty: this.difficulty, setup: this.setup, rev: `${this.beat}.${x.peek}`, playing: this.playing, turn: s?.turn ?? 0, over: this.over, now, deadline: this.deadline, me: x.id,
      people: this.seats.map(y => ({ id: y.id, name: y.name, c: y.c, boss: y.boss, on: this.present(y, now), done: !!s && this.host.ready.has(y.c), out: !!s && !this.alive(y) })),
      chat: this.chat.filter(m => !m.to || m.to === x.id || m.from === x.id)
    };
  }
  game(x) { const s = this.host?.state; return s ? { state: viewFor(s, x.c), orders: this.host.orders[x.c] ?? [], plans: plansFor(s, x.c, this.host.orders), rev: `${this.beat}.${x.peek}` } : null; }

  /* ── Guardado ── para que un reinicio del servidor no se lleve la partida */
  save() { const { key, host, ...rest } = this; return JSON.stringify({ ...rest, game: host && { state: host.state, orders: host.orders, ready: [...host.ready] } }); }
  static load(text, key, now) {
    const { game, ...d } = JSON.parse(text), r = new Room({ ...d, key, now }); Object.assign(r, d, { key, idle: now });
    for (const x of r.seats) Object.assign(x, { on: false, gone: now, talk: [] });
    if (game) { r.host = Host.load(JSON.stringify(game)); if (!r.host) return null; r.host.ready = new Set(game.ready); if (r.deadline !== null) r.deadline = Math.max(r.deadline, now + MIN); }
    return r;
  }
}
