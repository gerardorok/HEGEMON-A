/* Sistema militar: poder de cada bando, pronóstico y resolución de combates. Sin dados. */
import { B } from '../datos/balance.js';
import { rule } from '../datos/reglas.js';
import { PROVINCES } from '../datos/provincias.js';
import {
  NEIGHBORS, CAPITAL, coastal, link, controller, controlled, atWar, allied, others, holdsCapital, reach, emit, legalStatus, round1
} from './estado.js';
import { mod, factor, curse } from './modificadores.js';
import { bond, pay } from './economia.js';
import { sworn } from './bloques.js';
import { conquer } from './territorio.js';
import { wreck } from './obras.js';
import { moveRange } from './ordenes.js';
import { contract, noted, flattens, hiredAttack, hiredDefense, logBattle, lootFactor, opens, recruitsOf, unseen, without } from './mercenarios.js';

const E = B.effects;
export const quality = (s, c) => {
  const d = s.countries[c].dev;
  return (1 + d.mil * E.mil.combat + d.tec * E.tec.combat + mod(s, c, 'combat')) * (holdsCapital(s, c) ? 1 : B.noCapital);
};
export const militia = (s, pid) => (legalStatus(s, pid) === 'nacional' ? round1((B.militia.base + B.militia.perEco * PROVINCES[pid].eco) * factor(s, controller(s, pid), 'militia')) : 0);
export const mightOf = (s, c) => { let n = s.countries[c].air * B.arms.air.power + s.countries[c].navy * B.arms.navy.power; for (const p of controlled(s, c)) n += s.provinces[p].troops; return n; };

/* ───────── Aire y mar ───────── */
export const ARMS = ['air', 'navy'];
export const armQuality = (s, c, arm) => factor(s, c, arm) * (1 + s.countries[c].dev.tec * E.tec.combat);
/* Cuerpos que cada país destina a apoyar el combate en una provincia, según una lista de órdenes */
export const assigned = (orders, arm, to = null) => (orders || []).reduce((a, o) => a + (o.arm === arm && (o.t === 'apoyo' || o.t === 'bombardeo' || o.t === 'bloqueo') && (!to || (o.t === 'apoyo' && o.to === to)) ? o.n : 0), 0);
/* ¿Llega la aviación (o la flota) de c hasta esa provincia? */
export function armReach(s, c, arm, pid) {
  if (arm === 'navy') return coastal(pid) && controlled(s, c).some(coastal);
  const seen = new Set([pid]); let ring = [pid];
  for (let i = 0; i <= B.arms.air.range; i++) { if (ring.some(p => controller(s, p) === c)) return true; const next = []; for (const p of ring) for (const n of NEIGHBORS[p]) if (!seen.has(n.id)) { seen.add(n.id); next.push(n.id); } ring = next; }
  return false;
}
/* Encuentro de dos fuerzas. a = lo que manda el atacante; d = lo que el defensor asigna allí; idle = lo que tiene sin asignar, que cubre a medias.
   Se anulan entre sí, y solo el sobrante pesa en el combate de tierra. Los cuerpos ociosos frenan, pero no golpean. */
export function duel(arm, a, d, idle) {
  const K = B.arms, cover = d + idle * K.cover, net = a - cover, meet = a && cover ? Math.min(a, cover) : 0;
  return { atk: Math.max(0, net) * K[arm].power, def: Math.min(d, Math.max(0, -net)) * K[arm].power, lossA: a ? K.loss * meet / a : 0, lossD: cover ? K.loss * meet / cover : 0, cover };
}
/* Fuerzas de los dos bandos en una provincia. A y D = {país: {air, navy}} ya destinados; idle = {air, navy} sin asignar de quien controla */
export function skies(s, target, A = {}, D = {}, idle = null) {
  const foe = controller(s, target), sum = (G, arm) => { let n = 0; for (const c in G) n += (G[c][arm] || 0) * armQuality(s, c, arm); return n; }, out = {};
  for (const arm of ARMS) {
    const rest = idle ? idle[arm] : Math.max(0, s.countries[foe][arm] - (D[foe]?.[arm] || 0));
    out[arm] = duel(arm, sum(A, arm), sum(D, arm), (arm === 'navy' && !coastal(target) ? 0 : rest) * armQuality(s, foe, arm));
  }
  return { atk: out.air.atk + out.navy.atk, def: out.air.def + out.navy.def, ...out };
}

/* parts = [{from, n}] · devuelve el poder y los factores que lo explican */
export function attackPower(s, c, target, parts) {
  const cap = CAPITAL[c], hasCap = controller(s, cap) === c, linked = hasCap ? reach(s, c, cap) : {};
  const q = quality(s, c) * (1 + s.countries[c].dev.inf * E.inf.logistics) * (rule(s, 'edge') > 0 ? 1 + B.edge : 1) * factor(s, c, 'attack'), sail = Math.min(1, B.sea + mod(s, c, 'landing'));
  const merc = hiredAttack(s, c, controller(s, target), target, parts);
  let sum = 0, troops = 0, sea = false, cut = false;
  for (const { from, n } of parts) {
    const l = link(from, target), isolated = !(from in linked);
    if (l.sea) sea = true;
    if (isolated) cut = true;
    sum += n * (l.sea ? sail * (merc?.sail ?? 1) : 1) * (isolated ? B.isolated : 1);
    troops += n;
  }
  const flanks = Math.min(B.flank.max, new Set(parts.map(p => p.from)).size - 1);
  const flank = 1 + flanks * (B.flank.bonus + mod(s, c, 'flank'));
  return { power: sum * q * flank * (merc?.k ?? 1), troops, landing: parts.length > 0 && parts.every(p => link(p.from, target).sea), factors: { calidad: q, flanqueo: flank, desembarco: sea, aislado: cut, mercenario: merc && (merc.k !== 1 || (sea && merc.sail !== 1)) ? { id: merc.id, k: merc.k, sail: sea ? merc.sail : 1 } : null } };
}

export function defensePower(s, target, { surprise = false, troops = null, against = null, stand = null, landing = false } = {}) {
  const p = s.provinces[target], c = controller(s, target), info = PROVINCES[target];
  const n = troops ?? p.troops, mil = militia(s, target), q = quality(s, c);
  const even = flattens(s, against, c), ajar = opens(s, against, c), merc = against ? hiredDefense(s, c, against, target) : null;
  const terrain = even ? 1 : B.terrain[info.terrain], fort = ajar ? 1 : 1 + p.fort * B.fort.bonus * factor(s, c, 'fort'), own = (rule(s, 'edge') < 0 ? 1 + B.edge : 1) * factor(s, c, 'defense', ...(even ? [] : ['def_' + info.terrain]), ...(landing ? ['coast'] : [])) * (merc?.k ?? 1);
  const inf = legalStatus(s, target) === 'nacional' ? 1 + s.countries[c].dev.inf * E.inf.defense : 1;
  const ent = surprise || ajar ? 1 : 1 + p.entrench * B.entrench.bonus, hold = (stand ?? p.stand) ? 1 + B.stand : 1;
  let support = 0;
  const helpers = [];
  if (against) for (const a of others(c)) {
    const ally = allied(s, a, c); if (!(ally || sworn(s, a, c, against)) || !atWar(s, a, against)) continue;
    const near = NEIGHBORS[target].filter(x => controller(s, x.id) === a).reduce((t, x) => t + s.provinces[x.id].troops, 0);
    const share = Math.max(ally ? B.bond.support[bond(s, a, c)] : 0, sworn(s, a, c, against) ? B.bloc.support : 0) * factor(s, a, 'support') * factor(s, c, 'support');
    if (near && share) { support += near * share * quality(s, a); helpers.push(a); }
  }
  return { power: (n + mil) * q * terrain * fort * inf * ent * hold * own + support, troops: n, militia: mil, helpers,
    factors: { calidad: q, terreno: terrain, fortificacion: fort, infraestructura: inf, atrincheramiento: ent, resistencia: hold, caracter: own, apoyo: round1(support), mercenario: merc && merc.k !== 1 ? { id: merc.id, k: merc.k } : null, cruce: even && B.terrain[info.terrain] > 1, puerta: ajar && (p.fort > 0 || (!surprise && p.entrench > 0)) } };
}

/* Resultado de enfrentar A contra D: ley cuadrática de Lanchester */
export function outcome(A, D, attackers, defenders) {
  if (A > D) {
    const left = Math.max(1, Math.round(attackers * Math.sqrt(1 - (D / A) ** 2)));
    return { win: true, attackersLeft: left, defendersLeft: Math.floor(defenders * B.defenderRetreat * (D / A)) };
  }
  const r = D > 0 ? A / D : 0;
  return { win: false, attackersLeft: Math.floor(attackers * (B.attackerRetreat[0] + B.attackerRetreat[1] * r)), defendersLeft: Math.ceil(defenders * (1 - B.defenderLoss * r * r)) };
}

/* Pronóstico exacto si el rival no cambia nada en su turno. arms = {air, navy} destinados a apoyar el ataque */
export function forecast(s, c, target, parts, { surprise = null, arms = null, away = false } = {}) {
  const foe = controller(s, target), sur = surprise ?? !atWar(s, c, foe), sky = skies(s, target, arms ? { [c]: arms } : {}, {}, away ? { air: 0, navy: 0 } : null);
  const a = attackPower(s, c, target, parts), d = defensePower(s, target, { surprise: sur, against: c, landing: a.landing });
  a.ground = a.power; a.power += a.troops ? sky.atk : 0;
  return { attack: a, defense: d, sky, surprise: sur, ratio: d.power ? a.power / d.power : 99, ...outcome(a.power, d.power, a.troops, d.troops) };
}

/* Porcentaje de éxito: el combate es exacto, pero los refuerzos del rival llegan antes y no se ven venir.
   need = divisiones de más (o de menos, si es negativo) con las que cambiaría el resultado; max = las que el rival tiene a su alcance. */
export function odds(s, c, target, parts, arms = null) {
  const f = forecast(s, c, target, parts, { arms }), landing = f.attack.landing, foe = controller(s, target), O = B.odds, n0 = s.provinces[target].troops;
  const holds = (n, stand = false) => f.attack.power <= defensePower(s, target, { surprise: f.surprise, against: c, troops: n, stand, landing }).power;
  let max = 0;
  for (const p of Object.keys(reach(s, foe, target, moveRange(s, foe)))) if (p !== target) max += s.provinces[p].troops;
  /* Quien defiende refuerza antes la provincia con más tropas tuyas enfrente */
  const press = p => NEIGHBORS[p].reduce((t, x) => t + (controller(s, x.id) === c ? s.provinces[x.id].troops : 0), 0) - s.provinces[p].troops;
  if (unseen(s, c, foe, f.attack.troops)) max = 0;      // nadie lo ve venir: no hay refuerzo que llegue a tiempo
  const own = press(target), first = !controlled(s, foe).some(p => p !== target && NEIGHBORS[p].some(x => controller(s, x.id) === c) && press(p) > own);
  let need = 0, p, away = false;
  /* hold = lo mismo que need, pero si además ordena resistir a toda costa (0: le basta con la orden) */
  let hold = 0; if (f.win) while (hold <= max && !holds(n0 + hold, true)) hold++;
  const stands = f.win && hold === 0;
  if (f.win) {
    do need++; while (need <= max && !holds(n0 + need));
    const turf = first ? 'first' : 'other', moves = need > max ? 0 : O[f.surprise ? 'peace' : 'war'][turf] * (1 - (need - 1) / max) ** O.curve;
    p = (1 - moves) * (1 - (f.surprise || hold > max ? 0 : O.stand[turf] * (hold ? 1 - (hold - 1) / max : 1)));
  } else {
    do need--; while (n0 + need >= 0 && holds(n0 + need));
    p = n0 + need < 0 ? 0 : O.luck * Math.exp(O.fade * (need + 1));
    /* Si su aviación o su flota sale a otra misión este turno, deja de cubrir la provincia */
    away = !!arms && forecast(s, c, target, parts, { arms, away: true }).win; if (away) p = Math.max(p, O.away);
  }
  return { ...f, foe, need, hold, max, first, stands, away, hopeless: n0 + need < 0 && !away, odds: Math.max(O.min, Math.min(O.max, p)) };
}

/* Reparte supervivientes entre las provincias de salida */
function sendHome(s, group, left) {
  const total = group.parts.reduce((t, p) => t + p.n, 0) || 1;
  let rest = left;
  const back = group.parts.map(p => { const n = Math.floor(left * p.n / total); rest -= n; return { from: p.from, n }; });
  for (let i = 0; rest > 0; i = (i + 1) % back.length) { back[i].n++; rest--; }
  for (const b of back) {
    if (controller(s, b.from) === group.c) s.provinces[b.from].troops += b.n;
    else { const alt = refuge(s, group.c, b.from); if (alt) s.provinces[alt].troops += b.n; }
  }
}
/* Provincia propia vecina adonde replegarse: la capital primero, luego la mejor guarnecida */
export function refuge(s, c, from) {
  const opts = NEIGHBORS[from].filter(n => !n.sea && controller(s, n.id) === c).map(n => n.id);
  return opts.sort((a, b) => (b === CAPITAL[c]) - (a === CAPITAL[c]) || s.provinces[b].troops - s.provinces[a].troops || (a < b ? -1 : 1))[0] || null;
}

/* attacks = [{c, from, to, n}], con las tropas todavía en su provincia de salida.
   fresh = {provincia: divisiones que acaban de llegar} · aid = {provincia: {país: {air, navy}}}, apoyo asignado · idle = {país: {air, navy}}, lo que quedó sin misión */
export function resolveBattles(s, attacks, surprises, aid = {}, idle = {}, fresh = {}) {
  const losses = {}, lose = (c, arm, n) => { (losses[c] ??= { air: 0, navy: 0 })[arm] += n; };
  /* 1. Choques de frente: si dos ejércitos se atacan mutuamente, solo avanza el más fuerte */
  const live = [...attacks];
  for (const a of attacks) for (const b of attacks) {
    if (a.c >= b.c || a.from !== b.to || a.to !== b.from || !live.includes(a) || !live.includes(b)) continue;
    const pa = a.n * quality(s, a.c), pb = b.n * quality(s, b.c);
    const loser = pa > pb || (pa === pb && a.c < b.c) ? b : a;
    live.splice(live.indexOf(loser), 1);
    emit(s, 'choque', 'militar', 1, { who: [loser === a ? b.c : a.c, loser.c], prov: loser.from });
  }
  for (const a of live) s.provinces[a.from].troops -= a.n;

  /* 2. Un grupo por país y objetivo; los aliados que atacan juntos se suman */
  const groups = {};
  for (const a of live) {
    const g = groups[a.to + '>' + a.c] ??= { c: a.c, to: a.to, parts: [], foe: controller(s, a.to) };
    const same = g.parts.find(p => p.from === a.from);
    if (same) same.n += a.n; else g.parts.push({ from: a.from, n: a.n });
  }
  const list = Object.values(groups).map(g => ({ ...g, ...attackPower(s, g.c, g.to, g.parts) }));
  list.sort((x, y) => y.power - x.power || (x.c + x.to < y.c + y.to ? -1 : 1));

  const done = new Set(), reports = [];
  for (const g of list) {
    if (done.has(g)) continue;
    done.add(g);
    const foe = controller(s, g.to);
    if (foe === g.c || !atWar(s, g.c, foe)) { sendHome(s, g, g.troops); continue; }   // otro llegó antes o ya hay paz
    const team = [g];
    for (const h of list) if (!done.has(h) && h.to === g.to && allied(s, h.c, g.c) && atWar(s, h.c, foe)) { team.push(h); done.add(h); }
    const surprise = team.every(x => surprises.has(x.c + '>' + foe));
    /* Aire y mar: cada bando suma lo que él y sus aliados destinaron aquí */
    const sent = aid[g.to] || {}, side = f => Object.fromEntries(Object.entries(sent).filter(([c]) => f(c)));
    const us = side(c => c === g.c || (allied(s, c, g.c) && atWar(s, c, foe))), them = side(c => c === foe || allied(s, c, foe)), sky = skies(s, g.to, us, them, idle[foe]);
    for (const arm of ARMS) {
      for (const c in us) lose(c, arm, us[c][arm] * sky[arm].lossA); for (const c in them) lose(c, arm, them[c][arm] * sky[arm].lossD);
      if (idle[foe] && (arm === 'air' || coastal(g.to))) lose(foe, arm, idle[foe][arm] * B.arms.cover * sky[arm].lossD);
    }
    /* Si nadie vio venir el ataque, lo que llegó este turno entra cuando ya se decidió */
    const late = team.every(x => unseen(s, x.c, foe, x.troops)) ? Math.min(s.provinces[g.to].troops, fresh[g.to] || 0) : 0; s.provinces[g.to].troops -= late;
    const landing = team.every(x => x.landing), base = defensePower(s, g.to, { surprise, against: g.c, landing }), d = { ...base, power: base.power + sky.def };
    const A = team.reduce((t, x) => t + x.power, 0) + sky.atk, ground = A - sky.atk;
    const prov = s.provinces[g.to], capitalHit = Object.values(CAPITAL).includes(g.to);
    const report = { kind: 'batalla', prov: g.to, attacker: g.c, defender: foe, team: team.map(x => x.c), parts: team.flatMap(x => x.parts.map(p => ({ ...p, c: x.c }))),
      A: round1(A), D: round1(d.power), sky: [round1(sky.atk), round1(sky.def)], surprise, sent: team.reduce((t, x) => t + x.troops, 0), held: d.troops, stand: !!prov.stand, late, attack: g.factors, defense: d.factors, helpers: d.helpers };
    /* ¿Decidió el combate un mercenario? Se repite la cuenta sin él */
    const star = contract(s, g.c, foe) ? g.c : contract(s, foe, g.c) ? foe : null;
    if (star) { const plain = without(s, star), a0 = team.reduce((t, x) => t + attackPower(plain, x.c, g.to, x.parts).power, 0) + sky.atk, d0 = defensePower(plain, g.to, { surprise, against: g.c, landing, troops: s.provinces[g.to].troops + late }).power + sky.def; if (a0 > d0 !== A > d.power) { report.star = { c: star, id: contract(s, star, star === foe ? g.c : foe).id }; noted(s, star, star === foe ? g.c : foe, 'turned', 1); } }
    const r = outcome(A, d.power, report.sent, d.troops), fate = (h, back) => logBattle(s, h.c, foe, { won: r.win, attacking: true, fallen: h.troops - back });
    Object.assign(report, { win: r.win, attackersLeft: r.attackersLeft, defendersLeft: r.defendersLeft });
    if (r.win) {
      report.lack = 1; while (report.lack < 99 && defensePower(s, g.to, { surprise, against: g.c, troops: d.troops + report.lack, landing }).power + sky.def < A) report.lack++;
      const alt = prov.stand ? null : refuge(s, foe, g.to);      // quien resiste a toda costa no se repliega
      if (alt) s.provinces[alt].troops += r.defendersLeft; else report.defendersLeft = 0; if (late) { const back = alt || refuge(s, foe, g.to); if (back) s.provinces[back].troops += late; }
      report.retreat = alt;
      prov.troops = 0;
      const mine = Math.max(1, Math.round(r.attackersLeft * g.power / ground));
      let rest = r.attackersLeft - mine;
      for (const h of team.slice(1)) { const n = Math.min(rest, Math.round(r.attackersLeft * h.power / ground)); rest -= n; fate(h, n); sendHome(s, h, n); }
      fate(g, mine); report.change = conquer(s, g.to, g.c);
      if (report.change === 'ocupada') { report.loot = -pay(s, foe, -round1(PROVINCES[g.to].eco * B.loot * lootFactor(s, g.c, foe))); pay(s, g.c, report.loot); noted(s, g.c, foe, 'money', lootFactor(s, g.c, foe) > 1 ? round1(report.loot * (1 - 1 / lootFactor(s, g.c, foe))) : 0); report.band = recruitsOf(s, g.c, foe); noted(s, g.c, foe, 'join', report.band); }
      if (report.change === 'liberada') sendHome(s, g, mine); else prov.troops = mine + (report.band || 0);
    } else {
      prov.troops = r.defendersLeft + late;
      let rest = r.attackersLeft;
      team.forEach((h, i) => { const n = i === team.length - 1 ? rest : Math.min(rest, Math.floor(r.attackersLeft * h.troops / report.sent)); rest -= n; fate(h, n); sendHome(s, h, n); });
    }
    for (const h of team) logBattle(s, foe, h.c, { won: !r.win, attacking: false, fallen: h === g ? d.troops - report.defendersLeft : 0 });
    prov.battleTurn = s.turn;
    prov.entrench = 0;
    emit(s, 'batalla', r.win && capitalHit ? 'critica' : 'militar', r.win ? (capitalHit ? 3 : 2) : 1, { ...report, who: [g.c, foe] });
    reports.push(report);
  }
  /* Bajas de aire y mar: se redondean al final para que los combates pequeños también cuenten */
  for (const c in losses) for (const arm of ARMS) { const n = Math.min(s.countries[c][arm], Math.round(losses[c][arm])); if (n) { s.countries[c][arm] -= n; emit(s, 'bajas', 'militar', 1, { who: [c], arm, n }, [c]); } }
  return reports;
}

/* Bombardeo estratégico: tras los combates, castiga una provincia enemiga. Mata divisiones, daña defensas y paraliza su producción un turno */
export function bombardPower(s, c, to, n, idle = null) {
  const foe = controller(s, to), rest = (idle || s.countries[foe]).air, k = duel('air', n * armQuality(s, c, 'air'), 0, rest * armQuality(s, foe, 'air'));
  const net = k.atk / B.arms.air.power, kill = Math.min(s.provinces[to].troops, Math.floor(net * B.arms.bomb * factor(s, c, 'bomb')));
  return { net, kill, fort: net >= 2 ? 1 : 0, hit: net > 0, lossA: Math.round(n * k.lossA), lossD: Math.round(rest * B.arms.cover * k.lossD) };
}
export function bombard(s, c, to, n, idle) {
  const foe = controller(s, to), r = bombardPower(s, c, to, n, idle), p = s.provinces[to];
  s.countries[c].air = Math.max(0, s.countries[c].air - r.lossA); s.countries[foe].air = Math.max(0, s.countries[foe].air - r.lossD);
  if (r.hit) { p.troops -= r.kill; p.fort = Math.max(0, p.fort - r.fort); p.battleTurn = s.turn; p.entrench = 0; if (r.fort) r.work = wreck(s, to); }
  emit(s, 'bombardeo', 'militar', 2, { who: [c, foe], prov: to, hit: r.hit, kill: r.kill, fort: r.fort, work: r.work || null, lost: r.lossA, foeLost: r.lossD });
}
/* Bloqueo naval: si la flota enviada supera a la que guarda los puertos, el comercio del rival se detiene este turno */
export function blockadePower(s, c, x, n, idle = null) {
  const rest = (idle || s.countries[x]).navy, a = n * armQuality(s, c, 'navy'), d = rest * armQuality(s, x, 'navy'), k = duel('navy', a, d, 0);
  return { works: a > d, a, d, lossA: Math.round(n * k.lossA), lossD: Math.round(rest * k.lossD) };
}
export function blockade(s, c, x, n, idle) {
  const r = blockadePower(s, c, x, n, idle);
  s.countries[c].navy = Math.max(0, s.countries[c].navy - r.lossA); s.countries[x].navy = Math.max(0, s.countries[x].navy - r.lossD);
  if (r.works) curse(s, x, c, B.arms.block, 0, 'bloqueo');
  emit(s, 'bloqueo', 'militar', 2, { who: [c, x], works: r.works, lost: r.lossA, foeLost: r.lossD });
}
