/* Habilidad nacional: condición, coste, efecto, duración y espera. Los datos están en datos/naciones.js. */
import { NATIONS } from '../datos/naciones.js';
import { rule } from '../datos/reglas.js';
import { aliveIds, atWar, enemies, holdsCapital, others, rel, round1, sizeOf, emit, TOUCH } from './estado.js';
import { boosted, curse } from './modificadores.js';
import { economyReport, occupiedBy, pay, tradePartners } from './economia.js';
import { addTrust } from './diplomacia.js';
import { withHires } from './mercenarios.js';

const MAX_WARS = 6;
export const powerOf = c => NATIONS[c].power;
export const powerCost = c => ({ money: Math.round((powerOf(c).cost.money || 0) * sizeOf(c)), res: powerOf(c).cost.res || 0 });
/* Guerras en curso entre terceros */
export const foreignWars = (s, c) => { let n = 0; const ids = aliveIds(s); for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (ids[i] !== c && ids[j] !== c && atWar(s, ids[i], ids[j])) n++; return n; };

/* null si se puede usar ahora, o el motivo por el que no */
export function powerCheck(s, c, target = null) {
  const p = powerOf(c), [need, n] = p.need || []; if (!rule(s, 'powers')) return 'En esta partida no hay habilidades nacionales.';
  if (s.turn < s.countries[c].ready) { const k = s.countries[c].ready - s.turn; return `Estará lista en ${k} ${k === 1 ? 'turno' : 'turnos'}.`; }
  if (!holdsCapital(s, c)) return 'Sin la capital no se puede usar.';
  if (need === 'comercio' && tradePartners(s, c).length < n) return `Necesitas ${n} ${n === 1 ? 'tratado comercial' : 'tratados comerciales'}.`;
  if (need === 'paz' && enemies(s, c).length) return 'Solo se puede usar en paz.';
  if (need === 'guerra' && !enemies(s, c).length) return 'Solo se puede usar en guerra.';
  if (need === 'guerras' && foreignWars(s, c) < n) return `Tiene que haber ${n} guerras ajenas en curso.`;
  if (need === 'limpio' && occupiedBy(s, c).length) return 'Solo si no ocupas territorio ajeno.';
  if (p.target === 'pais' && target !== null) {
    if (target === c || !s.countries[target]?.alive) return 'Elige un país.';
    if (p.trust?.target && atWar(s, c, target)) return 'No funciona con un país en guerra contigo.';
  }
  return null;
}
export function applyPower(s, c, target) {
  const p = powerOf(c), st = s.countries[c], T = p.trust || {}, now = p.now || {}, trust = (x, v) => { if (s.countries[x].alive && !atWar(s, c, x)) addTrust(s, c, x, v); };
  let money = (now.money || 0) + (now.income || 0) * economyReport(s, c).gross + (now.partner || 0) * tradePartners(s, c).length + (now.wars || 0) * Math.min(MAX_WARS, foreignWars(s, c));
  money = pay(s, c, round1(money));
  if (now.res) st.res = round1(st.res + now.res); if (now.influence) st.influence = round1(st.influence + now.influence);
  if (p.mods) st.boost = s.turn + p.turns - 1;
  if (p.calm) st.warTurns = 0;
  if (p.curse) curse(s, target, c, p.curse, p.turns - 1, p.name);
  if (p.reveal) for (const x of others(c)) st.intel[x] = s.turn + p.reveal;
  if (T.all) for (const x of others(c)) trust(x, T.all);
  if (T.partners) for (const x of tradePartners(s, c)) trust(x, T.partners);
  if (T.neighbors) for (const x of TOUCH[c]) trust(x, T.neighbors);
  if (T.target) trust(target, T.target);
  st.ready = s.turn + p.wait;
  emit(s, 'habilidad', 'diplomatica', 2, { who: target ? [c, target] : [c], money });
}

/* Estado con la habilidad ya en marcha: para calcular pronósticos del mismo turno en que se activa */
export const withPower = (s, c) => (powerOf(c).mods && !boosted(s, c) ? { ...s, countries: { ...s.countries, [c]: { ...s.countries[c], boost: s.turn + powerOf(c).turns - 1 } } } : s);
/* Lo mismo con todo lo que surte efecto antes de los combates: la habilidad y los mercenarios recién contratados */
export const preview = (s, c, orders) => withHires(orders.some(o => o.t === 'habilidad') ? withPower(s, c) : s, c, orders);
/* ¿Puede este país reforzar un ataque este mismo turno con su habilidad? */
export const couldStrike = (s, c) => { const p = powerOf(c), k = powerCost(c), m = p.mods; return !!m && !boosted(s, c) && !!(m.attack || m.air || m.navy || m.flank) && s.countries[c].money >= k.money && s.countries[c].res >= k.res && powerCheck(s, c) === null; };
