/* IA · decide las órdenes del turno: guerra, ofensivas, movimientos, tropas e inversión. */
import { B } from '../datos/balance.js';
import { rule } from '../datos/reglas.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { COUNTRIES } from '../datos/paises.js';
import * as M from '../motor/index.js';
import { analyze, resistanceOf } from './analisis.js';
import { answersCall, ballotOrder } from './diplomatico.js';
import { covet, rethink } from './postura.js';
import { volunteers, zeal } from './coalicion.js';
import { temperOf } from '../datos/temperamentos.js';
import { usePower, research, trade, works, spy, equip, armsFor, strategicStrikes } from './consejo.js';

/* Devuelve { orders, memory }. No modifica el estado. */
export function decide(state, me) {
  const s = state, ctx = analyze(s, me), mem = structuredClone(ctx.st.ai.memory), orders = [];
  const give = o => { if (M.checkOrder(s, me, o, orders)) return false; orders.push(o); return true; };
  const free = p => s.provinces[p].troops - orders.filter(o => o.from === p).reduce((a, o) => a + o.n, 0);
  Object.assign(ctx, { mem, orders, give, free });

  for (const k of s.calls) if (k.to === me && answersCall(ctx, k)) give({ t: 'guerra', target: k.against });
  annexations(ctx);
  const vote = s.summit && ballotOrder(s, me, ctx); if (vote) give(vote);
  if (ctx.st.ai.active) { mem.stance = rethink(ctx, resistanceOf); keepWord(ctx); squeeze(ctx); rally(ctx); warPlan(ctx); coldShoulder(ctx); }
  usePower(ctx);
  offensives(ctx);
  redeploy(ctx);
  holdOut(ctx);
  strategicStrikes(ctx);
  spend(ctx);
  return { orders, memory: mem };
}

/* Nadie engorda a quien está por ganar: los que no son sus aliados le cortan el comercio */
function coldShoulder({ s, me, leader, heat, rush, give }) { for (const x of new Set([...(heat > 0.75 ? [leader] : []), ...rush])) if (M.rel(s, me, x).trade && !M.rel(s, me, x).treaty) give({ t: 'romper', target: x, kind: 'comercio' }); }

/* Promesas: la amenaza rechazada y el acuerdo secreto. Quien tiene poca palabra espera a ver si el otro cumple, y solo va si le conviene */
function keepWord(ctx) {
  const { s, me, P, power, give } = ctx;
  for (const t of s.threats) if (t.from === me && !M.warCheck(s, me, t.to) && power(me) > power(t.to) * 1.1) give({ t: 'guerra', target: t.to });
  for (const p of M.plotsOf(s, me)) {
    const x = p.target; if (M.atWar(s, me, x) || M.warCheck(s, me, x)) continue;
    const pal = M.atWar(s, M.partner(p, me), x), firm = P.loyalty >= 0.8;
    if ((pal || (firm && s.turn >= p.until - 1)) && (firm || power(me) + power(M.partner(p, me)) > power(x) * 1.3)) give({ t: 'guerra', target: x });
  }
}
/* Sanciones: contra quien asusta, contra quien le hace la guerra y contra quien tiene muy mala fama. Una nueva por turno, y se retiran cuando pasa el motivo */
function squeeze(ctx) {
  const { s, me, D, heat, leader, foes, give, eco } = ctx; if (!D.guile) return;
  for (const x of M.others(me)) if (M.rel(s, me, x).sanc[me] && !M.grievance(s, me, x)) give({ t: 'levantar', target: x });
  if (eco.net < 2) return;
  const want = x => (x === leader && heat > 0.5 ? heat : 0) + (foes.includes(x) ? 0.3 : 0) + Math.max(0, 40 - s.countries[x].reputation) / 50 - M.rel(s, me, x).trust / 160 - (M.rel(s, me, x).trade ? 0.3 : 0) + (temperOf(me).sancion || 0) / 30;
  const x = M.others(me).filter(x => s.countries[x].alive && M.grievance(s, me, x)).map(x => [x, want(x)]).filter(k => k[1] > 0.42).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]; if (x) give({ t: 'sancionar', target: x[0] });
}

/* Alguien está por ganar: se le declara la guerra si hay por dónde atacarlo o si, entre todos, pueden con él */
function rally(ctx) {
  const { s, me, rush, power, give, mem } = ctx;
  for (const x of rush) {
    const l = M.atWar(s, me, x) ? [] : volunteers(s, x); if (!l.includes(me)) continue;
    const force = [...l, ...M.enemies(s, x)].reduce((a, c) => a + power(c), 0);
    if ((bestAttacks(ctx, [x], true).length || force > power(x) * 0.8) && give({ t: 'guerra', target: x })) { mem.plan = null; return; }
  }
}
/* Puntos que perdería x si le quitan esa provincia, a ojo */
const bite = (s, x, pid) => (PROVINCES[pid].origin === x ? B.lost.province : 3) + (pid === M.CAPITAL[x] ? B.lost.capital : 0) + (KEYS[pid] && PROVINCES[pid].origin !== x ? 6 : 0);

/* Convertir ocupaciones en territorio propio es prioritario */
function annexations({ s, me, provs, give }) {
  for (const p of provs.filter(p => s.provinces[p].occupier === me).sort((a, b) => PROVINCES[b].eco - PROVINCES[a].eco || (a < b ? -1 : 1))) give({ t: 'anexionar', prov: p });
}

/* Deseo de iniciar una guerra contra cada vecino */
export function warDesire(ctx, x) {
  const { s, me, P, D, power, st } = ctx, r = M.rel(s, me, x);
  if (M.allied(s, me, x) && P.loyalty >= 0.8) return -9;
  const busy = ctx.foes.reduce((a, c) => a + power(c), 0);
  const ratio = Math.min(2.2, Math.max(0, power(me) * 0.72 - busy * 0.6) / resistanceOf(ctx, x));
  const tier = M.scoreOf(s, me).parts.find(p => p.k === 'expansion')?.tier ?? 3;
  let v = (ratio - 1.05) * 0.75 * P.agg * D.warDesire;
  v += (52 - r.trust) / 90 + (COUNTRIES[me].rivals.includes(x) ? 0.07 : 0);
  v += D.score * 0.1 * P.agg * (tier < 3 ? 1 : 0);
  if (M.byLand(s) || s.endless?.how === 'conquista') v += 0.18 * D.score * P.agg;                 // solo cuenta la tierra
  if (rule(s, 'goals').includes('llaves') && [...ctx.contact[x]].some(p => KEYS[p])) v += 0.1 * D.score * P.agg;
  if (x === ctx.leader && ctx.heat) v += ctx.heat * (0.7 + Math.min(0.3, 0.1 * M.enemies(s, x).length));       // al líder se le caen encima, y más si otros ya empezaron
  const aim = st.secret.done ? null : st.secret;
  if (aim && D.score >= 0.6) { if (aim.id === 'siesta' || aim.id === 'cuartel') v -= 0.25; if (aim.t === x && aim.id === 'rival') v += 0.2; if (aim.id === 'llave' && ctx.contact[x].has(aim.p)) v += 0.4; }
  if (D.coordinate && ctx.friends.some(a => M.atWar(s, a, x))) v += 0.22;
  if (M.joined(s, me, x)) v += 0.06 + 0.04 * D.guile; if (M.loanBetween(s, me, x)?.to === x) v -= 0.1;      // no se ataca a quien debe dinero
  v += Math.min(0.15, Math.max(0, ctx.wealth - 1.5) * 0.06);                   // el dinero parado busca destino
  v -= r.treaty === 'alianza' ? 1.3 * P.loyalty : r.treaty === 'pacto' ? 0.62 * P.loyalty : 0;
  v -= r.trade ? 0.12 : 0;
  v -= ctx.foes.length * 0.45 + Math.max(0, 50 - st.reputation) * 0.012;
  v -= M.occupiedBy(s, me).length * 0.09;                                     // digerir antes de volver a comer
  return v;
}

function warPlan(ctx) {
  const { s, me, mem, D, contact, give } = ctx;
  if (mem.plan && (!s.countries[mem.plan.target].alive || M.warCheck(s, me, mem.plan.target) || !contact[mem.plan.target])) mem.plan = null;
  if (s.turn < 3) { mem.plan = null; return; }
  const list = Object.keys(contact).filter(x => !M.warCheck(s, me, x)).map(x => [x, warDesire(ctx, x)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const [x, v] = list[0] || [];
  if (!x || v < 0.22) { if (mem.plan && s.turn - mem.plan.since > 2) mem.plan = null; return; }
  if (mem.plan?.target !== x) mem.plan = { target: x, since: s.turn };
  /* Con concentración previa se espera a tener fuerza reunida; sin ella se declara y ya se verá */
  const ready = bestAttacks(ctx, [x], true).length;
  const waited = s.turn - mem.plan.since;
  if (ready && (!D.mass || waited >= 1)) { if (give({ t: 'guerra', target: x })) mem.plan = null; }
  else if (!D.mass && waited >= 2) { if (give({ t: 'guerra', target: x })) mem.plan = null; }
  else if (waited > 3) mem.plan = null;
}

/* Ataques viables contra una lista de países, ordenados por provecho */
function bestAttacks(ctx, targets, hypothetical = false) {
  const { s, me, P, D, provs, free, need, threat } = ctx, out = [];
  const wish = covet(me), base = D.ratio * P.risk, set = new Set(targets), seen = new Set();
  for (const p of provs) for (const n of M.NEIGHBORS[p]) {
    const x = M.controller(s, n.id);
    if (!set.has(x) || seen.has(n.id)) continue;
    seen.add(n.id);
    const now = ctx.rush.has(x), dare = now ? zeal(s, me, x).dare : 1, min = now ? Math.min(base, Math.max(1.02, base * dare)) : base;      // con la partida en juego se arriesga más
    let parts = M.NEIGHBORS[n.id].filter(k => M.controller(s, k.id) === me).map(k => {
      /* La guarnición necesaria baja si el propio ataque elimina la amenaza */
      const relief = threat[k.id] ? Math.min(1, s.provinces[n.id].troops * M.quality(s, x) / threat[k.id]) : 0;
      const keep = s.provinces[k.id].occupier ? Math.max(M.garrisonNeed(k.id), need[k.id] * (1 - relief)) : need[k.id] * (1 - relief) * (now ? 0.8 * dare : 0.8);
      return { from: k.id, n: Math.floor(free(k.id) - keep) };
    }).filter(k => k.n > 0);
    if (!parts.length) continue;
    const arms = armsFor(ctx, n.id), f0 = q => M.forecast(s, me, n.id, q, { surprise: hypothetical ? true : null, arms });
    if (!D.flank) parts = [parts.sort((a, b) => f0([b]).attack.power - f0([a]).attack.power || (a.from < b.from ? -1 : 1))[0]];
    /* Los niveles altos cuentan con que lleguen refuerzos */
    const wary = D.mass ? 0.22 * M.NEIGHBORS[n.id].filter(k => !k.sea && M.controller(s, k.id) === x).reduce((a, k) => a + s.provinces[k.id].troops, 0) : 0;
    const test = q => { const f = f0(q); return f.attack.power / (f.defense.power + wary); };
    if (test(parts) < min) continue;
    /* Recorta lo que sobra para poder abrir más frentes */
    for (let cut = true; cut;) {
      cut = false;
      for (const k of parts) if (k.n > 1) { k.n--; if (test(parts) >= min * 1.18) cut = true; else k.n++; }
    }
    const info = PROVINCES[n.id];
    let value = info.eco + info.res * 0.4 + (info.origin === me ? 5 : 0) + (n.id === M.CAPITAL[x] ? 5 : 0) + (KEYS[n.id] ? 5 * D.score : 0) + (s.provinces[n.id].occupier === x && info.origin !== x ? 1 : 0) + (now ? bite(s, x, n.id) : 0) + (n.id === wish ? 2 : 0);
    if (M.link(p, n.id).sea) value *= 0.7;
    const total = parts.reduce((a, k) => a + k.n, 0);
    out.push({ to: n.id, parts, arms, value: value * Math.min(1.6, test(parts)) / Math.pow(total + 2, 0.45) });
  }
  return out.sort((a, b) => b.value - a.value || (a.to < b.to ? -1 : 1));
}

function offensives(ctx) {
  const { s, me, D, orders, give } = ctx;
  const targets = [...ctx.foes, ...orders.filter(o => o.t === 'guerra').map(o => o.target)];
  if (!targets.length) return;
  for (let i = 0; i < D.maxAttacks; i++) {
    const a = bestAttacks(ctx, targets).find(a => !orders.some(o => o.t === 'atacar' && o.to === a.to));
    if (!a) return;
    const size = a.parts.reduce((x, k) => x + k.n, 0), have = M.budget(s, me, orders);
    const want = M.attackSupply(size) + a.parts.length;
    if (have.res < want) { const n = Math.ceil(want - have.res); if (n > B.market.limit || !give({ t: 'comprar', n })) return; }
    const mark = orders.length;
    for (const k of a.parts) if (!give({ t: 'atacar', from: k.from, to: a.to, n: k.n })) { orders.length = mark; return; }
    for (const arm of M.ARMS) if (a.arms[arm]) give({ t: 'apoyo', arm, to: a.to, n: a.arms[arm] });
  }
}

/* Lleva tropas de donde sobran a donde hacen falta */
function redeploy(ctx) {
  const { s, me, provs, need, threat, mem, free, give, foes, orders } = ctx;
  const aim = new Set([...foes, ...(mem.plan ? [mem.plan.target] : []), ...orders.filter(o => o.t === 'guerra').map(o => o.target)]);
  const front = provs.filter(p => M.NEIGHBORS[p].some(n => aim.has(M.controller(s, n.id))));
  const have = Object.fromEntries(provs.map(p => [p, free(p)])), range = M.moveRange(s, me);
  const lack = p => need[p] - have[p];
  const weight = p => Math.max(...M.NEIGHBORS[p].filter(n => aim.has(M.controller(s, n.id))).map(n => PROVINCES[n.id].eco * (n.sea ? 0.6 : 1) + (n.id === M.CAPITAL[M.controller(s, n.id)] ? 4 : 0)), 0);
  const needy = provs.filter(p => lack(p) > 0).sort((a, b) => lack(b) * (1 + PROVINCES[b].eco / 6) - lack(a) * (1 + PROVINCES[a].eco / 6) || (a < b ? -1 : 1));
  const send = (from, to, n) => { if (n > 0 && give({ t: 'mover', from, to, n })) { have[from] -= n; have[to] += n; } };
  for (const to of needy) {
    const near = M.reach(s, me, to, range);
    for (const from of Object.keys(near).filter(p => p !== to && lack(p) < 0).sort((a, b) => lack(a) - lack(b) || (a < b ? -1 : 1))) {
      if (lack(to) <= 0) break;
      send(from, to, Math.min(-lack(from), lack(to)));
    }
  }
  if (!front.length) return;
  /* El excedente interior avanza hacia el punto más valioso del frente */
  const goal = [...front].sort((a, b) => weight(b) - weight(a) || (a < b ? -1 : 1))[0];
  const toGoal = M.reach(s, me, goal);
  for (const from of provs) {
    if (front.includes(from) && ctx.D.mass === false) continue;
    const extra = Math.floor(-lack(from) - (front.includes(from) ? have[from] * 0.4 : 0));
    if (extra <= 0 || from === goal || !(from in toGoal)) continue;
    const step = M.reach(s, me, from, range);
    const to = Object.keys(step).filter(p => p !== from && toGoal[p] < toGoal[from]).sort((a, b) => toGoal[a] - toGoal[b] || threat[b] - threat[a] || (a < b ? -1 : 1))[0];
    if (to) send(from, to, extra);
  }
}

/* Medidas de emergencia donde un asalto podría salirle bien al enemigo y con ellas ya no */
function holdOut(ctx) {
  const { s, me, D, foes, orders, give } = ctx;
  if (!D.stand || !foes.length) return;
  const worth = p => PROVINCES[p].eco + (p === M.CAPITAL[me] ? 8 : 0) + (KEYS[p] ? 3 : 0);
  const list = M.menaces(s, me, orders).map(m => ({ p: m.pid, m })).filter(x => x.m.ratio > 1.1 && x.m.ratio < 2.2).sort((a, b) => worth(b.p) - worth(a.p) || (a.p < b.p ? -1 : 1));
  let left = D.stand;
  for (const { p, m: first } of list) {
    if (!left) return;
    let m = first; const arms = armsFor(ctx, p);
    for (const arm of M.ARMS) if (arms[arm] && worth(p) >= 4 && give({ t: 'apoyo', arm, to: p, n: arms[arm] })) m = M.menace(s, me, p, orders) || m;
    if (m.ratio <= 1) continue;
    if (m.own > 1 && m.ratio <= (1 + B.stand) * 1.15 && give({ t: 'resistir', prov: p })) { left--; continue; }
    if (worth(p) >= 5 && m.lack <= B.levy.max * 2) for (let n = Math.min(B.levy.max, m.lack); n > 0; n--) if (give({ t: 'movilizar', prov: p, n })) { left--; break; }
  }
}

/* Reparto del dinero entre tropas, obras e inversión */
function spend(ctx) {
  const { s, me, st, P, D, provs, need, eco, left, give, orders, power, foes } = ctx;
  const bud = () => M.budget(s, me, orders), size = M.sizeOf(me);
  const war = foes.length > 0 || orders.some(o => o.t === 'guerra');

  /* Reserva para anexionar en cuanto se cumpla el plazo */
  const soon = provs.filter(p => s.provinces[p].occupier === me && s.turn - s.provinces[p].since >= rule(s, 'annex') - 1 && !orders.some(o => o.prov === p)).reduce((a, p) => a + M.annexCost(s, me, p), 0);
  const purse = () => (bud().money - soon) - st.money * (1 - D.spend);

  /* Ejército deseado: el mayor entre su tradición y lo que exige la amenaza */
  const strongest = Math.max(0, ...Object.keys(ctx.contact).map(c => power(c) * ctx.hostility(c)));
  const total = provs.reduce((a, p) => a + need[p], 0);
  let army = Math.max(M.HOME_ECO[me] * 0.8 * P.army, strongest * 0.95 * P.army / M.quality(s, me), total);
  if (war) army *= 1.45; else if (ctx.mem.plan) army *= 1.25;
  if (ctx.leader === me && ctx.leaderDanger > 0.5) army *= 1.2;                                // quien va primero se cubre las espaldas
  if (ctx.wealth > 1.6) army *= 1 + Math.min(0.9, (ctx.wealth - 1.6) * 0.3) * P.army;   // con la caja llena, el cuartel crece
  const danger = war && (provs.length < M.HOME[me].length || strongest > power(me));
  const recruit = max => {
    const b = bud(), short = Math.ceil(army - eco.troops - orders.filter(o => o.t === 'reclutar').reduce((a, o) => a + o.n, 0));
    const floor = eco.gross * (danger ? 0 : war ? 0.1 : 0.3) - Math.max(0, bud().money - eco.gross) / Math.max(3, left);
    const afford = Math.floor((eco.net - floor) / M.upkeepPerTroop(s, me)) + (war ? 3 : 0);
    let n = Math.min(short, b.cap, Math.floor(b.res), Math.floor(purse() / M.recruitCost(s, me)), afford, max);
    if (n <= 0) return;
    /* Los reclutas aparecen donde más falta hacen */
    const spots = provs.filter(p => !s.provinces[p].occupier).sort((a, b) => (need[b] - s.provinces[b].troops) - (need[a] - s.provinces[a].troops) || (a < b ? -1 : 1));
    if (spots.length) { const half = Math.ceil(n / 2); give({ t: 'reclutar', prov: spots[0], n: half }); if (n > half) give({ t: 'reclutar', prov: spots[1] || spots[0], n: n - half }); }
  };
  if (war) recruit(danger ? 99 : Math.ceil(M.capacity(s, me) * 0.7));

  /* Obra defensiva en el punto más expuesto */
  const weak = provs.filter(p => !s.provinces[p].occupier && s.provinces[p].fort < B.fort.max && need[p] > s.provinces[p].troops).sort((a, b) => PROVINCES[b].eco - PROVINCES[a].eco || (a < b ? -1 : 1))[0];
  if (weak && (P.risk > 1.05 || danger) && purse() > B.fort.money * 1.5 && bud().res > 5) give({ t: 'fortificar', prov: weak });

  /* Gabinete: negocio del turno, ciencia, espías y cuerpos de aire y mar */
  const awake = (s.turn + M.keyed(me) % D.cabinet) % D.cabinet === 0 || (st.secret.id === 'negocios' && D.cabinet < 4);
  if (awake) trade(ctx, purse);
  const unlock = awake ? research(ctx, purse) : null;
  if (D.works && (awake || D.works > 1)) works(ctx, purse, D.works);
  if (D.score >= 0.6) spy(ctx, purse);
  equip(ctx, purse, war);
  const muralla = st.secret.id === 'muralla' && !st.secret.done && provs.filter(p => s.provinces[p].fort < B.fort.max).sort((a, b) => s.provinces[b].fort - s.provinces[a].fort || (a < b ? -1 : 1))[0];
  if (muralla && purse() > B.fort.money && bud().res > 5) give({ t: 'fortificar', prov: muralla });

  /* Inversión: valor de cada nivel en lo que queda de partida, según el carácter */
  const phValue = 3.2 * size * D.score, produce = eco.produce / (1 + st.dev.eco * 0.12 + st.dev.tec * 0.05);
  const alive = M.aliveIds(s), pad = B.objectives.influencia.pad;
  const infGain = M.influenceGain(s, me), infEnd = pad + alive.reduce((a, c) => a + s.countries[c].influence + M.influenceGain(s, c) * left, 0) / alive.length;
  const infPts = extra => progress(s, 'influencia', (st.influence + pad + (infGain + extra) * left) / infEnd);
  const lead = M.METRICS.vanguardia(s, me);
  const value = {
    eco: 0.12 * produce * left * 0.85 + growthBonus(ctx) * phValue,
    tec: 0.05 * produce * left + eco.troops * 0.25 + (progress(s, 'vanguardia', lead + 0.95) - progress(s, 'vanguardia', lead)) * phValue + size * 2,
    mil: eco.troops * (war ? 0.75 : 0.35) + 2 * size,
    inf: M.capacity(s, me) * 0.8 + eco.res * 0.3 + size * 2,
    dip: (infPts(B.effects.dip.influence) - infPts(0)) * phValue + 4 * size,
    int: size * (3.2 + 5 * ctx.heat + (ctx.leader === me ? 4 * ctx.leaderDanger : 0) + (st.secret.id === 'sombras' && !st.secret.done ? 7 : 0))
  };
  if (unlock) value[unlock] += size * 7;
  const areas = () => B.areas.filter(a => M.investCost(s, me, a) && !orders.some(o => o.area === a)).map(a => ({ a, v: value[a] * (P[a] ?? 1) / M.investCost(s, me, a).money, k: M.investCost(s, me, a) })).sort((x, y) => y.v - x.v || (x.a < y.a ? -1 : 1));
  for (let i = 0; i < D.projects; i++) {
    const best = areas()[0];
    if (!best || best.v < (ctx.wealth > 1 ? 0.12 : 0.3) || left < 1) break;
    if (best.k.money > purse() || best.k.cap > bud().cap) {
      const alt = areas().slice(1).find(x => x.v > best.v * 0.7 && x.k.money <= purse() && x.k.cap <= bud().cap);
      if (!alt || !give({ t: 'invertir', area: alt.a })) break;
    } else if (!give({ t: 'invertir', area: best.a })) break;
  }
  if (!war) recruit(Math.ceil(M.capacity(s, me) * 0.8));
  const extra = Math.floor(bud().res - 14 - eco.troops * 0.5);
  if (extra >= 3 && (s.market.price >= B.market.price * 0.75 || extra > 20)) give({ t: 'vender', n: Math.min(B.market.limit, extra) });
}
/* Puntos de un objetivo interpolados entre niveles: mide cuánto acerca cada paso aunque no complete el siguiente */
function progress(s, k, v) {
  if (M.byLand(s) || !rule(s, 'goals').includes(k)) return 0;
  const o = B.objectives[k], t = [k === 'vanguardia' ? -0.8 : 0.8, ...o.tiers], p = [0, ...o.pts];
  if (v <= t[0]) return 0;
  for (let i = 1; i < t.length; i++) if (v < t[i]) return p[i - 1] + (p[i] - p[i - 1]) * (v - t[i - 1]) / (t[i] - t[i - 1]);
  return p[p.length - 1];
}
/* Puntos que acerca un nivel más de economía */
function growthBonus({ s, me }) {
  const p = M.scoreOf(s, me).parts.find(x => x.k === 'crecimiento');
  return p?.next ? Math.min(10, 10 * 0.12 / Math.max(0.12, p.next - p.v)) : 0;
}
