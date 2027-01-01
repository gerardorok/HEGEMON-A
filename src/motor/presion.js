/* Presión sin guerra: sanciones, coaliciones con nombre y ultimátums. Todo lo que amenaza tiene un coste si no se cumple. */
import { B } from '../datos/balance.js';
import { blocName } from '../datos/temperamentos.js';
import { rule } from '../datos/reglas.js';
import { allied, aliveIds, atWar, clamp, emit, enemies, others, rel, remember, round1, sizeOf, inContact } from './estado.js';
import { closeness, foreignHeld, nearOf, pay, pressure } from './economia.js';
import { blocAgainst, blocOf, joined, sanctions } from './bloques.js';
import { addTrust, changeReputation, sign, treatyCheck, warCheck } from './diplomacia.js';

/* ───────── Sanciones ───────── */
/* Cuánto asusta un país: lo cerca que está de ganar o, sin meta, lo grande que es */
export const danger = (s, x) => Math.max(closeness(s, x), s.endless ? pressure(s, x) : 0);
/* Motivo por el que sancionar a x no mancha a nadie, o null si parecería un capricho */
export function grievance(s, c, x) {
  if (danger(s, x) >= nearOf(s, x)) return 'amenaza'; if (s.countries[x].reputation < B.sanction.low) return 'reputacion';
  return foreignHeld(s, x).some(p => s.provinces[p].occupier === x) ? 'ocupacion' : atWar(s, c, x) || enemies(s, x).some(e => allied(s, c, e)) ? 'guerra' : null;
}
const OFF = 'En esta partida no hay sanciones, coaliciones ni ultimátums.';
export function sanctionCheck(s, c, x, orders = []) {
  if (!rule(s, 'press')) return OFF;
  if (c === x || !s.countries[x]?.alive) return 'Elige un país.';
  const r = rel(s, c, x), mine = others(c).filter(y => s.countries[y].alive && rel(s, c, y).sanc[c]).length + orders.filter(o => o.t === 'sancionar').length;
  if (r.treaty) return 'Hay un tratado firmado: primero habría que romperlo.';
  if (sanctions(s, c, x)) return 'Ya lo sancionas.';
  return mine >= B.sanction.max ? `Máximo ${B.sanction.max} sanciones propias a la vez.` : null;
}
export function liftCheck(s, c, x) {
  const since = s.countries[x]?.alive && c !== x && rel(s, c, x).sanc[c]; if (!since) return joined(s, c, x) ? 'La sanción es de la coalición: habría que salir de ella.' : 'No lo estás sancionando.';
  const left = since + B.sanction.hold - s.turn; return left > 0 ? `Se puede levantar en ${left} ${left === 1 ? 'turno' : 'turnos'}.` : null;
}
export function sanction(s, c, x) {
  const why = grievance(s, c, x), r = rel(s, c, x); r.sanc[c] = s.turn; r.trade = false;
  addTrust(s, c, x, -B.sanction.trust); if (!why) changeReputation(s, c, -B.sanction.reputation);
  remember(s, c, x, 'sancion', c); emit(s, 'sancion', 'economica', 2, { who: [c, x], why });
}
export function lift(s, c, x, quiet = false) { const r = rel(s, c, x); if (!r.sanc[c]) return; delete r.sanc[c]; if (quiet) return; addTrust(s, c, x, B.sanction.trust / 2); emit(s, 'levanta', 'economica', 1, { who: [c, x] }); }

/* ───────── Coaliciones ───────── */
const tied = (s, c, x) => rel(s, c, x).treaty;
export function foundCheck(s, c, x) {
  if (!rule(s, 'press')) return OFF;
  if (c === x || !s.countries[x]?.alive) return 'Elige un país.';
  if (blocOf(s, c)) return `Ya formas parte de una coalición: ${blocOf(s, c).name}.`;
  if (blocAgainst(s, x)) return `Ya existe una: ${blocAgainst(s, x).name}.`;
  if (tied(s, c, x)) return 'Tienes un tratado de seguridad con él.';
  return s.countries[c].influence < B.bloc.influence ? `Cuesta ${B.bloc.influence} de influencia.` : null;
}
/* Cuántos caben. Contra una persona, el nivel de dificultad pone el tope: los mismos que irían por ella al final, y uno más */
export const blocRoom = (s, x) => Math.min(B.bloc.max, s.countries[x].human && s.config.rally ? s.config.rally.max + 1 : B.bloc.max);
/* ¿Puede c entrar en la coalición b? */
export function joinCheck(s, c, b) {
  if (!b) return 'Esa coalición ya no existe.';
  if (c === b.target || blocOf(s, c)) return 'Ya está en una coalición.';
  if (tied(s, c, b.target)) return 'Tiene un tratado de seguridad con ese país.';
  if (b.members.some(m => atWar(s, c, m))) return 'Está en guerra con un miembro.';
  return b.members.length >= blocRoom(s, b.target) ? `Máximo ${blocRoom(s, b.target)} miembros.` : null;
}
export function found(s, c, x) {
  const b = { id: s.nextId++, name: blocName(c), by: c, target: x, members: [], since: s.turn }; s.countries[c].influence = round1(s.countries[c].influence - B.bloc.influence);
  s.blocs.push(b); enter(s, c, b); return b;
}
export function enter(s, c, b) {
  const r = rel(s, c, b.target); for (const m of b.members) addTrust(s, c, m, B.bloc.trust / 2);
  b.members.push(c); r.trade = false; delete r.sanc[c]; addTrust(s, c, b.target, -B.sanction.trust);
  if (b.members.length === 2) { emit(s, 'coalicion', 'critica', 3, { who: [b.by, b.target], name: b.name, members: [...b.members] }); remember(s, b.by, b.target, 'coalicion', b.by); }
  else if (b.members.length > 2) emit(s, 'adhesion', 'diplomatica', 2, { who: [c, b.target], name: b.name });
}
/* Nadie respondió a la convocatoria: no pasó nada */
export function unfound(s, b) { s.blocs = s.blocs.filter(x => x !== b); s.countries[b.by].influence = round1(s.countries[b.by].influence + B.bloc.influence); addTrust(s, b.by, b.target, B.sanction.trust); }
export const leaveCheck = (s, c) => (blocOf(s, c) ? null : 'No estás en ninguna coalición.');
/* Salir deja solos a los demás: cuesta reputación y confianza, salvo que ya no haya peligro */
export function leave(s, c, quiet = false) {
  const b = blocOf(s, c); if (!b) return; b.members = b.members.filter(m => m !== c);
  if (!quiet) { changeReputation(s, c, -B.bloc.leave); for (const m of b.members) addTrust(s, c, m, -B.bloc.trust); emit(s, 'sale', 'diplomatica', 2, { who: [c, b.target], name: b.name }); }
}
/* La coalición termina cuando deja de hacer falta: el blanco cae o lleva unos turnos sin guerra con nadie de ella y lejos de ganar */
export const blocLeft = (s, b) => Math.max(0, B.bloc.turns - (s.turn - b.since));
export function blocsTick(s) {
  for (const b of [...s.blocs]) {
    b.members = b.members.filter(m => s.countries[m].alive && !tied(s, m, b.target));
    const idle = !blocLeft(s, b) && danger(s, b.target) < B.bloc.calm && !b.members.some(m => atWar(s, m, b.target)), gone = !s.countries[b.target].alive;
    if (!gone && !idle && b.members.length > 1) continue;
    s.blocs = s.blocs.filter(x => x !== b);
    if (b.members.length > 1 || s.turn > b.since) emit(s, 'disuelta', 'diplomatica', 2, { who: [b.target, ...b.members], name: b.name, why: gone ? 'cae' : idle ? 'calma' : 'solos' });
  }
}

/* ───────── Ultimátum ───────── pide algo concreto y da un plazo: si no cede, o hay guerra o se pierde la cara */
export const WANTS = ['tributo', 'paz', 'ruptura'];
export const demandSum = (s, a, b) => Math.round(Math.min(s.countries[b].money * B.ultimatum.tribute, B.ultimatum.size * sizeOf(b)));
/* De 1 a 0: lo en serio que se toma el mundo sus amenazas. Cada farol resta */
export const credit = (s, c) => Math.max(0, 1 - B.ultimatum.bluff * s.countries[c].bluffs);
export function demandCheck(s, a, b, terms = {}) {
  const r = rel(s, a, b), x = terms.against; if (!rule(s, 'press')) return OFF;
  if (r.treaty) return 'No se amenaza a quien tiene un tratado contigo.';
  const no = warCheck(s, a, b); if (no) return no;
  if (!inContact(s, a, b)) return 'Le queda lejos: nadie se lo creería.';
  if (terms.want === 'tributo') return demandSum(s, a, b) < 1 ? 'No tiene con qué pagar.' : null;
  if (!s.countries[x]?.alive || x === a || x === b) return 'Condiciones no válidas.';
  if (terms.want === 'paz') return treatyCheck(s, b, x, 'paz', { winner: null });
  return terms.want === 'ruptura' ? (rel(s, b, x).treaty ? null : 'No tienen ningún tratado.') : 'Condiciones no válidas.';
}
/* Lo que solo importa al lanzarlo, no al contestarlo */
export function demandReady(s, a, b) {
  const last = rel(s, a, b).threat[a] || -99, left = last + B.ultimatum.wait - s.turn;
  if (s.threats.some(t => t.from === a) || s.proposals.some(p => p.kind === 'ultimatum' && p.from === a)) return 'Ya tienes un ultimátum en el aire.';
  if (left > 0) return `Otro ultimátum al mismo país, en ${left} ${left === 1 ? 'turno' : 'turnos'}.`;
  return s.countries[a].influence < B.ultimatum.influence ? `Cuesta ${B.ultimatum.influence} de influencia.` : null;
}
export function demandSent(s, a, b) { s.countries[a].influence = round1(s.countries[a].influence - B.ultimatum.influence); rel(s, a, b).threat[a] = s.turn; }
export function giveIn(s, a, b, terms) {
  const data = { who: terms.against ? [a, b, terms.against] : [a, b], want: terms.want, ok: true };
  if (terms.want === 'tributo') { data.n = -pay(s, b, -demandSum(s, a, b)); pay(s, a, data.n); }
  if (terms.want === 'paz') sign(s, b, terms.against, 'paz', { winner: null });
  if (terms.want === 'ruptura') { const r = rel(s, b, terms.against); r.treaty = null; addTrust(s, b, terms.against, -B.penalties.pacto.trust); }
  addTrust(s, a, b, -B.ultimatum.trust); remember(s, a, b, 'ultimatum', a); emit(s, 'ultimatum', 'critica', 3, data);
}
/* Le dicen que no: queda el plazo para cumplir la amenaza */
export function defy(s, a, b, terms) {
  const until = s.turn + B.ultimatum.turns; s.threats.push({ from: a, to: b, until, want: terms.want }); remember(s, a, b, 'ultimatum', a); addTrust(s, a, b, -B.ultimatum.trust);
  emit(s, 'ultimatum', 'critica', 3, { who: terms.against ? [a, b, terms.against] : [a, b], want: terms.want, ok: false, until });
}
export function threatsTick(s) {
  for (const t of s.threats.filter(t => s.turn >= t.until)) {
    const st = s.countries[t.from]; if (!st.alive || !s.countries[t.to].alive || warCheck(s, t.from, t.to)) continue;          // cumplida, o ya no se puede cumplir
    changeReputation(s, t.from, -B.ultimatum.reputation); st.influence = round1(Math.max(0, st.influence - B.ultimatum.standing)); st.bluffs = clamp(st.bluffs + 1, 0, 3);
    emit(s, 'farol', 'diplomatica', 3, { who: [t.from, t.to] });
  }
  s.threats = s.threats.filter(t => s.turn < t.until && !atWar(s, t.from, t.to) && s.countries[t.from].alive && s.countries[t.to].alive);
}
export const pressureTick = s => { blocsTick(s); threatsTick(s); for (const c of aliveIds(s)) for (const x of others(c)) { const r = rel(s, c, x); if (r.sanc[c] && (r.treaty || !s.countries[x].alive)) delete r.sanc[c]; } };
