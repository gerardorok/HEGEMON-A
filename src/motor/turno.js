/* Motor de turnos: resuelve a la vez las órdenes de todos en un orden fijo. Función pura: no modifica el estado recibido. */
import { B } from '../datos/balance.js';
import { COUNTRY_IDS, } from '../datos/paises.js';
import { clone, createGame, controller, emit, aliveIds, reading, round1 } from './estado.js';
import { economyReport, collect, marketTick } from './economia.js';
import { sanitize, orderCost } from './ordenes.js';
import { declareWar, breakTreaty, diplomacyTick, warCheck } from './diplomacia.js';
import { resolveBattles, bombard, blockade, assigned, ARMS } from './militar.js';
import { applyPower } from './habilidades.js';
import { startStudy, studyTick } from './investigacion.js';
import { runOp } from './inteligencia.js';
import { dealOffers, signDeal, dealsTick } from './negocios.js';
import { dealSecrets, secretsTick } from './secretos.js';
import { annex, annexCheck, resistance, census, evacuate } from './territorio.js';
import { checkVictory } from './objetivos.js';
import { rel, atWar } from './estado.js';
import { build } from './obras.js';
import { leave, lift, sanction, sanctionCheck } from './presion.js';
import { closeSummit, openSummit } from './cumbre.js';
import { dismiss, hire, mercsAct, mercsGuard } from './mercenarios.js';

export function newGame(cfg) {
  const s = createGame(cfg);
  dealSecrets(s);
  for (const c of COUNTRY_IDS) s.countries[c].baseIncome = economyReport(s, c).gross;
  emit(s, 'inicio', 'informativa', 2, { who: [...s.config.humans] });
  return s;
}

/* ordersBy = { MEX: [...], … } · devuelve { state, events } */
export function resolveTurn(prev, ordersBy) {
  if (prev.over) return { state: prev, events: [], rejected: {} };
  const s = clone(prev), first = s.nextId, plan = {}, rejected = {};
  const ids = aliveIds(s);
  reading(s, () => { for (const c of ids) { const r = sanitize(s, c, ordersBy[c]); plan[c] = r.ok; if (r.bad.length) rejected[c] = r.bad; } });
  const each = (t, fn) => { for (const c of ids) for (const o of plan[c]) if (o.t === t) fn(c, o); };

  /* 1 · Mercenarios, rupturas, sanciones y declaraciones de guerra */
  each('contratar', (c, o) => { hire(s, c, o.id, o.target); });
  each('salir', c => { leave(s, c); }); each('levantar', (c, o) => { lift(s, c, o.target); });
  each('romper', (c, o) => { const r = rel(s, c, o.target); if (o.kind === 'comercio' ? r.trade : r.treaty === o.kind) breakTreaty(s, c, o.target, o.kind); });
  each('sancionar', (c, o) => { if (!sanctionCheck(s, c, o.target)) sanction(s, c, o.target); });
  const surprises = new Set();
  each('guerra', (c, o) => {
    if (atWar(s, c, o.target) || (s.countries[c].ai && warCheck(s, c, o.target))) return;      // otra declaración de este mismo turno ya llenó el cupo de guerras contra esa persona
    const surprise = plan[c].some(a => a.t === 'atacar' && controller(s, a.to) === o.target);
    declareWar(s, c, o.target, { surprise });
    if (surprise) surprises.add(c + '>' + o.target);
  });

  /* 2 · Pagos: mercado, inversión, obras, reclutas y suministros. Los negocios se firman con las condiciones que se vieron */
  const signed = {}; let flow = 0;
  each('negocio', (c, o) => { signed[c] = dealOffers(s, c).find(d => d.id === o.id); });
  each('comprar', (c, o) => { flow += o.n; }); each('vender', (c, o) => { flow -= o.n; });
  for (const c of ids) for (const o of plan[c]) {
    const k = orderCost(s, c, o), st = s.countries[c];
    if (k) { st.money = round1(st.money - k.money); st.res = round1(st.res - k.res); }
  }

  for (const c in signed) if (signed[c]) signDeal(s, c, signed[c]);
  each('habilidad', (c, o) => { applyPower(s, c, o.target || null); });       // sus efectos ya cuentan en los combates de este turno
  each('investigar', (c, o) => { startStudy(s, c, o.id); });

  /* 3 · Movimientos y medidas de emergencia: todo llega antes del combate */
  each('mover', (c, o) => { s.provinces[o.from].troops -= o.n; });
  const fresh = {}, arrive = (p, n) => { s.provinces[p].troops += n; fresh[p] = (fresh[p] || 0) + n; };
  each('mover', (c, o) => { arrive(o.to, o.n); });
  each('movilizar', (c, o) => { arrive(o.prov, o.n); });
  each('resistir', (c, o) => { s.provinces[o.prov].stand = true; });

  /* 4 · Combates */
  const attacks = [];
  each('atacar', (c, o) => { if (atWar(s, c, controller(s, o.to))) attacks.push({ c, from: o.from, to: o.to, n: o.n }); });
  const aid = {}, idle = Object.fromEntries(ids.map(c => [c, Object.fromEntries(ARMS.map(a => [a, s.countries[c][a] - assigned(plan[c], a)]))]));
  each('apoyo', (c, o) => { ((aid[o.to] ??= {})[c] ??= { air: 0, navy: 0 })[o.arm] += o.n; });
  resolveBattles(s, attacks, surprises, aid, idle, fresh);
  each('bombardeo', (c, o) => { const foe = controller(s, o.to); if (atWar(s, c, foe)) bombard(s, c, o.to, Math.min(o.n, s.countries[c].air), { air: Math.min(idle[foe].air, s.countries[foe].air) }); });
  each('bloqueo', (c, o) => { if (atWar(s, c, o.target)) blockade(s, c, o.target, Math.min(o.n, s.countries[c].navy), { navy: Math.min(idle[o.target].navy, s.countries[o.target].navy) }); });
  for (const pid in s.provinces) delete s.provinces[pid].stand;
  mercsAct(s);

  /* 5 · Territorio: anexiones, resistencia, obras y reclutas */
  each('anexionar', (c, o) => { if (!annexCheck(s, c, o.prov)) annex(s, c, o.prov); });
  resistance(s);
  each('fortificar', (c, o) => { if (controller(s, o.prov) === c) s.provinces[o.prov].fort = Math.min(B.fort.max, s.provinces[o.prov].fort + 1); });
  each('construir', (c, o) => { if (controller(s, o.prov) === c) build(s, o.prov, o.work); });
  each('reclutar', (c, o) => {
    if (controller(s, o.prov) === c) s.provinces[o.prov].troops += o.n;
    else { const p = s.provinces[o.prov], keep = p.troops; p.troops = o.n; evacuate(s, o.prov, c); p.troops = keep; }   // cayó en combate: se incorporan en la provincia más cercana
  });
  each('equipar', (c, o) => { s.countries[c][o.arm] += o.n; });
  each('espiar', (c, o) => { if (s.countries[c].alive) runOp(s, c, o.op, o.target); });
  each('invertir', (c, o) => { s.countries[c].dev[o.area]++; emit(s, 'inversion', 'economica', 1, { who: [c], area: o.area, level: s.countries[c].dev[o.area] }, [c]); });
  for (const pid in s.provinces) { const p = s.provinces[pid]; if (p.battleTurn !== s.turn && p.since !== s.turn) p.entrench = Math.min(B.entrench.max, p.entrench + 1); }
  census(s);

  /* 6 · Economía */
  for (const c of aliveIds(s)) { dealsTick(s, c); studyTick(s, c); collect(s, c); }
  marketTick(s, flow);

  /* 7 · Cumbre, diplomacia, objetivos y final */
  const votes = {}; each('votar', (c, o) => { votes[c] = { v: o.v, push: !!o.push }; }); closeSummit(s, votes);
  diplomacyTick(s);
  secretsTick(s); dismiss(s);
  checkVictory(s);
  const events = s.log.filter(e => e.id >= first);
  /* Una partida sin final no puede crecer sin fin: de lo antiguo se guardan las batallas y lo importante */
  if (s.log.length > B.archive * 1.5) { const cut = s.log.length - B.archive; s.log = s.log.filter((e, i) => i >= cut || e.kind === 'batalla' || e.imp === 3); }
  if (!s.over) { s.turn++; openSummit(s); mercsGuard(s); }
  return { state: s, events, rejected };
}
