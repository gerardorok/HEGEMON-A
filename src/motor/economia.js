/* Sistema económico: ingresos, producción, capacidad industrial, estabilidad, mercado y costes. */
import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import {
  HOME, HOME_CAP, MAP_ECO, controlled, controller, holdsCapital, legalStatus, isDisputed, others, rel, sizeOf, armyOf, clamp, round1, emit, CAPITAL, aliveIds, atWar, once, listed
} from './estado.js';
import { mod, factor } from './modificadores.js';
import { nationWorks } from './obras.js';
import { joined, sanctioned, sanctioners } from './bloques.js';
import { rule } from '../datos/reglas.js';
import { annexHalf } from './mercenarios.js';

const E = B.effects;
export const provinceYield = (s, pid) => B.yields[legalStatus(s, pid)] * (isDisputed(s, pid) ? B.disputed : 1);
export const foreignHeld = (s, c) => controlled(s, c).filter(p => PROVINCES[p].origin !== c);
export const occupiedBy = (s, c) => controlled(s, c).filter(p => s.provinces[p].occupier === c);

/* Estabilidad 0–100: se deduce de la situación, con el desglose que la explica */
export function stability(s, c) {
  const k = B.stability, lostN = HOME[c].filter(p => controller(s, p) !== c).length;
  const parts = [];
  if (!holdsCapital(s, c)) parts.push(['Capital perdida', -k.capital]);
  if (lostN) parts.push([`Provincias perdidas (${lostN})`, -Math.min(k.provinceMax, lostN * k.province)]);
  const w = s.countries[c].warTurns - k.warFree;
  if (w > 0) parts.push(['Cansancio de guerra', -Math.min(k.warMax, w * k.warTurn)]);
  const own = Math.round(mod(s, c, 'stability')); if (own) parts.push(['Carácter nacional y decisiones', own]);
  return { value: clamp(100 + parts.reduce((a, p) => a + p[1], 0), 0, 120), parts };
}
const stabFactor = v => B.stability.floor + (1 - B.stability.floor) * v / 100;

/* Nivel de confianza entre dos países, de 0 (enemistad) a 4 (hermandad) */
export const bondLevel = trust => B.bond.levels.filter(x => trust >= x).length;
export const bond = (s, a, b) => bondLevel(rel(s, a, b).trust);

export const tradePartners = (s, c) => listed(s, 'com' + c, () => others(c).filter(x => rel(s, c, x).trade && s.countries[x].alive));
/* Cuántos tratados rinden enteros: los mejores. Los demás también dejan dinero, pero solo una parte (B.slots.rest) */
export const tradeSlots = (s, c) => B.trade.slots + s.countries[c].dev.dip * E.dip.tradeSlots + Math.round(mod(s, c, 'slots'));
export const weigh = (n, full) => Math.min(n, full) + Math.max(0, n - full) * B.slots.rest;
/* Lo que deja a c su tratado con x: el tamaño de su mercado por la confianza que se tienen */
const wealthOf = (s, c) => controlled(s, c).reduce((a, p) => a + PROVINCES[p].eco, 0);
const rawTrade = (s, c, x) => (B.trade.flat + B.trade.pair * Math.sqrt(wealthOf(s, c) * wealthOf(s, x))) * B.bond.trade[bond(s, c, x)] * factor(s, c, 'trade') * (s.turn <= s.fair ? B.summit.comercio.factor : 1);
const byWorth = (s, c, list) => list.map(x => ({ x, v: rawTrade(s, c, x) })).sort((a, b) => b.v - a.v || (a.x < b.x ? -1 : 1)), sumUp = (list, full) => list.reduce((a, k, i) => a + k.v * (i < full ? 1 : B.slots.rest), 0);
const book = (s, c) => listed(s, 'lib' + c, () => byWorth(s, c, tradePartners(s, c)));
export const tradeIncome = (s, c) => sumUp(book(s, c), tradeSlots(s, c));
/* Lo que deja un tratado vigente o, si no lo hay, lo que sumaría firmarlo */
export function tradeValue(s, c, x) { const l = book(s, c), full = tradeSlots(s, c), i = l.findIndex(k => k.x === x); return i >= 0 ? l[i].v * (i < full ? 1 : B.slots.rest) : sumUp(byWorth(s, c, [...l.map(k => k.x), x]), full) - sumUp(l, full); }
const tolls = (s, c) => { const k = mod(s, c, 'toll'); if (!k) return 0; let n = 0; for (const key in s.relations) if (s.relations[key].trade) n++; return n * k; };

/* Sanciones: cada país que sanciona a x le quita parte de lo que valdría comerciar con él, y paga una fracción. En coalición sale a mitad de precio */
export const sanctionHit = (s, c, x) => (B.trade.flat + B.trade.pair * Math.sqrt(wealthOf(s, c) * wealthOf(s, x))) * B.sanction.hit;
export const sanctionPrice = (s, c, x, bloc = joined(s, c, x)) => sanctionHit(s, c, x) * B.sanction.back * (bloc ? B.bloc.back : 1);

export function upkeepPerTroop(s, c) {
  return B.upkeep * (1 + E.mil.upkeep * s.countries[c].dev.mil) * (1 + B.overextend * foreignHeld(s, c).length) * factor(s, c, 'upkeep');
}
export const armsUpkeep = (s, c) => (s.countries[c].air * B.arms.air.upkeep + s.countries[c].navy * B.arms.navy.upkeep) * factor(s, c, 'upkeep');

/* Balance de un país por turno, desglosado. La interfaz y la IA leen exactamente estas cifras. */
export const economyReport = (s, c) => once(s, 'eco' + c, () => report(s, c));
function report(s, c) {
  const st = s.countries[c], d = st.dev, provs = controlled(s, c);
  const dev = 1 + d.eco * E.eco.income + d.tec * E.tec.income;
  const stab = stability(s, c).value, sf = stabFactor(stab);
  const war = others(c).some(x => s.countries[x].alive && atWar(s, c, x));
  const plain = provs.reduce((a, p) => a + PROVINCES[p].eco * provinceYield(s, p), 0) * dev * sf;
  const produce = plain * factor(s, c, 'income', war ? 'incomeWar' : 'incomePeace');
  const w = nationWorks(s, c), growth = (1 + d.tec * E.tec.production + d.inf * E.inf.production) * factor(s, c, 'resources');
  const trade = tradeIncome(s, c), toll = tolls(s, c);
  const troops = armyOf(s, c), upkeep = troops * upkeepPerTroop(s, c), arms = armsUpkeep(s, c);
  const occupation = occupiedBy(s, c).length * B.occupyCost;
  const land = provs.reduce((a, p) => a + PROVINCES[p].res * provinceYield(s, p), 0) * B.resYield * growth, dug = w.ext * growth;
  /* Las fábricas trabajan mientras haya materia prima */
  const run = w.eats ? Math.min(1, Math.max(0, st.res + land + dug) / w.eats) : 1, eaten = w.eats * run, made = w.fab * run * sf * factor(s, c, 'income');
  const own = produce + made + trade + toll, suffer = Math.min(own * B.sanction.cap, sanctioners(s, c).reduce((a, x) => a + sanctionHit(s, x, c), 0)), impose = Math.min(own * B.sanction.cap, sanctioned(s, c).reduce((a, x) => a + sanctionPrice(s, c, x), 0));
  const res = land + dug - eaten, gross = own - suffer - impose;
  return {
    plain: round1(plain), extra: round1(produce - plain), produce: round1(produce), made: round1(made), run, trade: round1(trade), toll: round1(toll), suffer: round1(suffer), impose: round1(impose), gross: round1(gross), upkeep: round1(upkeep), arms: round1(arms), occupation: round1(occupation),
    net: round1(gross - upkeep - arms - occupation), res: round1(res), land: round1(land), dug: round1(dug), eaten: round1(eaten), troops, stability: stab
  };
}
/* Lo que cambiaría cada turno con una obra más en esa provincia */
export function workGain(s, c, pid, type) {
  const v = s.provinces[pid], t = { ...s, provinces: { ...s.provinces, [pid]: { ...v, works: [...v.works, type] } } }, a = report(s, c), b = report(t, c);
  return { res: round1(b.land + b.dug - b.eaten - a.land - a.dug + a.eaten), money: round1(b.made - a.made), cap: round1(nationWorks(t, c).pol - nationWorks(s, c).pol) };
}
export function capacity(s, c) {
  const ind = controlled(s, c).reduce((a, p) => a + PROVINCES[p].ind * provinceYield(s, p), 0);
  return Math.floor((B.capacityBase + ind + nationWorks(s, c).pol) * (1 + s.countries[c].dev.inf * E.inf.capacity) * factor(s, c, 'capacity'));
}

export function investCost(s, c, area) {
  const lvl = s.countries[c].dev[area];
  if (lvl >= B.maxLevel) return null;
  return {
    money: Math.round((B.invest.base + B.invest.step * lvl) * sizeOf(c) * B.invest.factor[area] * factor(s, c, 'invest')),
    cap: Math.ceil(HOME_CAP[c] * B.buildCap[area])
  };
}
export const annexCost = (s, c, pid) => Math.round((B.annex.base + B.annex.perEco * PROVINCES[pid].eco) * factor(s, c, 'annex') * annexHalf(s, c, pid));
export const aidAmount = c => Math.max(4, Math.round(B.aid.amount * sizeOf(c) * 0.6));
export const recruitCost = (s, c) => round1(B.recruit.money * factor(s, c, 'recruit'));
export const armCost = (s, c, arm) => ({ money: round1(B.arms[arm].money * factor(s, c, 'hardware')), res: B.arms[arm].res, cap: B.arms[arm].cap });

/* Mercado: lo que se paga y lo que se cobra este turno por cada unidad de recursos */
export const buyPrice = s => round1(s.market.price * B.market.buy);
export const sellPrice = (s, c) => round1(s.market.price * B.market.sell * factor(s, c, 'sell'));
export function marketTick(s, flow) {
  const k = B.market, wars = Object.values(s.relations).filter(r => r.war).length, base = k.price * (1 + k.war * wars);
  s.market.last = s.market.price;
  s.market.price = Math.round(clamp(s.market.price + clamp(flow * k.flow, -k.swing, k.swing) + (base - s.market.price) * k.pull, k.min, k.max) * 100) / 100;
}

/* Fin de turno: cobra, paga y, si no alcanza, las tropas desertan. El dinero nunca queda negativo. */
export function collect(s, c) {
  const st = s.countries[c], r = economyReport(s, c);
  st.res = round1(st.res + r.res);
  st.money = round1(st.money + r.net);
  if (st.money < 0) {
    let quit = Math.ceil(-st.money / B.desertion);
    st.money = 0;
    const provs = [...controlled(s, c)].sort((a, b) => s.provinces[b].troops - s.provinces[a].troops || (a < b ? -1 : 1));
    let gone = 0;
    while (quit > 0) {
      const p = provs.reduce((m, x) => (s.provinces[x].troops > s.provinces[m].troops ? x : m), provs[0]);
      if (!p || !s.provinces[p].troops) break;
      s.provinces[p].troops--; quit--; gone++;
    }
    if (gone) emit(s, 'desercion', 'economica', 3, { who: [c], n: gone, prov: CAPITAL[c] });
  }
}
/* Cobro o pago suelto. Nunca deja la caja en negativo; devuelve lo que se movió de verdad */
export function pay(s, c, n) { const st = s.countries[c], k = Math.max(-st.money, n); st.money = round1(st.money + k); return round1(k); }

/* ───────── Presión sobre quien va primero ───────── 0 si no lidera o aún no inquieta; 1 si ya está en la meta.
   Usa la clasificación con la que empezó el turno: la que todos ven. */
/* Si gana quien controle parte del continente, los puntos son ese porcentaje y la meta también: todo lo demás funciona igual. El margen de los rivales encoge en proporción */
export const byLand = s => rule(s, 'victory') === 'dominio';
export const marginOf = s => (byLand(s) ? Math.round((s.config.margin || 0) * rule(s, 'share') / 4) : s.config.margin || 0);
/* Parte del continente que da la victoria por sí sola, o null si en esta partida no cuenta */
export const domination = s => (rule(s, 'victory') === 'puntos' && rule(s, 'share')) || null;
/* Meta de un país. En los niveles suaves los rivales de una persona necesitan más puntos que ella: config.margin */
export const goalOf = (s, c = null) => (c && !s.countries[c].human ? marginOf(s) : 0) + (byLand(s) ? Math.round(rule(s, 'share') * 100) : Math.max(Math.min(s.config.goal, B.fall.min), s.config.goal - (s.endless || !rule(s, 'fall') ? 0 : Math.max(0, s.turn - rule(s, 'fall')) * B.fall.step)));
/* Parte de la meta a partir de la que un país empieza a inquietar. A una persona, cada nivel le da más o menos margen antes de que salten las alarmas */
export const waryOf = (s, c) => (s.countries[c].human && s.config.wary) || B.pressure.from;
/* Desde dónde se le sanciona y se levantan coaliciones sin que nadie lo vea como un capricho */
export const nearOf = (s, c) => Math.max(B.sanction.near, waryOf(s, c) + 0.15);
/* Quién va primero: el que está más cerca de su meta. En una partida sin meta, el que tiene más continente */
export const lead = (s, c, ph) => (s.endless ? mapShare(s, c) / B.domination : ph / goalOf(s, c));
export const worry = (s, c, ph) => { const [v, from, to] = s.endless ? [mapShare(s, c), B.pressure.share, B.domination] : [ph, goalOf(s, c) * waryOf(s, c), goalOf(s, c)]; return clamp((v - from) / (to - from), 0, 1); };
export function front(s) {
  const t = s.scores[s.turn - 1]; if (!t) return null;
  /* Va primero quien está más cerca de su propia meta, que no siempre es quien tiene más puntos */
  let best = null, top = -1; for (const c of aliveIds(s)) { const k = lead(s, c, t[c] ?? -1); if (k > top + 1e-9) { top = k; best = c; } }
  return best && { c: best, ph: t[best], heat: worry(s, best, t[best]) };
}
export const pressure = (s, c) => { const f = front(s); return f?.c === c ? f.heat : 0; };
/* Lo cerca que está un país de ganar, por puntos o por dominio del mapa: 1 = ya está en la meta y solo le falta sostenerla. Sin meta, nadie está cerca */
export function closeness(s, c) {
  if (s.endless || s.over || !s.countries[c].alive) return 0;
  if (c in s.claims) return 1;
  return Math.min(0.99, Math.max((s.scores[s.turn - 1]?.[c] ?? 0) / goalOf(s, c), byLand(s) ? 0 : mapShare(s, c) / (domination(s) ?? Infinity)));
}
export const mapShare = (s, c) => controlled(s, c).reduce((a, p) => a + PROVINCES[p].eco, 0) / MAP_ECO;
