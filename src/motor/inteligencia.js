/* Inteligencia: operaciones secretas sin azar. El resultado depende de los dos servicios, y se conoce antes de dar la orden. */
import { B } from '../datos/balance.js';
import { rule } from '../datos/reglas.js';
import { aliveIds, clamp, controlled, emit, rel, remember, round1, sizeOf } from './estado.js';
import { PROVINCES } from '../datos/provincias.js';
import { garrisonNeed } from './territorio.js';
import { leak } from './compromisos.js';
import { blocAgainst } from './bloques.js';
import { mod, factor, curse } from './modificadores.js';
import { pay } from './economia.js';
import { addTrust } from './diplomacia.js';
import { overhears } from './mercenarios.js';

const O = B.ops;
export const OPS = ['informe', 'discordia', 'sabotaje', 'robo', 'rebeldes'];
export const knows = (s, c, x) => c === x || (s.countries[c].intel[x] || 0) >= s.turn || overhears(s, c, x);
/* Una coalición comparte lo que averigua sobre el país al que se enfrenta */
export const informed = (s, c, x) => knows(s, c, x) || (k => !!k && k.members.includes(c) && k.members.some(m => knows(s, m, x)))(blocAgainst(s, x));
/* Dónde prenderían los rebeldes: la provincia ajena peor guarnecida de ese país */
export const tinder = (s, x) => controlled(s, x).filter(p => PROVINCES[p].origin !== x).sort((a, b) => (s.provinces[a].troops - garrisonNeed(a)) - (s.provinces[b].troops - garrisonNeed(b)) || PROVINCES[b].eco - PROVINCES[a].eco || (a < b ? -1 : 1))[0] || null;
export const opCost = (s, c, op) => Math.round(O[op].cost * sizeOf(c) * factor(s, c, 'opcost'));
export const spySkill = (s, c) => s.countries[c].dev.int + Math.round(mod(s, c, 'spy'));
export const spyGuard = (s, x) => s.countries[x].dev.int + Math.round(mod(s, x, 'counter')) + s.countries[x].alert;
/* El socio con quien mejor se lleva: es la relación que envenena la discordia */
export const closest = (s, x, but) => aliveIds(s).filter(y => y !== x && y !== but && (rel(s, x, y).treaty || rel(s, x, y).trade)).sort((a, b) => (rel(s, x, b).treaty === 'alianza') - (rel(s, x, a).treaty === 'alianza') || rel(s, x, b).trust - rel(s, x, a).trust || (a < b ? -1 : 1))[0] || null;

/* limpio = sale y nadie sabe quién fue · descubierto = sale, pero se sabe · fallido = no sale y se sabe */
export function opForecast(s, c, op, x) {
  const skill = spySkill(s, c) + (op !== 'informe' && informed(s, c, x) ? O.knows : 0), guard = spyGuard(s, x) + O[op].hard, margin = skill - guard;
  const stolen = Math.round(Math.min(s.countries[x].money * O.robo.share, O.robo.max * sizeOf(c)));
  return { skill, guard, margin, result: margin >= O.clean ? 'limpio' : margin >= 0 ? 'descubierto' : 'fallido', stolen, friend: closest(s, x, c), prov: op === 'rebeldes' ? tinder(s, x) : null };
}
export function opCheck(s, c, op, x) {
  if (!OPS.includes(op)) return 'Operación desconocida.'; if (!rule(s, 'spies')) return 'En esta partida no hay espionaje.';
  if (x === c || !s.countries[x]?.alive) return 'Elige un país.';
  if (op === 'rebeldes' && !tinder(s, x)) return 'No controla tierra ajena que sublevar.';
  if (op === 'informe' && knows(s, c, x) && s.countries[c].intel[x] > s.turn) return 'Ya tienes un informe vigente.';
  if (op === 'discordia' && !closest(s, x, c)) return 'No tiene ningún socio con quien enemistarlo.';
  return null;
}
/* Se resuelven en el orden de los países: el primero en actuar encuentra la guardia más baja */
export function runOp(s, c, op, x) {
  if (opCheck(s, c, op, x)) return;
  const f = opForecast(s, c, op, x), won = f.result !== 'fallido', st = s.countries[c], foe = s.countries[x], data = { who: [c, x], op, result: f.result };
  if (won) {
    if (op === 'informe') { st.intel[x] = s.turn + O.informe.turns; leak(s, c, x); }
    if (op === 'rebeldes') { const p = s.provinces[f.prov]; p.troops = Math.max(0, p.troops - O.rebeldes.kill); p.battleTurn = s.turn; if (p.occupier) p.resistance++; data.prov = f.prov; }
    if (op === 'discordia') { addTrust(s, x, f.friend, -O.discordia.trust); data.friend = f.friend; }
    if (op === 'sabotaje') { curse(s, x, c, O.sabotaje.mods, O.sabotaje.turns, 'sabotaje'); if (foe.study) foe.study.left += O.sabotaje.study; }
    if (op === 'robo') { data.n = -pay(s, x, -f.stolen); pay(s, c, data.n); }
  }
  foe.alert += O.alert;
  if (f.result === 'limpio') {
    st.stats.clean++;
    emit(s, 'operacion', 'diplomatica', 2, data, [c]);
    if (op !== 'informe') emit(s, 'misterio', 'diplomatica', 2, { who: [x], op, friend: data.friend, n: data.n, prov: data.prov }, [x]);
    return;
  }
  /* Descubierta: el ofendido no olvida y los demás toman nota */
  addTrust(s, c, x, -O.trust); const r = rel(s, c, x); r.base = clamp(r.base - 4, 0, 100); remember(s, c, x, 'espias', c);
  st.reputation = round1(clamp(st.reputation - O.reputation, 0, 100));
  emit(s, 'escandalo', 'critica', 2, data);
}
