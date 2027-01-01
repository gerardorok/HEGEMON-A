/* Defensa: qué puede perderse este turno, cuánto falta para aguantar y de dónde puede salir.
   Un ataque solo usa tropas que ya están en una provincia vecina, así que lo peor que puede hacer el enemigo se conoce con exactitud. */
import { B } from '../datos/balance.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { NEIGHBORS, CAPITAL, coastal, controller, controlled, enemies, allied, reach, rel, relKey } from './estado.js';
import { ARMS, armReach, assigned, attackPower, defensePower, forecast, refuge, skies } from './militar.js';
import { couldStrike, preview, withPower } from './habilidades.js';
import { moveRange, checkOrder, budget, idleArms } from './ordenes.js';
import { garrisonFor } from './mercenarios.js';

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
   tiene pegado a ella, con toda su aviación y su flota encima y su habilidad en marcha si puede usarla ya. Devuelve null si nadie la alcanza. */
function worst(s, c, pid, orders, foes) {
  const hits = {};
  for (const e of foes) {
    const parts = NEIGHBORS[pid].filter(x => controller(s, x.id) === e && s.provinces[x.id].troops > 0).map(x => ({ from: x.id, n: s.provinces[x.id].troops }));
    if (parts.length) hits[e] = attackPower(couldStrike(s, e) ? withPower(s, e) : s, e, pid, parts);
  }
  const arms = e => ({ air: armReach(s, e, 'air', pid) ? s.countries[e].air : 0, navy: armReach(s, e, 'navy', pid) ? s.countries[e].navy : 0 });
  const mine = { [c]: Object.fromEntries(ARMS.map(a => [a, assigned(orders, a, pid)])) }, idle = Object.fromEntries(ARMS.map(a => [a, s.countries[c][a] - assigned(orders, a)]));
  let top = null;
  for (const e in hits) {
    const team = [e, ...Object.keys(hits).filter(x => x !== e && allied(s, x, e))], boosted = team.reduce((st, x) => (couldStrike(s, x) ? withPower(st, x) : st), s);
    const crew = [...team, ...foes.filter(x => !team.includes(x) && allied(s, x, e))], sky = skies(boosted, pid, Object.fromEntries(crew.map(x => [x, arms(x)])), mine, idle), power = team.reduce((a, x) => a + hits[x].power, 0) + sky.atk;
    if (!top || power - sky.def > top.power - top.sky.def) top = { foe: e, team, power, sky, landing: team.every(x => hits[x].landing), troops: team.reduce((a, x) => a + hits[x].troops, 0) };
  }
  if (!top) return null;
  const own = troopsAtBattle(s, pid, orders), stand = orders.some(o => o.t === 'resistir' && o.prov === pid);
  const guard = n => { const g = defensePower(s, pid, { troops: Math.max(0, n), against: top.foe, stand, landing: top.landing }); return { ...g, power: g.power + top.sky.def }; }, d = guard(own);
  let lack = 0; while (guard(own + lack).power < top.power && lack < 99) lack++;
  const now = defensePower(s, pid, { against: top.foe, stand: false, landing: top.landing }).power;
  return { ...top, pid, own, stand, lack, defense: d.power, factors: d.factors, militia: d.militia, ratio: top.power / Math.max(0.1, d.power), seen: top.power / Math.max(0.1, now) };
}
/* Lo que el enemigo gana con ella: con pocas ofensivas por turno, empieza por la más jugosa */
const prize = (m, c) => { const i = PROVINCES[m.pid]; return (i.eco + i.res * 0.4 + (i.origin === m.foe ? 5 : 0) + (m.pid === CAPITAL[c] ? 5 : 0) + (KEYS[m.pid] ? 5 : 0)) * Math.min(1.6, m.seen); };

/* Todas las provincias de c al alcance de un enemigo, de la más a la menos comprometida.
   hold = probabilidad de conservarla. Es segura si ni el peor ataque basta; si no, depende de la ventaja enemiga, de si la siente suya
   y de cuántas le tientan más. Medido con «npm run calibrar» sobre partidas de IA. */
export function menaces(s0, c, orders = []) {
  const s = preview(s0, c, orders);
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
  const used = budget(s, c, orders).used, dist = reach(s, c, pid, moveRange(preview(s, c, orders), c));
  const spare = p => {
    if (orders.some(o => o.t === 'resistir' && o.prov === p)) return 0;
    const free = s.provinces[p].troops - (used[p] || 0), m = all.find(x => x.pid === p);
    let keep = s.provinces[p].occupier ? garrisonFor(s, p) : p === CAPITAL[c] ? 2 : NEIGHBORS[p].some(n => ![c].includes(controller(s, n.id)) && !allied(s, c, controller(s, n.id))) ? 1 : 0;
    if (m) { if (m.ratio > 1) return 0; let out = 0; while (out < free && defensePower(s, p, { troops: Math.max(0, m.own - out - 1), against: m.foe, stand: false, landing: m.landing }).power + m.sky.def >= m.power) out++; keep = Math.max(keep, free - out); }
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
  /* Aviación y flota sin misión: apoyan desde el aire o desde la costa */
  for (const arm of ARMS) if ((arm === 'air' || coastal(pid)) && s.countries[c][arm]) { const have = idleArms(s, c, arm, orders); add(arm, have > 0 ? [{ t: 'apoyo', arm, to: pid, n: have }] : [], have > 0 ? {} : { off: 'Ya tienen otra misión.' }); }
  const back = refuge(s, c, pid), free = s.provinces[pid].troops - (budget(s, c, orders).used[pid] || 0);
  if (back && free > 0 && !m.stand) out.push({ k: 'replegar', orders: [{ t: 'mover', from: pid, to: back, n: free }], n: free, to: back, off: null, hold: menace(s, c, pid, [...orders, { t: 'mover', from: pid, to: back, n: free }])?.hold ?? 1 });
  return out;
}

/* Si un ataque sale bien, ¿se podrá conservar lo tomado? Supone que el enemigo no mueve nada más.
   hold = sin hacer nada el turno siguiente; best = trayendo los refuerzos que habría a su alcance y resistiendo */
export function aftermath(s, c, target, parts, arms = null) {
  const foe = controller(s, target), f = forecast(s, c, target, parts, { arms }), pr = s.provinces[target], origin = PROVINCES[target].origin;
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
