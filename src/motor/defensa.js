/* Defensa: qué puede perderse este turno, cuánto falta para aguantar y de dónde puede salir.
   Un ataque solo usa tropas que ya están en una provincia vecina, así que lo peor que puede hacer el enemigo se conoce con exactitud. */
import { B } from '../datos/balance.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { NEIGHBORS, CAPITAL, controller, controlled, enemies, allied, reach, rel, relKey } from './estado.js';
import { attackPower, defensePower, forecast, refuge } from './militar.js';
import { moveRange, checkOrder, budget } from './ordenes.js';
import { garrisonNeed } from './territorio.js';

/* Tropas que habrá en una provincia cuando empiecen los combates, según las órdenes ya dadas. Los reclutas normales llegan después. */
export function troopsAtBattle(s, pid, orders = []) {
  let n = s.provinces[pid].troops;
  for (const o of orders) {
    if (o.t === 'movilizar' && o.prov === pid) n += o.n;
    if (o.t === 'mover' && o.to === pid) n += o.n;
    if ((o.t === 'mover' || o.t === 'atacar') && o.from === pid) n -= o.n;
  }
  return n;
}

/* El mayor ataque posible este turno contra una provincia de c: todo lo que un enemigo, y sus aliados que también lo sean tuyos en guerra,
   tiene pegado a ella. Devuelve null si ningún enemigo la alcanza. */
function worst(s, c, pid, orders, foes) {
  const hits = {};
  for (const e of foes) {
    const parts = NEIGHBORS[pid].filter(x => controller(s, x.id) === e && s.provinces[x.id].troops > 0).map(x => ({ from: x.id, n: s.provinces[x.id].troops }));
    if (parts.length) hits[e] = attackPower(s, e, pid, parts);
  }
  let top = null;
  for (const e in hits) {
    const team = [e, ...Object.keys(hits).filter(x => x !== e && allied(s, x, e))], power = team.reduce((a, x) => a + hits[x].power, 0);
    if (!top || power > top.power) top = { foe: e, team, power, troops: team.reduce((a, x) => a + hits[x].troops, 0) };
  }
  if (!top) return null;
  const own = troopsAtBattle(s, pid, orders), stand = orders.some(o => o.t === 'resistir' && o.prov === pid);
  const guard = n => defensePower(s, pid, { troops: Math.max(0, n), against: top.foe, stand }), d = guard(own);
  let lack = 0; while (guard(own + lack).power < top.power && lack < 99) lack++;
  const now = defensePower(s, pid, { against: top.foe, stand: false }).power;
  return { ...top, pid, own, stand, lack, defense: d.power, factors: d.factors, militia: d.militia, ratio: top.power / Math.max(0.1, d.power), seen: top.power / Math.max(0.1, now) };
}
/* Lo que el enemigo gana con ella: con pocas ofensivas por turno, empieza por la más jugosa */
const prize = (m, c) => { const i = PROVINCES[m.pid]; return (i.eco + i.res * 0.4 + (i.origin === m.foe ? 5 : 0) + (m.pid === CAPITAL[c] ? 5 : 0) + (KEYS[m.pid] ? 5 : 0)) * Math.min(1.6, m.seen); };

/* Todas las provincias de c al alcance de un enemigo, de la más a la menos comprometida.
   hold = probabilidad de conservarla. Es segura si ni el peor ataque basta; si no, depende de la ventaja enemiga, de si la siente suya
   y de cuántas le tientan más. Medido con «npm run calibrar» sobre partidas de IA. */
export function menaces(s, c, orders = []) {
  const L = B.loss, foes = enemies(s, c), list = foes.length ? controlled(s, c).map(p => worst(s, c, p, orders, foes)).filter(Boolean) : [];
  for (const m of list) {
    const other = list.filter(x => x !== m && x.foe === m.foe && x.seen > 1 && prize(x, c) > prize(m, c)).length;
    const z = L.base + L.edge * Math.log(m.ratio) + (PROVINCES[m.pid].origin === m.foe ? L.home : 0) - L.other * Math.min(3, other) - (s.countries[m.foe].ai?.difficulty === 'principiante' ? L.calm : 0);
    m.hold = m.ratio <= 1 ? 1 : Math.max(L.min, 1 - 1 / (1 + Math.exp(-z)));
  }
  return list.sort((a, b) => a.hold - b.hold || (a.pid < b.pid ? -1 : 1));
}
export const menace = (s, c, pid, orders = []) => menaces(s, c, orders).find(m => m.pid === pid) || null;
/* Provincias que conviene atender ya */
export const dangers = (s, c, orders = []) => menaces(s, c, orders).filter(m => m.hold < B.loss.alert);

/* De dónde pueden venir los refuerzos sin abrir otro agujero. Se detiene al cubrir lo que falta. */
export function reinforcements(s, c, pid, orders = []) {
  const all = menaces(s, c, orders), here = all.find(m => m.pid === pid); let left = here ? here.lack : 0;
  const used = budget(s, c, orders).used, dist = reach(s, c, pid, moveRange(s, c));
  const spare = p => {
    if (orders.some(o => o.t === 'resistir' && o.prov === p)) return 0;
    const free = s.provinces[p].troops - (used[p] || 0), m = all.find(x => x.pid === p);
    let keep = s.provinces[p].occupier ? garrisonNeed(p) : p === CAPITAL[c] ? 2 : NEIGHBORS[p].some(n => ![c].includes(controller(s, n.id)) && !allied(s, c, controller(s, n.id))) ? 1 : 0;
    if (m) { if (m.ratio > 1) return 0; let out = 0; while (out < free && defensePower(s, p, { troops: Math.max(0, m.own - out - 1), against: m.foe, stand: false }).power >= m.power) out++; keep = Math.max(keep, free - out); }
    return Math.max(0, free - keep);
  };
  const moves = [];
  for (const { p, n } of Object.keys(dist).filter(p => p !== pid).map(p => ({ p, n: spare(p) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n || dist[a.p] - dist[b.p] || (a.p < b.p ? -1 : 1))) {
    if (left <= 0) break;
    const k = Math.min(n, left); left -= k; moves.push({ t: 'mover', from: p, to: pid, n: k });
  }
  return moves;
}

/* Lo que se puede hacer ahora mismo por una provincia amenazada. Cada opción trae sus órdenes y en cuánto la deja */
export function defenseOptions(s, c, pid, orders = []) {
  const m = menace(s, c, pid, orders); if (!m) return [];
  const out = [], add = (k, list, extra = {}) => out.push({ k, orders: list, n: list.reduce((a, o) => a + (o.n || 0), 0), hold: list.length ? menace(s, c, pid, [...orders, ...list])?.hold ?? 1 : m.hold, off: list.length ? checkOrder(s, c, list[0], orders) : null, ...extra });
  const moves = reinforcements(s, c, pid, orders);
  add('reforzar', moves, moves.length ? {} : { off: m.lack ? 'No hay tropas libres a su alcance.' : 'No hace falta.' });
  let n = Math.min(B.levy.max, Math.max(1, m.lack)); while (n > 1 && checkOrder(s, c, { t: 'movilizar', prov: pid, n }, orders)) n--;
  add('movilizar', [{ t: 'movilizar', prov: pid, n }]);
  add('resistir', [{ t: 'resistir', prov: pid }]);
  const back = refuge(s, c, pid), free = s.provinces[pid].troops - (budget(s, c, orders).used[pid] || 0);
  if (back && free > 0 && !m.stand) out.push({ k: 'replegar', orders: [{ t: 'mover', from: pid, to: back, n: free }], n: free, to: back, off: null, hold: menace(s, c, pid, [...orders, { t: 'mover', from: pid, to: back, n: free }])?.hold ?? 1 });
  return out;
}

/* Si un ataque sale bien, ¿se podrá conservar lo tomado? Supone que el enemigo no mueve nada más.
   hold = sin hacer nada el turno siguiente; best = trayendo los refuerzos que habría a su alcance y resistiendo */
export function aftermath(s, c, target, parts) {
  const foe = controller(s, target), f = forecast(s, c, target, parts), pr = s.provinces[target], origin = PROVINCES[target].origin;
  if (!f.win || (pr.owner !== foe && pr.owner !== c && s.countries[pr.owner].alive && !rel(s, c, pr.owner).war)) return null;      // se devolvería a su dueño
  const provinces = { ...s.provinces }, set = (p, v) => { provinces[p] = { ...provinces[p], ...v }; };
  for (const { from, n } of parts) set(from, { troops: provinces[from].troops - n });
  const alt = refuge(s, foe, target); if (alt) set(alt, { troops: provinces[alt].troops + f.defendersLeft });
  const own = pr.owner === c || origin === c;
  set(target, { troops: f.attackersLeft, owner: own ? c : pr.owner, occupier: own ? null : c, entrench: 0, fort: own ? pr.fort : Math.max(0, pr.fort - 1), since: s.turn, battleTurn: s.turn });
  const k = relKey(c, foe), t = { ...s, turn: s.turn + 1, provinces, relations: { ...s.relations, [k]: { ...s.relations[k], treaty: null, war: s.relations[k].war || { since: s.turn } } } };
  const m = menace(t, c, target); if (!m) return { foe, hold: 1, best: 1, troops: 0, left: f.attackersLeft, extra: 0 };
  const moves = m.ratio > 1 ? reinforcements(t, c, target) : [], help = menace(t, c, target, [...moves, { t: 'resistir', prov: target }]);
  return { foe: m.foe, hold: m.hold, best: Math.max(m.hold, help.hold), troops: m.troops, left: f.attackersLeft, extra: moves.reduce((a, o) => a + o.n, 0) };
}
