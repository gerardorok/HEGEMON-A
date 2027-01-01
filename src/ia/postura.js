/* IA · postura: qué prioriza un gobierno según cómo le va. Se revisa cada turno con lo que está a la vista, y la personalidad solo la matiza.
   Cada nivel decide cuánto pesa (DIFFICULTIES.adapt): en los suaves la IA apenas cambia de idea; en Extremo, del todo. */
import { PERSONALITIES, LEVELS } from '../datos/balance.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { temperOf } from '../datos/temperamentos.js';
import * as M from '../motor/index.js';

/* Lo que cada postura multiplica en la personalidad */
export const STANCES = {
  crecer: { eco: 1.2, tec: 1.1, agg: 0.85, army: 0.95 },
  modernizar: { tec: 1.5, eco: 1.1, agg: 0.8 },
  defender: { army: 1.2, mil: 1.15, inf: 1.1, agg: 0.7, risk: 1.06 },
  conquistar: { agg: 1.25, army: 1.12, mil: 1.1, eco: 0.95, risk: 0.98 },
  frenar: { agg: 1.12, army: 1.08, dip: 1.12 },
  rematar: { army: 1.15, dip: 1.15, risk: 1.04 }
};
/* Batallas propias de los últimos turnos: quien se estrella se vuelve prudente, quien acierta se anima */
const RECENT = 5;
function lessons(s, me) {
  let won = 0, lost = 0;
  for (let i = s.log.length - 1; i >= 0 && s.turn - s.log[i].turn <= RECENT; i--) { const e = s.log[i]; if (e.kind === 'batalla' && e.attacker === me) e.win ? won++ : lost++; }
  return Math.max(0.95, Math.min(1.15, 1 + lost * 0.05 - won * 0.015));
}
/* Personalidad con la que decide hoy: la del gobierno, el temperamento del país, su postura y lo aprendido */
export function humor(s, me) {
  const ai = s.countries[me].ai, k = LEVELS[ai.difficulty].adapt, P = { ...PERSONALITIES[ai.personality] }, T = temperOf(me), tilt = STANCES[ai.memory.stance?.id] ?? {};
  for (const x of ['agg', 'risk', 'army']) if (T[x]) P[x] *= T[x];
  for (const x in tilt) P[x] *= Math.pow(tilt[x], k);
  P.risk *= Math.pow(lessons(s, me), k); if (ai.memory.stance?.id === 'defender') P.sociable += 4 * k;
  return P;
}
/* Qué postura conviene, con su motivo. Cambiar de idea exige una razón clara o que pase un tiempo */
export function rethink(ctx, resist) {
  const { s, me, st, power, P, heat, leader } = ctx, old = st.ai.memory.stance, mine = Math.max(1, power(me)), list = [], add = (id, v, x = null) => list.push({ id, v, x });
  const fear = Object.keys(ctx.contact).map(x => ({ x, v: power(x) * ctx.hostility(x) / mine })).sort((a, b) => b.v - a.v || (a.x < b.x ? -1 : 1))[0], lost = M.HOME[me].filter(p => M.controller(s, p) !== me).length;
  if (fear) add('defender', fear.v - 0.62 + Math.min(0.6, lost * 0.2), fear.x);
  const prey = Object.keys(ctx.contact).filter(x => !M.allied(s, me, x)).map(x => ({ x, v: mine * 0.72 / resist(ctx, x) })).sort((a, b) => b.v - a.v || (a.x < b.x ? -1 : 1))[0];
  if (prey) add('conquistar', Math.min(0.9, (prey.v - 0.85) * 0.7) * P.agg, prey.x);
  if (heat) add('frenar', heat * 0.9 - 0.12 + (ctx.rush.size ? 0.35 : 0), leader);
  add('rematar', M.closeness(s, me) - 0.15);
  const ids = M.aliveIds(s), mean = ids.reduce((a, c) => a + M.knowledge(s.countries[c]), 0) / ids.length; add('modernizar', 0.12 + (mean - M.knowledge(st)) * 0.3);
  add('crecer', 0.3);
  for (const k of list) if (old?.id === k.id) k.v += 0.15;
  const best = list.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1))[0], now = list.find(k => k.id === old?.id);
  if (now && best.id !== old.id && s.turn - old.since < 3 && best.v - now.v < 0.35) return { ...old, x: now.x };
  return { id: best.id, x: best.x, since: best.id === old?.id ? old.since : s.turn };
}
/* Interés territorial: la provincia vecina que más le tienta, siempre la misma */
const prize = p => PROVINCES[p].eco + PROVINCES[p].res * 0.4 + (KEYS[p] ? 6 : 0);
export const covet = c => [...new Set(M.HOME[c].flatMap(p => M.NEIGHBORS[p].map(n => n.id)))].filter(p => PROVINCES[p].origin !== c).sort((a, b) => prize(b) - prize(a) || (a < b ? -1 : 1))[0] || null;
/* Lo que una persona puede saber de la postura ajena: la cuentan los amigos, los socios de coalición y los espías */
export const reveals = (s, me, c) => c !== me && !!s.countries[c].ai?.active && (M.bond(s, me, c) >= 3 || M.mates(s, me, c) || M.informed(s, me, c));
export const PREFERS = P => [...['eco', 'mil', 'tec', 'inf', 'dip']].sort((a, b) => P[b] - P[a] || (a < b ? -1 : 1)).slice(0, 2);
