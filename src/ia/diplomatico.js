/* IA · diplomacia: evalúa ofertas, decide si acude a una llamada y propone acuerdos. */

import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import { COUNTRIES } from '../datos/paises.js';
import * as M from '../motor/index.js';
import { temperOf, regionOf } from '../datos/temperamentos.js';
import { analyze, resistanceOf } from './analisis.js';
import { zeal } from './coalicion.js';

/* Lo que una IA ve del tablero, una sola vez por lectura */
const look = (s, me) => M.once(s, 'mirada' + me, () => analyze(s, me));

/* Puntúa una oferta de x desde el punto de vista de me. Acepta con score ≥ 0. Los factores explican el porqué. */
export function evaluate(s, me, offer, ctx = look(s, me)) {
  const x = offer.from === me ? offer.to : offer.from;
  const r = M.rel(s, me, x), { P, power, st } = ctx, f = [];
  const add = (why, v) => { if (Math.abs(v) >= 0.5) f.push([why, Math.round(v)]); };
  const mem = st.ai.memory, planned = mem.plan?.target === x;
  const force = power(x) / Math.max(1, power(me));

  if (offer.kind === 'paz') return evaluatePeace(ctx, x, offer.terms || {});
  if (M.REQUESTS.includes(offer.kind)) return evaluateFavor(ctx, x, offer);
  const T = temperOf(me), other = s.countries[x], terms = offer.terms || {};
  if (offer.kind === 'ultimatum') return evaluateThreat(ctx, x, terms);
  if (offer.kind === 'prestamo' || offer.kind === 'credito') evaluateLoan(ctx, x, offer, add);
  if (offer.kind === 'coalicion') evaluateBloc(ctx, x, s.blocs.find(b => b.id === terms.bloc)?.target ?? terms.target, add);
  if (offer.kind === 'secreto') evaluatePlot(ctx, x, terms.against, add);
  /* Temperamento nacional: vale gobierne quien gobierne */
  if (T[offer.kind]) add(T.name, T[offer.kind]);
  if (T.region && regionOf(me) === regionOf(x)) add('Son de la misma región', T.region);
  if (T.fame) add('Le importa la reputación', (other.reputation - 60) * T.fame);
  if (T.grudge) add('No olvida lo que pasó', -4 * sins(s, me, x));
  if (!['alianza', 'pacto', 'comercio'].includes(offer.kind)) { if (x === ctx.leader && ctx.heat > 0.1 && offer.kind !== 'credito') add(s.endless ? 'Ya manda en medio continente' : 'Va ganando la partida', -8 - 22 * ctx.heat); return { score: f.reduce((a, p) => a + p[1], 0), factors: f }; }
  if (offer.kind === 'alianza') {
    add('Confianza', r.trust - 67);
    add('Carácter', P.sociable);
    add('Ya tiene aliados', -9 * ctx.friends.length);
    add('Le promete a demasiados', -8 * Math.max(0, M.allies(s, x).length - M.allianceFit(s, x) + 1));
    add('Enemigos comunes', 14 * M.enemies(s, x).filter(e => M.atWar(s, me, e)).length);
    add('Guerras ajenas', -9 * M.enemies(s, x).filter(e => !M.atWar(s, me, e)).length);
    if (force > 1.2) add('Un aliado fuerte conviene', 6);
    if (st.secret.id === 'aliados' && !st.secret.done) add('Busca socios', 8);
    if (ctx.heat && x !== ctx.leader) add('Unirse frente al líder', 10 * ctx.heat);
    if (s.countries[x].reputation < 45) add('Mala reputación', -(45 - s.countries[x].reputation) * 0.8);
    const danger = strongestThreat(ctx);
    if (danger && danger !== x && M.TOUCH[x].includes(danger)) add('Vecino temido en común', 7);
  } else if (offer.kind === 'pacto') {
    add('Confianza', r.trust - 50);
    add('Carácter', P.sociable * 0.6);
    add('Respeto a su ejército', Math.max(-6, Math.min(16, (force - 1) * 11)));
    if (P.agg > 1 && force < 0.6 && ctx.contact[x]) add('Lo ve como presa', -11 * P.agg);
  } else if (offer.kind === 'comercio') {
    add('Confianza', r.trust - 38);
    add('Carácter', P.sociable * 0.8 + (P.eco - 1) * 12);
    add('Ya comercia con muchos', -8 * Math.max(0, M.tradePartners(s, me).length - M.tradeSlots(s, me) + 1));
    add('Un socio más entre muchos', -5 * Math.max(0, M.tradePartners(s, x).length - M.tradeSlots(s, x)));
    if (st.secret.id === 'feria' && !st.secret.done) add('Colecciona tratados', 10);
  }
  if (ctx.rush.has(x)) add('Está por ganar la partida', -45); else if (x === ctx.leader && ctx.heat > 0.1) add(s.endless ? 'Ya manda en medio continente' : 'Va ganando la partida', -8 - 26 * ctx.heat);
  if (planned) add('Tiene otros planes', -45);
  if (!st.ai.active && offer.kind === 'alianza') add('Prefiere la neutralidad', -30);
  return { score: f.reduce((a, p) => a + p[1], 0), factors: f };
}

/* Agravios de x que recuerda el historial */
const SINS = new Set(['guerra', 'traicion', 'ruptura', 'abandono', 'impago', 'espias', 'plantado', 'ultimatum']);
export const sins = (s, me, x) => M.rel(s, me, x).past.filter(k => k.by === x && SINS.has(k.k)).length;

/* x amenaza: ¿sale más caro ceder o plantarse? */
function evaluateThreat(ctx, x, terms) {
  const { s, me, P, power } = ctx, f = [], add = (why, v) => { if (Math.abs(v) >= 0.5) f.push([why, Math.round(v)]); }, T = temperOf(me), force = power(x) / Math.max(1, power(me)), belief = M.credit(s, x);
  add(force > 1 ? 'Le teme a su ejército' : 'Su ejército no asusta', Math.max(-20, Math.min(32, (force - 1) * 24)) * (force > 1 ? belief : 1)); if (belief < 1) add('Ya ha amenazado en falso', -8 * (1 - belief) / B.ultimatum.bluff);
  add('Amor propio', -6 - P.agg * 9); if (T.threat) add(T.name, T.threat); add('Tiene otros frentes', 6 * ctx.foes.length); add('Tiene quien lo defienda', -6 * ctx.friends.filter(a => M.inContact(s, a, x)).length);
  if (terms.want === 'tributo') add('Lo que tendría que pagar', -14 * M.demandSum(s, x, me) / Math.max(8, ctx.eco.gross));
  if (terms.want === 'paz') { const v = evaluatePeace(ctx, terms.against, { winner: null }).score; add(v > 0 ? 'También quería la paz' : 'Tendría que dejar una guerra que le conviene', Math.max(-18, Math.min(14, v * 0.6))); }
  if (terms.want === 'ruptura') add('Aprecia a ese socio', -6 - Math.max(0, M.rel(s, me, terms.against).trust - 45) * 0.5);
  return { score: f.reduce((a, p) => a + p[1], 0), factors: f };
}
function evaluateLoan(ctx, x, offer, add) {
  const { s, me, P } = ctx, r = M.rel(s, me, x), gives = offer.kind === 'prestamo';
  if (!gives) { const t = M.loanTerms(s, x, me); add(ctx.wealth < 0.8 ? 'Necesita dinero' : 'No necesita dinero', Math.max(-20, Math.min(16, (0.9 - ctx.wealth) * 20))); add('Confianza', (r.trust - 45) * 0.4); add('Intereses', -t.rate * 20); add('Ya tiene deudas', -10 * M.debtsOf(s, me).length); return; }
  add('Confianza', r.trust - 50); add(ctx.wealth > 1 ? 'Tiene dinero de sobra' : 'Anda corto de dinero', Math.max(-20, Math.min(14, (ctx.wealth - 0.9) * 16))); add('Carácter', (P.eco - 1) * 12 + P.sociable * 0.5);
  add('No le pagó otra vez', -22 * r.past.filter(k => k.k === 'impago' && k.by === x).length); add('Ya debe a otros', -8 * M.debtsOf(s, x).length); add('Tiene su propia guerra', -8 * ctx.foes.length);
}
/* ¿Entra en una coalición contra t? */
function evaluateBloc(ctx, x, t, add) {
  const { s, me, power } = ctx; if (!t) return add('Nadie contra quien unirse', -99); const r = M.rel(s, me, t), risk = M.danger(s, t);
  add('Confianza en quien lo pide', (M.rel(s, me, x).trust - 50) * 0.5); add(r.trust < 50 ? 'No se fía del señalado' : 'Se lleva bien con el señalado', (50 - r.trust) * 0.6);
  add(s.endless ? 'El señalado manda demasiado' : 'El señalado puede ganar', 30 * Math.max(0, risk - 0.3) * zeal(s, me, t).contain); add('Mala fama del señalado', Math.max(0, 50 - s.countries[t].reputation) * 0.5); if (M.atWar(s, me, t)) add('Ya pelea contra él', 22);
  const force = power(t) / Math.max(1, power(me)); if (ctx.contact[t]) add('Lo tiene al lado', -Math.max(0, Math.min(12, (force - 1.5) * 6))); else add('Le queda lejos', -6);
  if (r.trade) add('Comercia con él', -6 - 40 * M.dependence(s, me, t)); add('Prefiere no meterse', -6); if (!s.countries[me].ai?.active) add('Prefiere la neutralidad', -14);
}
/* ¿Se reparte un ataque a t? */
function evaluatePlot(ctx, x, t, add) {
  const { s, me, P, power } = ctx, r = M.rel(s, me, t);
  add('Confianza en quien lo pide', (M.rel(s, me, x).trust - 50) * 0.8); add(r.trust < 50 ? 'Tampoco lo soporta' : 'Se lleva bien con él', (50 - r.trust) * 0.5); add('Carácter', (P.agg - 1) * 22);
  const odds = (power(me) + power(x)) * 0.75 / Math.max(1, M.atWar(s, me, t) ? power(t) : resistanceOf(ctx, t)); add(odds > 1 ? 'Entre los dos pueden con él' : 'Ni entre los dos pueden con él', Math.max(-30, Math.min(20, (odds - 1) * 18)));
  if (r.treaty) add('Tiene un tratado con él', -30 * P.loyalty); add('Ya tiene otra guerra', -14 * ctx.foes.filter(e => e !== t).length); if (M.atWar(s, me, t)) add('Ya pelea contra él', 20); add('Hay que frenar al líder', t === ctx.leader ? 18 * ctx.heat : 0); add('Riesgo de que se sepa', -4); if (!s.countries[me].ai?.active) add('Prefiere la neutralidad', -40);
}

function evaluatePeace(ctx, x, terms) {
  const { s, me, P, power } = ctx, f = [];
  const add = (why, v) => { if (Math.abs(v) >= 0.5) f.push([why, Math.round(v * 10) / 10]); };
  const eco = l => l.reduce((a, p) => a + PROVINCES[p].eco * (p === M.CAPITAL[PROVINCES[p].origin] ? 2.2 : 1), 0);   // una capital no se regala
  const mine = eco(M.occupiedBetween(s, me, x)), theirs = eco(M.occupiedBetween(s, x, me));
  const land = terms.mode !== 'tributo', pays = terms.mode === 'tributo' || terms.mode === 'todo';
  if (pays) add(terms.winner === me ? 'Reparaciones que cobra' : 'Reparaciones que paga', (terms.winner === me ? 1 : -1) * M.tributeValue(s, terms.winner === me ? x : me) * B.tribute.turns / 6);
  if (terms.winner === x && temperOf(me).lose) add(temperOf(me).name, temperOf(me).lose);
  if (terms.by) add('Confianza en quien media', Math.min(12, 3 + s.countries[terms.by].dev.dip * 1.5 + (M.rel(s, me, terms.by).trust - 45) * 0.15));
  if (land && terms.winner === me) add('Lo que gana', mine + 1);
  else if (land && terms.winner === x) add('Lo que pierde', -theirs + mine * -1);
  else add('Volver a las fronteras', theirs - mine * 1.7);
  const ratio = power(me) / Math.max(1, power(x));
  add(ratio > 1 ? 'Cree que puede ganar más' : 'Teme perder más', -Math.max(-12, Math.min(12, (ratio - 1) * (ratio > 1 ? 8 * P.agg : 16))));
  add('Cansancio de guerra', Math.min(12, ctx.st.warTurns * 0.9)); add('Sun Tzu le quitó las ganas', M.softens(s, me, x));
  add('Inestabilidad', (100 - ctx.eco.stability) * 0.07);
  add('Otros frentes', (ctx.foes.length - 1) * 2.5);
  if (ctx.rush.has(x)) add('No piensa dejar que gane', -45 * zeal(s, me, x).contain); else if (x === ctx.leader && ctx.heat > 0.3) add('Hay que frenar al líder', -10 * ctx.heat);
  else if (ctx.rush.size) add('Hay otro a punto de ganar', 8);
  return { score: Math.round(f.reduce((a, p) => a + p[1], 0) * 10) / 10, factors: f };
}

/* x pide y me decide si da. Cuenta la confianza, lo que cada uno le debe al otro y lo que me puedo permitir */
function evaluateFavor(ctx, x, offer) {
  const { s, me, P, power, st } = ctx, f = [], r = M.rel(s, me, x), kind = offer.kind, against = offer.terms?.against;
  const add = (why, v) => { if (Math.abs(v) >= 0.5) f.push([why, Math.round(v)]); };
  add('Confianza', r.trust - { dinero: 56, recursos: 54, tropas: 66, guerra: 70 }[kind]);
  add('Le debe favores al que pide', 16 * M.owes(s, me, x)); add('Ya le hizo favores', -12 * M.owes(s, x, me));
  add('Carácter', kind === 'guerra' || kind === 'tropas' ? (P.loyalty - 1) * 16 : P.sociable * 0.7);
  if (x === ctx.order[0] && ctx.leaderDanger > 0.7) add(s.endless ? 'Ya manda en medio continente' : 'Ya va ganando la partida', -16 * zeal(s, me, x).contain);
  if (kind === 'dinero') add(ctx.wealth > 1 ? 'Tiene dinero de sobra' : 'Anda corto de dinero', Math.max(-16, Math.min(12, (ctx.wealth - 0.8) * 14)));
  if (kind === 'recursos') add(st.res > 14 ? 'Le sobran recursos' : 'Anda corto de recursos', Math.max(-14, Math.min(12, (st.res - 10) * 1.2)));
  if (kind === 'tropas') {
    const spare = M.armyOf(s, me) / Math.max(1, ctx.provs.reduce((a, p) => a + ctx.need[p], 0));
    add(spare > 1 ? 'Le sobran tropas' : 'Necesita sus tropas', Math.max(-24, Math.min(14, (spare - 1) * 26))); add('Tiene su propia guerra', -14 * ctx.foes.length);
  }
  if (kind === 'guerra') {
    const odds = power(against) / Math.max(1, power(me) + power(x));
    add('Rival demasiado fuerte', -Math.max(0, odds - 1) * 26); add('Ya tiene otra guerra', -16 * ctx.foes.length); if (!ctx.contact[against]) add('Le queda lejos', -14);
    add(M.rel(s, me, against).trust < 50 ? 'Tampoco lo soporta' : 'Se lleva bien con él', (50 - M.rel(s, me, against).trust) * 0.45);
    if (M.rel(s, me, against).treaty) add('Tiene un tratado con él', -40);
    if (against === ctx.leader && ctx.heat > 0.1) add('Hay que frenar al líder', 26 * ctx.heat); add('Toretto llamó: la familia es lo primero', M.summons(s, x, against));
  } else if (M.enemies(s, x).some(e => ctx.foes.includes(e))) add('Enemigo común', 12);
  if (temperOf(me).favor) add(temperOf(me).name, temperOf(me).favor); if (temperOf(me).grudge) add('No olvida lo que pasó', -4 * sins(s, me, x));
  if (st.secret.id === 'padrino' && !st.secret.done) add('Le conviene quedar bien', 8);
  return { score: f.reduce((a, p) => a + p[1], 0), factors: f };
}

export function strongestThreat(ctx) {
  let best = null, top = 0;
  for (const c in ctx.contact) { const v = ctx.power(c) * ctx.hostility(c); if (v > top) { top = v; best = c; } }
  return best;
}

/* ¿Acude en auxilio de un aliado? */
export function answersCall(ctx, call) {
  const { s, me, P, power } = ctx;
  if (M.warCheck(s, me, call.against)) return false;
  if (call.pledged) return true;                                              // dio su palabra
  const near = ctx.contact[call.against] ? 0 : -10;
  const odds = power(call.against) / Math.max(1, power(me) + power(call.by));
  return (temperOf(me).call || 0) + (M.sworn(s, me, call.by, call.against) ? 8 : 0) + M.rel(s, me, call.by).trust - 52 + P.loyalty * 14 - Math.max(0, odds - 1) * 25 - 14 * ctx.foes.length + near + 12 * M.owes(s, me, call.by) + (call.against === ctx.leader ? 20 * ctx.heat : 0) >= 0;
}

/* Iniciativas diplomáticas al empezar el turno: devuelve mandos «proponer», del más al menos valioso */
export function initiatives(s, me) {
  const ctx = analyze(s, me), { st, P, D } = ctx;
  if (!st.ai.active && !ctx.foes.length) return [];
  const mem = st.ai.memory, asked = mem.asked ?? {}, out = [];
  const fresh = (x, k) => s.turn - (asked[x + k] ?? -9) >= 4;
  const push = (to, kind, value, terms = {}) => { if (fresh(to, kind) && !M.checkCommand(s, me, { t: 'proponer', to, kind, terms })) out.push({ t: 'proponer', to, kind, terms, value }); };

  for (const x of ctx.foes) {
    const mine = M.occupiedBetween(s, me, x).length, theirs = M.occupiedBetween(s, x, me).length;
    const options = [{ winner: null }], edge = ctx.power(me) / Math.max(1, ctx.power(x));
    if (mine) options.unshift(...(edge > 1.8 ? [{ winner: me, mode: 'todo' }] : []), { winner: me });
    if (theirs || edge < 0.7) options.push({ winner: x, mode: 'tributo' });        // antes dinero que tierra
    if (theirs) options.push({ winner: x });
    /* Ofrece la mejor paz que él mismo aceptaría y que tiene alguna opción de prosperar */
    const pick = options.find(t => evaluatePeace(ctx, x, t).score >= 0 && (t.winner !== me || ctx.power(me) > ctx.power(x) * 0.9));
    if (pick && s.turn - M.rel(s, me, x).war.since >= 2) push(x, 'paz', 60, pick);
  }
  /* A los aliados se les pide: que entren en la guerra, tropas para el punto débil, dinero o recursos */
  const helpers = [...ctx.friends, ...M.pacts(s, me)];
  if (ctx.foes.length) {
    const risk = M.dangers(s, me)[0];
    for (const a of ctx.friends) {
      const x = ctx.foes.find(e => M.inContact(s, a, e) && !M.atWar(s, a, e) && !M.allied(s, a, e) && ((e === ctx.leader && ctx.heat > 0.15) || ctx.power(e) > ctx.power(me) * 1.3 || M.occupiedBetween(s, e, me).length));
      if (x) push(a, 'guerra', 48 + M.rel(s, me, a).trust * 0.1, { against: x });
      if (risk && D.stand) push(a, 'tropas', 46 + M.rel(s, me, a).trust * 0.1, { prov: risk.pid });
    }
  }
  if (D.offers > 2 || ctx.foes.length) for (const a of helpers) {
    if (ctx.wealth < 0.5 && s.countries[a].human + ctx.foes.length) push(a, 'dinero', 22 + M.rel(s, me, a).trust * 0.1);
    else if (st.res < 5 && ctx.foes.length) push(a, 'recursos', 21 + M.rel(s, me, a).trust * 0.1);
  }
  if (st.ai.active) {
    const danger = strongestThreat(ctx);
    let courted = null;
    for (const x of M.others(me)) {
      if (!s.countries[x].alive || M.atWar(s, me, x)) continue;
      const near = !!ctx.contact[x], human = s.countries[x].human;
      const a = evaluate(s, me, { from: x, to: me, kind: 'alianza' }, ctx).score;
      const friend = COUNTRIES[me].friends.includes(x) || COUNTRIES[x].friends.includes(me);
      const useful = near || friend || (!ctx.friends.length && a > 5) || M.enemies(s, x).some(e => ctx.foes.includes(e)) || (danger && M.TOUCH[x].includes(danger));
      /* Le falta poco para fiarse: se le puede ganar con ayuda económica */
      if (useful && a < 0 && a > -14 && ctx.wealth > 1.3 && ctx.friends.length < M.allianceFit(s, me) && !M.treatyCheck(s, me, x, 'alianza') && (!courted || a > courted.a)) courted = { x, a };
      if (a >= 0 && useful) push(x, 'alianza', 30 + a * 0.5 + (P.dip - 1) * 14 + (D.coordinate ? 8 : 0) + (st.secret.id === 'aliados' && !st.secret.done ? 14 : 0));
      const p = evaluate(s, me, { from: x, to: me, kind: 'pacto' }, ctx).score;
      if (p >= 0 && near && ctx.power(x) > ctx.power(me) * 0.55) push(x, 'pacto', 24 + p * 0.3 + (x === danger ? 14 : 0));
      const c = evaluate(s, me, { from: x, to: me, kind: 'comercio' }, ctx).score;
      if (c >= 0) push(x, 'comercio', 16 + M.HOME_ECO[x] * 0.3 + c * 0.2 + (P.eco - 1) * 12 + (human ? 1 : 0) + (st.secret.id === 'feria' && !st.secret.done ? 14 : 0));
    }
    if (courted && P.dip >= 0.8) out.push({ t: 'ayuda', to: courted.x, value: 40 });
  }
  schemes(ctx, push, out);
  return out.sort((a, b) => b.value - a.value || (a.to + a.t + a.kind < b.to + b.t + b.kind ? -1 : 1)).slice(0, D.offers + (P.dip > 1.2 ? 1 : 0));
}

/* Previsión de la cumbre: lo que votarían hoy todos los gobiernos de la IA */
export const ballots = s => Object.fromEntries(M.aliveIds(s).filter(c => s.countries[c].ai).map(c => [c, ballotOrder(s, c, look(s, c))]).filter(([, o]) => o).map(([c, o]) => [c, { v: o.v, push: o.push }]));

/* Presión y compromisos: coaliciones, préstamos, mediación, ultimátums y acuerdos secretos. Cada nivel usa más herramientas que el anterior (D.guile) */
function schemes(ctx, push, out) {
  const { s, me, st, P, D, power } = ctx, mem = st.ai.memory, active = st.ai.active, can = cmd => !M.checkCommand(s, me, cmd), T = temperOf(me);
  /* Sumarse a una coalición que ya existe o levantar una contra quien asusta a todos */
  if (active && !M.blocOf(s, me)) {
    for (const b of s.blocs) if (can({ t: 'unirse', id: b.id }) && M.danger(s, b.target) >= zeal(s, me, b.target).bloc - 0.1 && evaluate(s, me, { from: b.members[0], to: me, kind: 'coalicion', terms: { bloc: b.id } }, ctx).score >= 4) { out.push({ t: 'unirse', id: b.id, to: b.target, value: 52 }); break; }
    const x = D.guile ? [ctx.leader, ...ctx.foes].find(x => x && x !== me && can({ t: 'coalicion', target: x }) && (M.danger(s, x) >= zeal(s, me, x).bloc || (ctx.foes.includes(x) && power(x) > power(me) * 1.6 && s.countries[x].reputation < 50))) : null;
    if (x && M.rel(s, me, x).trust < 55 && recruits(s, me, x).length) out.push({ t: 'coalicion', target: x, to: x, value: 54 });
  }
  const pals = M.others(me).filter(x => s.countries[x].alive && !M.atWar(s, me, x));
  if (ctx.wealth < 0.45 && ctx.eco.net > 1 && !M.debtsOf(s, me).length) { const x = pals.filter(x => M.rel(s, me, x).trust >= 52 && !M.treatyCheck(s, me, x, 'prestamo')).sort((a, b) => M.loanTerms(s, b, me).n - M.loanTerms(s, a, me).n || (a < b ? -1 : 1))[0]; if (x) push(x, 'prestamo', 21); }
  if (ctx.wealth > 2 && (P.eco >= 1.2 || T.prestamo) && !ctx.foes.length) { const x = pals.filter(x => M.rel(s, me, x).trust >= 52 && s.countries[x].money < M.economyReport(s, x).gross * 0.6 && !M.treatyCheck(s, me, x, 'credito')).sort((a, b) => M.rel(s, me, b).trust - M.rel(s, me, a).trust || (a < b ? -1 : 1))[0]; if (x) push(x, 'credito', 18); }
  /* Quien vive de la diplomacia media en guerras largas que no le convienen */
  if (active && P.dip >= 1.1 && P.agg < 0.8 && !ctx.foes.length && st.influence > B.mediate.influence + 6 && ctx.heat < 0.6) {
    const pair = M.alivePairs(s).find(([a, b]) => { const w = M.rel(s, a, b).war; return w && s.turn - w.since >= 5 && can({ t: 'mediar', a, b }) && [[a, b], [b, a]].every(([p, q]) => s.countries[p].human || evaluate(s, p, { from: q, to: p, kind: 'paz', terms: { winner: null, by: me } }).score >= 0); });
    if (pair) out.push({ t: 'mediar', a: pair[0], b: pair[1], to: pair[0], value: 23 });
  }
  if (!active || D.guile < 1) return;
  /* Amenazar solo a quien de verdad podría atacar: un farol sale caro */
  if (!ctx.foes.length && P.agg >= 0.85 && st.reputation > 45) {
    const x = Object.keys(ctx.contact).filter(x => power(me) > power(x) * (1.9 - 0.1 * D.guile) && M.rel(s, me, x).trust < 56 && !M.allies(s, x).some(a => power(a) > power(me) && M.inContact(s, a, me)) && M.demandSum(s, me, x) >= 4).sort((a, b) => M.demandSum(s, me, b) - M.demandSum(s, me, a) || (a < b ? -1 : 1))[0];
    if (x) push(x, 'ultimatum', 27 + (mem.plan?.target === x ? 8 : 0), { want: 'tributo' });
  }
  /* Con un plan de guerra y sin fuerza para ir solo, busca un cómplice */
  if (D.guile < 2 && !T.secreto) return; const t = mem.plan?.target ?? (ctx.heat > 0.6 && !M.allied(s, me, ctx.leader) ? ctx.leader : null);
  if (t && t !== me) { const x = pals.filter(x => x !== t && !M.treatyCheck(s, me, x, 'secreto', { against: t })).sort((a, b) => power(b) * M.rel(s, me, b).trust - power(a) * M.rel(s, me, a).trust || (a < b ? -1 : 1))[0]; if (x) push(x, 'secreto', 34, { against: t }); }
}
/* Quiénes se sumarían hoy a una coalición de c contra x, del más al menos decidido */
export const recruits = (s, c, x) => M.once(s, 'reclutas' + c + x, () => M.aliveIds(s).filter(k => k !== c && k !== x && !s.countries[k].human && !M.joinCheck(s, k, { target: x, members: [c] }))
  .map(k => ({ c: k, v: evaluate(s, k, { from: c, to: k, kind: 'coalicion', terms: { target: x } }).score })).filter(k => k.v >= 0).sort((a, b) => b.v - a.v || (a.c < b.c ? -1 : 1)).slice(0, M.blocRoom(s, x) - 1).map(k => k.c));

/* Intención de voto en la cumbre: positivo = a favor. Cerca de cero, se abstiene */
const mood = (s, me, l) => l.reduce((a, c) => a + M.rel(s, me, c).trust, 0) / l.length;
export function ballot(s, me, ctx = look(s, me)) {
  const k = s.summit, { P, st } = ctx, T = temperOf(me); if (!k) return 0;
  if (k.motion === 'sancion') { const x = k.target; return x === me ? -30 : M.allied(s, me, x) ? -18 : (52 - M.rel(s, me, x).trust) * 0.4 + 24 * M.danger(s, x) * zeal(s, me, x).contain - 6 + (50 - s.countries[x].reputation) * (T.fame ? 0.8 : 0.4) - 40 * M.dependence(s, me, x) + (T.sancion || 0); }
  if (k.motion === 'tregua') { const d = strongestThreat(ctx); return 2 + (1 - P.agg) * 14 - (st.ai.memory.plan ? 14 : 0) + (d && ctx.power(d) > ctx.power(me) * 1.2 ? 9 : 0) - 10 * ctx.heat; }
  if (k.motion === 'fondo') { const { rich, poor } = M.fundSides(s); return poor.includes(me) ? 16 : rich.includes(me) ? -12 + P.sociable + (T.favor || 0) : P.sociable * 0.8 + (T.favor || 0) + (mood(s, me, poor) - mood(s, me, rich)) * 0.3; }
  /* La feria favorece a quien ya comercia más que los demás: con menos socios que la media, conviene votar en contra */
  const ids = M.aliveIds(s), mean = ids.reduce((a, c) => a + M.tradePartners(s, c).length, 0) / ids.length;
  return (M.tradePartners(s, me).length - mean) * 4 + 2 + (P.eco - 1) * 10 + (T.comercio || 0) * 0.5 - (me === ctx.leader ? 0 : 8 * ctx.heat);
}
export const ballotOrder = (s, me, ctx) => { const v = ballot(s, me, ctx), st = s.countries[me]; return Math.abs(v) < 2 ? null : { t: 'votar', v: v > 0 ? 1 : -1, push: Math.abs(v) >= 12 && ctx.D.guile > 0 && st.influence >= 15 }; };
