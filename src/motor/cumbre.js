/* Cumbre continental: cada tantos turnos se vota una propuesta que sale de cómo está el mapa. Cada país pesa según su influencia. */
import { B } from '../datos/balance.js';
import { rule } from '../datos/reglas.js';
import { aliveIds, emit, rel, round1 } from './estado.js';
import { economyReport, nearOf, pay } from './economia.js';
import { curse } from './modificadores.js';
import { changeReputation } from './diplomacia.js';
import { danger } from './presion.js';
import { alivePairs } from './compromisos.js';

const S = B.summit, by = f => (a, b) => f(b) - f(a) || (a < b ? -1 : 1);
export const MOTIONS = ['sancion', 'tregua', 'fondo', 'comercio'];
/* Qué toca votar: frenar a quien asusta, parar demasiadas guerras o, si todo va bien, repartir y comerciar */
export function motionFor(s) {
  const ids = aliveIds(s), top = [...ids].sort(by(c => danger(s, c)))[0], worst = [...ids].sort(by(c => -s.countries[c].reputation))[0];
  /* Una cumbre de cada dos trata de dinero; la otra, de paz y castigos. Si no, con tantas guerras, nunca se hablaría de nada más. Quien está a punto de ganar pasa por delante de todo */
  const money = Math.round(s.turn / S.every) % 2 === 1, gross = ids.map(c => economyReport(s, c).gross), gap = Math.max(...gross) / Math.max(1, Math.min(...gross));
  if (danger(s, top) >= Math.max(money ? S.urgent : S.from, nearOf(s, top))) return { motion: 'sancion', target: top };
  const purse = { motion: gap >= S.gap ? 'fondo' : 'comercio', target: null }; if (money) return purse;
  if (s.countries[worst].reputation < B.sanction.low) return { motion: 'sancion', target: worst };
  if (alivePairs(s).filter(([a, b]) => rel(s, a, b).war).length >= S.wars) return { motion: 'tregua', target: null };
  return purse;
}
export const nextSummit = s => s.turn + (S.every - (s.turn % S.every)) % S.every;
export function openSummit(s) { s.summit = null; if (!rule(s, 'summit') || s.turn % S.every || aliveIds(s).length < 4) return; s.summit = motionFor(s); emit(s, 'convocatoria', 'diplomatica', 2, { who: s.summit.target ? [s.summit.target] : [], ...s.summit }); }
export const voteWeight = (s, c, push = false) => Math.round(S.base + s.countries[c].influence + (push ? S.push.weight - S.push.influence : 0));
/* Quién pone y quién recibe en el fondo común */
export function fundSides(s) { const l = aliveIds(s).sort(by(c => economyReport(s, c).gross)); return { rich: l.slice(0, S.fondo.n), poor: l.slice(-S.fondo.n) }; }
export function voteCheck(s, c, o) {
  if (!s.summit) return 'Hoy no hay cumbre.'; if (o.v !== 1 && o.v !== -1) return 'Voto no válido.';
  return o.push && s.countries[c].influence < S.push.influence ? `Presionar cuesta ${S.push.influence} de influencia.` : null;
}
/* Recuento: votes = { país: { v, push } } */
export const tally = (s, votes) => Object.entries(votes).reduce((t, [c, k]) => { if (s.countries[c].alive) t[k.v > 0 ? 'yes' : 'no'] += voteWeight(s, c, k.push); return t; }, { yes: 0, no: 0 });
export function closeSummit(s, votes) {
  const k = s.summit; if (!k) return; s.summit = null; if (k.target && !s.countries[k.target].alive) return;
  const { yes, no } = tally(s, votes), ok = yes > no, data = { who: k.target ? [k.target] : [], motion: k.motion, ok, yes, no, votes: Object.fromEntries(Object.entries(votes).map(([c, x]) => [c, x.v])) };
  for (const c in votes) if (votes[c].push) s.countries[c].influence = round1(s.countries[c].influence - S.push.influence);
  if (ok && k.motion === 'sancion') { curse(s, k.target, null, S.sancion.mods, S.sancion.turns, 'cumbre'); changeReputation(s, k.target, -S.sancion.reputation); }
  if (ok && k.motion === 'tregua') { data.until = s.turn + 1 + S.tregua.turns; for (const [a, b] of alivePairs(s)) { const r = rel(s, a, b); if (!r.war) r.truceUntil = Math.max(r.truceUntil, data.until); } }
  if (ok && k.motion === 'fondo') {
    const { rich, poor } = fundSides(s); let pot = 0; for (const c of rich) { pot -= pay(s, c, -s.countries[c].money * S.fondo.share); changeReputation(s, c, S.fondo.reputation); }
    for (const c of poor) pay(s, c, pot / poor.length); data.n = Math.round(pot); data.poor = poor;
  }
  if (ok && k.motion === 'comercio') s.fair = s.turn + S.comercio.turns;
  emit(s, 'cumbre', 'diplomatica', 3, data);
}
