/* Anfitrión de la partida: reúne órdenes, llama a la IA y resuelve. En línea vive en el servidor, dentro de una sala (sala.js):
   los clientes solo envían órdenes y mandos, y reciben lo que les toca ver (vista.js). */
import * as M from '../motor/index.js';
import { DIFFICULTIES } from '../datos/balance.js';
import { decide } from '../ia/estratega.js';
import { initiatives, evaluate, recruits } from '../ia/diplomatico.js';
import { COUNTRIES } from '../datos/paises.js';

const MAX_HUMAN_OFFERS = 3;   // ofertas nuevas de la IA que recibe un humano por turno

export class Host {
  constructor(state) {
    this.state = state;
    this.orders = {};          // órdenes planificadas de cada humano
    this.ready = new Set();
    this.away = new Set();     // personas sin conexión: un regente lleva sus asuntos mientras tanto
  }
  static create(config) { const h = new Host(M.newGame(config)); h.openTurn(); return h; }

  /* Comienzo de turno: las IA negocian. El orden rota para que nadie hable siempre primero. */
  openTurn() {
    const s = this.state;
    this.orders = Object.fromEntries(s.config.humans.map(h => [h, []]));
    this.ready.clear();
    if (s.over) return;
    const ids = M.aliveIds(s), offers = {};
    for (let i = 0; i < ids.length; i++) {
      const c = ids[(i + s.turn) % ids.length], st = s.countries[c];
      if (!st.ai) continue;
      for (const cmd of M.reading(s, () => initiatives(s, c))) {
        if (cmd.t !== 'proponer') { this.command(c, cmd); continue; }
        if (M.checkCommand(s, c, cmd)) continue;                                // otro acuerdo de esta misma ronda ya lo impide: lo intentará más adelante
        const human = s.countries[cmd.to].human;
        if (human && cmd.kind === 'ultimatum' && s.proposals.some(p => p.to === cmd.to && p.kind === 'ultimatum')) continue;      // de uno en uno
        if (human && cmd.kind !== 'paz' && cmd.kind !== 'ultimatum' && (offers[cmd.to] = (offers[cmd.to] || 0) + 1) > MAX_HUMAN_OFFERS) continue;
        (st.ai.memory.asked ??= {})[cmd.to + cmd.kind] = s.turn;
        this.command(c, { t: cmd.t, to: cmd.to, kind: cmd.kind, terms: cmd.terms });
      }
    }
  }

  /* Mando diplomático inmediato. Si el destinatario es una IA, contesta en el acto. */
  command(c, cmd) {
    const s = this.state;
    if (cmd.t === 'ayuda') { const b = M.budget(s, c, this.orders[c] || []); cmd = { ...cmd, reserved: s.countries[c].money - b.money, reservedRes: s.countries[c].res - b.res }; }
    const list = cmd.t === 'coalicion' ? M.reading(s, () => recruits(s, c, cmd.target)) : null;
    const r = M.applyCommand(s, c, cmd);
    if (r.ok && cmd.t === 'proponer') {
      if (s.countries[cmd.to].ai) {
        const v = M.reading(s, () => evaluate(s, cmd.to, r.proposal));
        const worst = [...v.factors].sort((a, b) => a[1] - b[1])[0];
        const reply = M.applyCommand(s, cmd.to, { t: 'responder', id: r.proposal.id, accept: v.score >= 0, reason: worst?.[1] < 0 ? worst[0] : null });
        r.accepted = reply.accepted; r.verdict = v;
      } else M.emit(s, 'oferta', 'diplomatica', 2, { who: [c, cmd.to], proposal: r.proposal.id, treaty: cmd.kind, terms: cmd.terms || {} }, [cmd.to]);
    }
    /* Convocatoria: cada gobierno decide en el acto; a las personas les llega la invitación */
    if (r.ok && cmd.t === 'coalicion') {
      r.joined = list.filter(x => !M.joinCheck(s, x, r.bloc)); for (const x of r.joined) M.enter(s, x, r.bloc);
      const guests = s.config.humans.filter(h => h !== c && !M.joinCheck(s, h, r.bloc)); for (const h of guests) this.command(c, { t: 'proponer', to: h, kind: 'coalicion', terms: { bloc: r.bloc.id } });
      if (!r.joined.length && !guests.length) { M.unfound(s, r.bloc); return { ok: false, error: 'Nadie quiso sumarse.' }; }
    }
    if (r.ok && cmd.t === 'mediar') this.mediate(c, cmd, r);
    if (r.ok) this.prune();
    return r;
  }

  /* Mediación: cada parte dice si firmaría una paz blanca propuesta por c. Si una es una persona, le llega como oferta */
  mediate(c, { a, b }, r) {
    const s = this.state, terms = { winner: null, by: c }, says = [[a, b], [b, a]].filter(([x]) => s.countries[x].ai).map(([x, y]) => ({ c: x, ...M.reading(s, () => evaluate(s, x, { from: y, to: x, kind: 'paz', terms })) }));
    const no = says.find(v => v.score < 0), person = [a, b].find(x => !s.countries[x].ai); r.accepted = !no; r.no = no?.c || null; r.verdict = no || null; if (no) return;
    if (!person) return M.sign(s, a, b, 'paz', terms);
    const from = person === a ? b : a, k = M.applyCommand(s, from, { t: 'proponer', to: person, kind: 'paz', terms }); if (k.ok) M.emit(s, 'oferta', 'diplomatica', 2, { who: [from, person], proposal: k.proposal.id, treaty: 'paz', terms }, [person]);
  }

  /* Órdenes planificadas del turno */
  addOrder(c, o) {
    const error = M.checkOrder(this.state, c, o, this.orders[c]);
    if (error) return { ok: false, error };
    this.orders[c].push(o);
    return { ok: true };
  }
  removeOrder(c, i) { this.orders[c].splice(i, 1); return this.prune(); }
  /* Un cambio puede invalidar órdenes que dependían de él */
  prune() {
    const dropped = [];
    for (const c in this.orders) { const r = M.reading(this.state, () => M.sanitize(this.state, c, this.orders[c])); this.orders[c] = r.ok; dropped.push(...r.bad); }
    return dropped;
  }

  /* Un jugador da por terminado su turno; se resuelve cuando están todos (o cuando el reloj lo fuerza) */
  finish(c) { this.ready.add(c); return this.state.config.humans.every(h => this.ready.has(h) || !this.state.countries[h].alive); }

  resolve() {
    const s = this.state, plan = { ...this.orders };
    M.reading(s, () => { for (const c of M.aliveIds(s)) if (s.countries[c].ai) { const d = decide(s, c); plan[c] = d.orders; s.countries[c].ai.memory = d.memory; } });
    for (const c of this.away) if (s.countries[c].alive && !plan[c]?.length) plan[c] = this.regency(c);
    const r = M.resolveTurn(s, plan);
    this.state = r.state;
    this.lastPlan = plan;
    this.openTurn();
    return r;
  }
  /* Regente: defiende y administra el país de quien se desconectó sin dejar órdenes. No empieza guerras, no contrata y no firma nada en su nombre */
  regency(c) {
    const s = M.clone(this.state); s.countries[c].ai = { personality: COUNTRIES[c].personality, difficulty: 'gabinete', active: false, memory: {} };
    return M.reading(s, () => decide(s, c).orders).filter(o => !['guerra', 'sancionar', 'espiar', 'habilidad'].includes(o.t));
  }
  /* Alguien deja la partida para siempre: su país sigue, en manos de la máquina */
  abandon(c) {
    const s = this.state, st = s.countries[c]; if (!st?.human) return false;
    s.config.humans = s.config.humans.filter(h => h !== c); Object.assign(st, { human: false, mercs: [], ai: { personality: s.config.characters?.[c] || M.personalityFor(c, s.config.variant), difficulty: s.config.difficulty, active: true, memory: {} } });
    delete this.orders[c]; this.ready.delete(c); this.away.delete(c); s.proposals = s.proposals.filter(p => p.to !== c && p.from !== c); return true;
  }
  /* Gane quien gane, la persona puede seguir jugando sin meta, cerrar la partida cuando quiera y volver a retomarla */
  goOn(c) { if (!M.canGoOn(this.state, c)) return false; this.state = M.goOn(this.state); this.openTurn(); return true; }
  retire(c) { if (!M.canRetire(this.state)) return false; this.state = M.retire(this.state, c); this.orders = {}; return true; }
  save() { return JSON.stringify({ state: this.state, orders: this.orders }); }
  static load(text) {
    const d = JSON.parse(text);
    if (d.state) M.upgrade(d.state); if (d.state?.v !== M.VERSION) return null;
    d.state.config.rally ??= DIFFICULTIES[d.state.config.difficulty]?.rally ?? null; d.state.config.wary ??= DIFFICULTIES[d.state.config.difficulty]?.wary ?? 0;      // partidas de antes de las coaliciones
    const h = new Host(d.state); h.orders = d.orders; h.prune();
    return h;
  }
}
