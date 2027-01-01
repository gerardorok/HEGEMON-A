/* Jugadores de mentira para medir la dificultad. Solo usan lo que la interfaz enseña a una persona.
   · novato: una persona en sus primeras partidas. Gasta a ojo, hace una o dos cosas por turno, acepta lo que le ofrecen, ataca en cuanto ve un 60 % sin mirar si podrá conservarlo y se defiende una de cada dos veces.
   · pasivo: invierte, investiga, construye algo y firma lo que le ofrecen, pero nunca ataca ni se defiende.
   · corriente: además pide tratados que ve posibles, se defiende con la mejor opción cuando le avisan y ataca si el éxito es del 80 % o más.
   · aconsejado: aplica cada turno todo lo que sugiere el gabinete y, además, se defiende y negocia como el corriente.
   · experto: la IA que más sabe (LEVELS.gabinete) en el lugar de la persona, con sus guerras y sus maniobras. */
import { TECH_LIST } from '../src/datos/tecnologias.js';
import { evaluate, initiatives } from '../src/ia/diplomatico.js';
import { decide } from '../src/ia/estratega.js';
import { advise, pending } from '../src/ia/asesor.js';
import * as M from '../src/motor/index.js';

/* Con MERCENARIOS=1, todos contratan: en cada guerra, al más caro que puedan pagar y que tenga algo que hacer */
const WANT = ['napoleon', 'suntzu', 'toretto', 'escobar', 'juana', 'rambo', 'bolivar', 'che', 'zapata', 'villa', 'chapulin'];
function recruit(h, c) {
  if (process.env.MERCENARIOS !== '1') return; const s = h.state;
  for (const x of [...M.enemies(s, c), ...h.orders[c].filter(o => o.t === 'guerra').map(o => o.target)]) for (const id of WANT) { if (id === 'toretto' && M.allies(s, c).length < 2) continue; if (h.addOrder(c, { t: 'contratar', id, target: x }).ok) break; }
}
const AREAS = ['eco', 'tec', 'dip', 'inf', 'mil', 'int'];
export const PLAYERS = ['novato', 'pasivo', 'corriente', 'aconsejado', 'experto'];

/* No usa nada que haya que buscar: ni espías, ni presión, ni favores, ni mercado. Firma negocios, usa su habilidad y guarnece lo tomado solo de vez en cuando */
export function novice(h, c, mem) {
  const add = o => h.addOrder(c, o).ok, orders = () => h.orders[c];
  for (const p of [...h.state.proposals]) if (p.to === c && h.state.proposals.includes(p)) h.command(c, { t: 'responder', id: p.id, accept: !['guerra', 'dinero', 'tropas'].includes(p.kind) });
  const s = h.state, t = s.turn; if (!s.countries[c].alive) return;
  /* Cada tres turnos prueba a pedirle algo a un vecino, sin saber si aceptará */
  if (t % 3 === 0) { const near = M.TOUCH[c].filter(x => s.countries[x].alive && !M.atWar(s, c, x)), x = near[(t / 3) % near.length | 0], kind = ['comercio', 'pacto', 'alianza'][(t / 3) % 3 | 0]; if (x && !M.checkCommand(s, c, { t: 'proponer', to: x, kind, terms: {} })) h.command(c, { t: 'proponer', to: x, kind, terms: {} }); }
  for (const x of M.enemies(s, c)) if (t - M.rel(s, c, x).war.since > 6 && !M.checkCommand(s, c, { t: 'proponer', to: x, kind: 'paz', terms: { winner: null } })) { h.command(c, { t: 'proponer', to: x, kind: 'paz', terms: { winner: null } }); break; }
  const st = h.state; for (const p of M.controlled(st, c)) if (st.provinces[p].occupier === c) add({ t: 'anexionar', prov: p });
  const risk = M.dangers(st, c, orders())[0]; if (risk && t % 2) { const o = M.defenseOptions(st, c, risk.pid, orders()).find(x => !x.off && x.k !== 'replegar'); if (o) for (const x of o.orders) add(x); }
  if (t >= 5) { const foes = M.enemies(st, c); let best = null;
    for (const id of Object.keys(st.provinces)) { const foe = M.controller(st, id); if (foe === c || M.rel(st, c, foe).treaty || (foes.length ? !foes.includes(foe) : t < 7 || M.warCheck(st, c, foe))) continue;
      for (const n of M.NEIGHBORS[id]) { if (n.sea || M.controller(st, n.id) !== c) continue; const k = st.provinces[n.id].troops - (M.budget(st, c, orders()).used[n.id] || 0) - 1; if (k < 2) continue; const q = M.odds(st, c, id, [{ from: n.id, n: k }]).odds; if (q >= 0.6 && q > (best?.q ?? 0)) best = { id, foe, from: n.id, k, q }; } }
    if (best && (M.atWar(st, c, best.foe) || add({ t: 'guerra', target: best.foe }))) add({ t: 'atacar', from: best.from, to: best.id, n: best.k }); }
  for (const x of TECH_LIST) if (add({ t: 'investigar', id: x.id })) break;
  if (t % 3 === 1) { for (const d of M.dealOffers(st, c)) if (add({ t: 'negocio', id: d.id })) break; add({ t: 'habilidad', target: M.aliveIds(st).find(x => x !== c && !M.powerCheck(st, c, x)) }); }
  /* Lo que le queda va a lo que le apetece ese turno: tropas, una obra o un ministerio */
  const front = M.controlled(st, c).filter(p => M.NEIGHBORS[p].some(n => M.controller(st, n.id) !== c)).sort((a, b) => st.provinces[a].troops - st.provinces[b].troops)[0] ?? M.CAPITAL[c];
  const wants = [() => add({ t: 'reclutar', prov: front, n: 3 }) || add({ t: 'reclutar', prov: M.CAPITAL[c], n: 2 }), () => { const work = ['fab', 'ext', 'pol'][mem.k % 3], at = M.controlled(st, c).find(p => !M.workCheck(st, c, p, work)); return !!at && add({ t: 'construir', prov: at, work }); }, () => add({ t: 'invertir', area: AREAS[mem.k % 6] })];
  for (let i = 0, done = 0; i < 3 && done < 2; i++) if (wants[(t + i) % 3]()) done++; mem.k++;
}
export function ordinary(h, c, mem, active, advised) {
  const s = h.state, add = o => h.addOrder(c, o).ok, orders = () => h.orders[c], purse = () => M.budget(s, c, orders());
  for (const p of [...s.proposals]) if (p.to === c && s.proposals.includes(p)) h.command(c, { t: 'responder', id: p.id, accept: !M.REQUESTS.includes(p.kind) || p.kind !== 'guerra' });
  if (active) {
    /* Pide lo que el juego le dice que aceptarían: dos gestiones por turno */
    let asks = 2;
    for (const kind of ['comercio', 'pacto', 'alianza']) for (const x of M.others(c)) {
      if (!asks || !s.countries[x].alive || !(M.TOUCH[c].includes(x) || kind === 'comercio') || h.state.turn - (mem[x + kind] ?? -9) < 5) continue;
      if (M.checkCommand(s, c, { t: 'proponer', to: x, kind, terms: {} }) || evaluate(s, x, { from: c, to: x, kind, terms: {} }).score < 0) continue;
      mem[x + kind] = s.turn; asks--; h.command(c, { t: 'proponer', to: x, kind, terms: {} });
    }
    for (const x of M.enemies(s, c)) for (const winner of [c, null]) if (!M.checkCommand(s, c, { t: 'proponer', to: x, kind: 'paz', terms: { winner } }) && (winner === c || s.turn - M.rel(s, c, x).war.since > 5) && evaluate(s, x, { from: c, to: x, kind: 'paz', terms: { winner } }).score >= 0) { h.command(c, { t: 'proponer', to: x, kind: 'paz', terms: { winner } }); break; }
  }
  const st = h.state;
  if (!st.countries[c].alive) return;
  if (active) recruit(h, c);
  for (const p of M.controlled(st, c)) if (st.provinces[p].occupier === c) add({ t: 'anexionar', prov: p });
  if (active) {
    for (const m of M.dangers(st, c, orders()).slice(0, 3)) {
      const o = M.defenseOptions(st, c, m.pid, orders()).filter(x => !x.off && x.k !== 'replegar').sort((a, b) => b.hold - a.hold)[0];
      if (o) for (const x of o.orders) add(x);
    }
    let raids = advised ? 0 : 2;
    for (const id of Object.keys(st.provinces)) {
      const foe = M.controller(st, id); if (!raids || foe === c || M.rel(st, c, foe).treaty) continue;
      const war = M.atWar(st, c, foe); if (!war && (st.turn < 4 || M.enemies(st, c).length || M.warCheck(st, c, foe))) continue;
      const used = purse().used, parts = M.NEIGHBORS[id].filter(n => !n.sea && M.controller(st, n.id) === c).map(n => ({ from: n.id, n: st.provinces[n.id].troops - (used[n.id] || 0) - (n.id === M.CAPITAL[c] ? 3 : 1) })).filter(x => x.n > 0);
      if (!parts.length || M.odds(st, c, id, parts).odds < 0.8) continue;
      if (!war && !orders().some(o => o.t === 'guerra' && o.target === foe) && !add({ t: 'guerra', target: foe })) continue;
      let ok = true; for (const p of parts) ok = add({ t: 'atacar', from: p.from, to: id, n: p.n }) && ok; raids--;
    }
  }
  if (advised) { for (const tip of advise(st, c)) if (pending(st, c, [tip], orders()).length) for (const o of tip.orders) add(o); return; }
  for (const t of TECH_LIST) if (add({ t: 'investigar', id: t.id })) break;
  for (const d of M.dealOffers(st, c)) if (add({ t: 'negocio', id: d.id })) break;
  add({ t: 'habilidad', target: M.aliveIds(st).find(x => x !== c && !M.powerCheck(st, c, x)) });
  /* Una obra por turno: explotación si faltan recursos, fábrica si sobran */
  const res = M.economyReport(st, c).res, work = st.countries[c].res + res * 2 < 12 ? 'ext' : 'fab';
  const at = M.controlled(st, c).filter(p => !M.workCheck(st, c, p, work)).sort((a, b) => M.workBase(b, work) - M.workBase(a, work))[0];
  if (at && (active || st.turn % 2)) add({ t: 'construir', prov: at, work });
  if (M.holdsCapital(st, c)) add({ t: 'reclutar', prov: M.CAPITAL[c], n: active ? 2 : 1 });
  for (let i = 0; i < 6; i++) if (add({ t: 'invertir', area: AREAS[(mem.k + i) % 6] })) { mem.k += i + 1; break; }
}
/* La persona juega como la IA del nivel Extremo: mismas órdenes y mismas gestiones */
export function expert(h, c, mem) {
  const s = h.state; for (const p of [...s.proposals]) if (p.to === c && s.proposals.includes(p)) h.command(c, { t: 'responder', id: p.id, accept: evaluate(asAI(s, c, mem), c, { from: p.from, to: c, kind: p.kind, terms: p.terms }).score >= 0 });
  if (h.state.countries[c].alive) for (const m of initiatives(asAI(h.state, c, mem), c)) { const { value, ...cmd } = m; (mem.ai ??= {}).asked ??= {}; if (cmd.kind) mem.ai.asked[cmd.to + cmd.kind] = s.turn; h.command(c, cmd); }
  const st = h.state; if (!st.countries[c].alive) return;
  recruit(h, c);
  const r = decide(asAI(st, c, mem), c); mem.ai = { ...r.memory, asked: mem.ai?.asked }; for (const o of r.orders) h.addOrder(c, o);
}
const asAI = (s, c, mem) => { const x = M.clone(s); x.countries[c].ai = { personality: 'comercial', difficulty: 'gabinete', active: true, memory: mem.ai ?? {} }; return x; };
