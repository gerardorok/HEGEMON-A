/* IA · decisiones de gabinete: habilidad nacional, investigación, negocios, espionaje, aviación y flota. */
import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import { TECH_LIST, BRANCHES } from '../datos/tecnologias.js';
import { temperOf } from '../datos/temperamentos.js';
import * as M from '../motor/index.js';

const wants = (ctx, ...ids) => !ctx.st.secret.done && ids.includes(ctx.st.secret.id);

/* Habilidad: las de guerra, cuando hay con quién; las de caja, en cuanto se pueden pagar; las dirigidas, contra o a favor de quien más convenga */
export function usePower(ctx) {
  const { s, me, give, foes, orders } = ctx, p = M.powerOf(me), cost = M.powerCost(me), m = p.mods || {};
  if (M.powerCheck(s, me) || ctx.st.money < cost.money || ctx.st.res < cost.res) return;
  const war = foes.length > 0 || orders.some(o => o.t === 'guerra'), martial = m.attack || m.defense || m.flank || m.air;
  if (martial && !war) return;
  if (m.recruit && ctx.eco.troops > M.HOME_ECO[me] * 1.4) return;
  if (p.calm && ctx.st.warTurns < 5 && foes.length) return;
  let target;
  if (p.target) {
    const list = M.aliveIds(s).filter(x => x !== me && !M.allied(s, me, x) && !M.powerCheck(s, me, x));
    const score = x => (p.curse ? (M.atWar(s, me, x) ? 1 : 0) + (x === ctx.leader ? ctx.heat * 1.5 : 0) + M.tradePartners(s, x).length * 0.12 - M.rel(s, me, x).trust / 120 : (ctx.contact[x] ? 1 : 0) + ctx.power(x) / 80 - (M.rel(s, me, x).trust > 78 ? 2 : 0) - (x === ctx.leader ? ctx.heat : 0));
    target = list.sort((a, b) => score(b) - score(a) || (a < b ? -1 : 1))[0];
    if (!target || (p.curse && score(target) < 0.4)) return;
  }
  if (give({ t: 'habilidad', ...(target ? { target } : {}) })) ctx.s = M.withPower(s, me);
}

/* Investigación: valor de cada avance para este país, con un gusto propio fijo para que no todos sigan el mismo camino */
export function pickTech(ctx) {
  const { s, me, P, foes } = ctx, war = foes.length > 0 || ctx.mem.plan, coast = M.HOME[me].some(M.coastal), front = Object.keys(ctx.contact).length;
  const w = { eco: 1.25 * P.eco, ind: 0.95 + (war ? 0.2 : 0), tie: 0.9 * P.mil + (war ? 0.35 : 0), air: 0.7 * P.mil + (war ? 0.25 : 0) + (wants(ctx, 'cielo') ? 0.5 : 0), mar: coast ? 0.45 * P.mil : 0, int: 0.55 + 0.4 * ctx.heat + (wants(ctx, 'sombras') ? 0.7 : 0), inf: 0.75 * P.inf, dip: 0.8 * P.dip + (wants(ctx, 'aliados') ? 0.4 : 0) };
  const extra = { tieB: P.agg < 1 ? 0.3 : 0, tieA: P.agg >= 1 ? 0.3 : 0, ecoA: M.tradePartners(s, me).length > 2 ? 0.25 : -0.1, marA: 0.1, intB: ctx.leader === me ? 0.4 : 0, infB: P.agg < 0.7 && front ? 0.2 : 0, indA: ctx.eco.res > 7 ? 0.25 : 0 };
  return TECH_LIST.filter(t => !M.hasTech(s, me, t.id) && !(t.id !== t.base && M.hasTech(s, me, M.rivalTech(t.id)))).map(t => ({ t, v: (w[t.branch] + (extra[t.id] || 0)) * (t.level > 1 ? 1.05 : 1) + (M.keyed(me + t.id) % 100) / 300 }))
    .sort((a, b) => b.v - a.v || (a.t.id < b.t.id ? -1 : 1));
}
export function research(ctx, purse) {
  const { s, me, st, give } = ctx; if (st.study) return null;
  const list = pickTech(ctx), ready = list.filter(x => !M.studyCheck(s, me, x.t.id));
  if (ready.length && ready[0].v > 0.5 && M.studyCost(s, me, ready[0].t.id) <= purse()) give({ t: 'investigar', id: ready[0].t.id });
  /* Área que conviene subir para desbloquear lo que más interesa */
  const next = list.find(x => M.studyCheck(s, me, x.t.id)?.startsWith('Requiere')); return next && (!ready.length || next.v > ready[0].v) ? BRANCHES[next.t.branch].area : null;
}

/* Obras: la que antes se paga. El valor de un recurso depende de si faltan o sobran; el de la industria, de si se queda corta */
export function works(ctx, purse, max) {
  const { s, me, eco, D, foes, orders, give, provs, left } = ctx, size = M.sizeOf(me), war = foes.length > 0 || ctx.mem.plan;
  /* Materia prima para cinco turnos y capacidad industrial para gastar los ingresos: lo que falta vale más que lo que sobra */
  const use = 1.5 + eco.troops * 0.06 + (war ? 2.5 : 0), stock = ctx.st.res + (eco.res - use) * 5, res = stock < 4 ? 2.6 : stock < 14 ? 1.5 : 0.6;
  const cap = Math.min(1.6, (war ? 1 : 0.75) * eco.gross / 3.2 / Math.max(1, M.capacity(s, me))), grow = M.factor(s, me, 'resources');
  const growth = 3.2 * size * D.score * 10 / Math.max(1, ctx.st.baseIncome * 0.9);                    // lo que acerca cada moneda al milagro económico
  for (let i = 0; i < max; i++) {
    const made = orders.filter(o => o.t === 'construir').length; let best = null;
    for (const p of provs) for (const w of M.WORKS) {
      if (M.workCheck(s, me, p, w, orders)) continue;
      const k = M.workCost(s, me, w), gain = M.workBase(p, w), risk = ctx.threat[p] > s.provinces[p].troops * 1.5 && foes.length ? 0.4 : 1, same = s.provinces[p].works.every(x => x === w) ? 1.06 : 0.94;
      const v = (w === 'ext' ? gain * grow * res : w === 'fab' ? gain * (1 + growth / left) - B.works.fab.eats * res : gain * cap) * same * risk * left / (k.money + k.res * res + k.cap);
      if (v > 1.5 && k.money <= purse() && (!best || v > best.v)) best = { v, p, w };
    }
    if (!best || made > max || !give({ t: 'construir', prov: best.p, work: best.w })) return;
  }
}

/* Negocios: lo que deja cada uno, descontando el riesgo de no poder cumplir */
export function trade(ctx, purse) {
  const { s, me, st, P, foes, give, mem } = ctx, u = M.dealUnit(s, me), rate = M.sellPrice(s, me) + 0.8;
  const value = o => {
    const gain = o.now + o.pay - o.money + (o.resNow - o.res) * rate;
    switch (o.id) {
      case 'mina': return gain * (foes.length && M.NEIGHBORS[o.prov].some(n => foes.includes(M.controller(s, n.id))) ? 0.1 : 0.9);
      case 'turismo': return mem.plan ? -1 : gain * 0.9;
      case 'contrato': return gain * (M.rel(s, me, o.with).trust > 40 ? 0.95 : 0.4);
      case 'obra': return M.bond(s, me, o.with) >= B.deals.obra.level ? gain * 0.95 + 2 : -1;
      case 'armas': return gain - (o.against && M.allied(s, me, o.against) ? 99 : o.against && ctx.contact[o.against] ? 5 : 1) - (o.with === ctx.leader ? 8 * ctx.heat : 0);
      case 'contrabando': return gain * 0.8 - o.reputation * (P.loyalty > 1 ? 1 : 0.45) - (st.reputation < 55 ? 9 : 0);
      case 'bonos': return ctx.wealth < 0.5 || foes.length ? u * 0.35 : -1;
      case 'feria': return P.dip > 1 ? -1 : gain * 0.35;
      case 'cosecha': return st.res < 8 ? gain : gain * 0.4;
      case 'privatizar': return ctx.eco.stability >= 95 ? gain * 0.7 : -1;
      default: return -1;
    }
  };
  const pick = M.dealOffers(s, me).filter(o => o.money <= purse() && !M.dealCheck(s, me, o.id)).map(o => ({ o, v: value(o) })).sort((a, b) => b.v - a.v || (a.o.id < b.o.id ? -1 : 1))[0];
  if (pick && pick.v > u * 0.12) give({ t: 'negocio', id: pick.o.id });
}

/* Espionaje: contra quien va primero, contra el enemigo y, si no hay riesgo, contra quien tenga la caja llena */
export function spy(ctx, purse) {
  const { s, me, P, foes, give } = ctx; if (M.spySkill(s, me) < 1) return;
  const list = [], cash = purse();
  for (const x of M.aliveIds(s)) {
    if (x === me || M.allied(s, me, x) || (M.rel(s, me, x).treaty && P.loyalty >= 1)) continue;
    const war = foes.includes(x), hot = x === ctx.leader ? ctx.heat : 0;
    for (const op of ctx.D.guile > 1 ? ['sabotaje', 'robo', 'discordia', 'rebeldes'] : ['sabotaje', 'robo', 'discordia']) {
      if (M.opCheck(s, me, op, x) || M.opCost(s, me, op) > cash) continue;
      const f = M.opForecast(s, me, op, x); if (f.result === 'fallido' || (f.result === 'descubierto' && (P.loyalty > 1.1 || (!war && hot < 0.7)))) continue;
      const v = (war ? 1 : 0) + hot * 2.4 + (wants(ctx, 'sombras') && f.result === 'limpio' ? 1 : 0) + (wants(ctx, 'aislar') && ctx.st.secret.t === x && op === 'discordia' ? 1.4 : 0)
        + { sabotaje: 0.1 + M.HOME_ECO[x] / 90, robo: f.stolen / 14 - (f.stolen <= M.opCost(s, me, op) ? 2 : 0), discordia: M.allies(s, x).length ? 0.2 : -0.6, rebeldes: f.prov ? 0.1 + PROVINCES[f.prov].eco / 16 + (PROVINCES[f.prov].origin === me ? 0.6 : 0) : -9 }[op] + (temperOf(me).spy || 0) - M.rel(s, me, x).trust / 110 - (f.result === 'descubierto' ? 1 : 0);
      list.push({ op, x, v });
    }
  }
  list.sort((a, b) => b.v - a.v || (a.x + a.op < b.x + b.op ? -1 : 1));
  if (list[0]?.v > 0.55) give({ t: 'espiar', op: list[0].op, target: list[0].x });
}

/* Aviones y barcos disponibles para una provincia, según lo ya asignado */
export function armsFor(ctx, pid) {
  const key = arm => arm + pid, memo = (ctx.reachMemo ??= {}), out = {};
  for (const arm of M.ARMS) out[arm] = (memo[key(arm)] ??= M.armReach(ctx.s, ctx.me, arm, pid)) ? Math.max(0, M.idleArms(ctx.s, ctx.me, arm, ctx.orders)) : 0;
  return out;
}
/* Lo que sobra al final del turno: bombardear y bloquear */
export function strategicStrikes(ctx) {
  const { s, me, give, orders } = ctx, foes = [...ctx.foes]; if (!foes.length || ctx.D.maxAttacks < 2) return;
  const jets = M.idleArms(s, me, 'air', orders), ships = M.idleArms(s, me, 'navy', orders);
  /* Si el enemigo también vuela, la mitad se queda en casa cubriendo */
  const spare = foes.some(x => s.countries[x].air > 1) ? Math.floor(jets * 0.6) : jets;
  if (spare > 0) {
    const best = foes.flatMap(x => M.controlled(s, x)).filter(p => !orders.some(o => o.t === 'atacar' && o.to === p)).map(p => ({ p, r: M.bombardPower(s, me, p, spare) })).filter(x => x.r.kill >= 1 && x.r.lossA <= x.r.kill).map(x => ({ ...x, v: x.r.kill + PROVINCES[x.p].eco * 0.4 })).sort((a, b) => b.v - a.v || (a.p < b.p ? -1 : 1)).find(x => armsFor(ctx, x.p).air > 0);
    if (best) give({ t: 'bombardeo', arm: 'air', to: best.p, n: spare });
  }
  if (ships > 1) { const x = foes.filter(x => M.tradePartners(s, x).length && M.blockadePower(s, me, x, ships).works).sort((a, b) => M.tradePartners(s, b).length - M.tradePartners(s, a).length || (a < b ? -1 : 1))[0]; if (x) give({ t: 'bloqueo', arm: 'navy', target: x, n: ships }); }
}
/* Compra de aviones y barcos: seguir el paso de los vecinos hostiles y, si sobra dinero, adelantarse */
export function equip(ctx, purse, war) {
  const { s, me, P, give, st } = ctx, size = M.sizeOf(me), bud = () => M.budget(s, me, ctx.orders);
  const rivals = Object.keys(ctx.contact), top = arm => Math.max(0, ...rivals.map(c => s.countries[c][arm] * ctx.hostility(c)));
  const cap = { air: size * 3 * P.mil, navy: M.HOME[me].some(M.coastal) ? size * 2 * P.mil : 0 };
  for (const arm of M.ARMS) {
    const aim = Math.max(Math.min(cap[arm], top(arm) * 1.1 + (war ? 1 : 0)), wants(ctx, 'cielo') && arm === 'air' ? Math.max(...rivals.map(c => s.countries[c].air), 0) + 1 : 0) + (ctx.wealth > 1.8 ? 1 : 0);
    if (st[arm] < Math.floor(aim) && purse() > M.armCost(s, me, arm).money * 1.2 && bud().res > 6 && ctx.eco.net > ctx.eco.gross * 0.2) give({ t: 'equipar', arm, n: 1 });
  }
}
