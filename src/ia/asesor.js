/* Asesor: qué haría un gobierno prudente en el lugar de una persona. Razona con lo mismo que ve cualquiera y nunca propone empezar una guerra. */
import { COUNTRIES } from '../datos/paises.js';
import * as M from '../motor/index.js';
import { decide } from './estratega.js';

/* Consejos del turno, del más al menos urgente: [{ k, orders, prov?, foe?, odds? }]. Cada uno se aplica entero */
export function advise(state, me) {
  const s = M.clone(state);
  s.countries[me].ai = { personality: COUNTRIES[me].personality, difficulty: 'gabinete', active: true, memory: {} };
  const all = M.reading(s, () => decide(s, me).orders), out = [], pick = t => all.filter(o => o.t === t);
  for (const o of pick('anexionar')) out.push({ k: 'anexionar', prov: o.prov, orders: [o] });
  /* Ofensivas solo contra quien ya es enemigo y si pintan bien */
  for (const to of [...new Set(pick('atacar').map(o => o.to))]) {
    const foe = M.controller(state, to), orders = all.filter(o => (o.t === 'atacar' || o.t === 'apoyo') && o.to === to); if (!M.atWar(state, me, foe)) continue;
    const arms = { air: M.assigned(orders.filter(o => o.t === 'apoyo'), 'air', to), navy: M.assigned(orders.filter(o => o.t === 'apoyo'), 'navy', to) }, odds = M.odds(state, me, to, orders.filter(o => o.t === 'atacar').map(o => ({ from: o.from, n: o.n })), arms).odds;
    if (odds >= 0.7) out.push({ k: 'atacar', prov: to, foe, odds, orders });
  }
  for (const o of pick('construir')) out.push({ k: 'construir', prov: o.prov, orders: [o] });
  for (const t of ['investigar', 'negocio']) for (const o of pick(t)) out.push({ k: t, orders: [o] });
  for (const o of pick('invertir')) out.push({ k: 'invertir', orders: [o] });
  for (const o of pick('habilidad')) if (!o.target) out.push({ k: 'habilidad', orders: [o] });
  const levy = pick('reclutar'); if (levy.length) out.push({ k: 'reclutar', orders: levy });
  const march = pick('mover').filter(o => state.provinces[o.from]); if (march.length) out.push({ k: 'mover', orders: march });
  for (const o of [...pick('comprar'), ...pick('vender')]) out.push({ k: o.t, orders: [o] });
  return out;
}
/* Lo que todavía se puede aplicar con las órdenes que ya hay */
export function pending(state, me, tips, orders) {
  return tips.filter(tip => {
    const q = [...orders]; let some = false;
    for (const o of tip.orders) { if (orders.some(x => JSON.stringify(x) === JSON.stringify(o))) continue; if (M.checkOrder(state, me, o, q)) return false; q.push(o); some = true; }
    return some;
  });
}
