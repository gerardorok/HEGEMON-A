/* IA · coalición: cuando un país está a un paso de ganar, los que desconfían de él lo atacan para no perder.
   Cada nivel decide desde cuándo reaccionan, cuántos se juntan y cuánta confianza basta para que se queden en casa (DIFFICULTIES.rally). */
import { B, DIFFICULTIES, LEVELS, PERSONALITIES } from '../datos/balance.js';
import * as M from '../motor/index.js';

/* Con cuánto empeño frena c a x: entre IA, siempre a fondo; contra una persona, lo que diga el nivel */
export const zeal = (s, c, x) => { if (!s.countries[x].human) return B.rivalry; const D = LEVELS[s.countries[c].ai.difficulty]; return { ...D.rally, contain: D.contain, bloc: D.bloc }; };
/* Confianza a partir de la cual un país no ataca a quien está por ganar. Un pacto vale por unos cuantos puntos; el carácter mueve algo la línea */
export function patience(s, c, x) {
  const P = PERSONALITIES[s.countries[c].ai.personality], r = M.rel(s, c, x);
  return zeal(s, c, x).trust + (P.agg - 0.8) * 12 - (r.treaty === 'pacto' ? 14 * P.loyalty : 0);
}
/* ¿Le parece a c que x está a punto de ganar y quiere impedirlo? Un aliado nunca lo hace */
export function resents(s, c, x, soon = false) {
  const st = s.countries[c]; if (c === x || !st.ai?.active || !st.alive || M.allied(s, c, x)) return false;
  return (soon || M.closeness(s, x) >= zeal(s, c, x).at) && M.rel(s, c, x).trust < patience(s, c, x);
}
/* Quiénes se sumarían ahora a la guerra contra x, del más al menos decidido. Todos razonan con lo que está a la vista, así que llegan a la misma lista.
   soon = como si x ya estuviera en la meta: es lo que la interfaz avisa por adelantado */
export const volunteers = (s, x, soon = false) => M.once(s, 'coalicion' + x + soon, () => {
  const human = s.countries[x].human, R = human ? DIFFICULTIES[s.config.difficulty].rally : B.rivalry, foes = M.enemies(s, x), room = (human ? s.config.foes || 99 : 2) + R.max - foes.length;
  if (room <= 0) return [];
  return M.aliveIds(s).filter(c => !foes.includes(c) && resents(s, c, x, soon) && !(c in s.claims) && M.inContact(s, c, x) && M.enemies(s, c).length <= R.busy && (soon ? s.turn >= M.rel(s, c, x).truceUntil : !M.warCheck(s, c, x)))
    .map(c => ({ c, v: (patience(s, c, x) - M.rel(s, c, x).trust + 15) * Math.sqrt(M.armyOf(s, c) + 1) })).sort((a, b) => b.v - a.v || (a.c < b.c ? -1 : 1)).slice(0, room).map(e => e.c);
});
