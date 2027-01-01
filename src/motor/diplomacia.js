/* Sistema diplomático: tratados, guerra, paz, confianza y reputación. */
import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import { rel, relKey, others, atWar, allied, allies, aliveIds, clamp, emit, inContact, armyOf, controlled, controller, CAPITAL, NEIGHBORS, round1, sizeOf, remember, enemies, listed, reading } from './estado.js';
import { tradePartners, tradeSlots, weigh, foreignHeld, aidAmount, bond, pressure, front, closeness, economyReport, tradeValue } from './economia.js';
import { mod, factor } from './modificadores.js';
import { rule, NO_LIMIT } from '../datos/reglas.js';
import { COUNTRIES } from '../datos/paises.js';
import { census, settle } from './territorio.js';
import { disown, dismiss, peaceFrom, tainted, wearies } from './mercenarios.js';
import { blocAgainst, blocOf, joined, mates, sanctions, sworn } from './bloques.js';
import { defy, demandCheck, demandReady, demandSent, enter, found, foundCheck, giveIn, joinCheck, leave, lift, pressureTick } from './presion.js';
import { commitmentsTick, conspire, lend, lenderOf, loanBetween, loanCheck, mediateCheck, mediated, mediateStart, pledgeTribute, plotCheck, plotsOf } from './compromisos.js';

const T = B.effects.dip;
const soften = (s, c) => (1 + T.penalty * s.countries[c].dev.dip) * factor(s, c, 'shame');
/* Ganarse la confianza cuesta más o menos según el carácter de los dos; perderla es igual para todos */
export const addTrust = (s, a, b, v) => { const r = rel(s, a, b); r.trust = Math.round(clamp(r.trust + (v > 0 ? v * Math.max(0.3, 1 + mod(s, a, 'trust') + mod(s, b, 'trust')) : v), 0, 100) * 10) / 10; };
export const changeReputation = (s, c, v) => { const st = s.countries[c]; st.reputation = round1(clamp(st.reputation + v, 0, 100)); };

/* ───────── Favores ───────── owes(s, a, b) = favores que a le debe a b */
export const REQUESTS = ['dinero', 'recursos', 'tropas', 'guerra'];
export const owes = (s, a, b) => Math.max(0, rel(s, a, b).favor * (a < b ? 1 : -1));
const favorDone = (s, giver, taker) => { const r = rel(s, giver, taker); r.favor = clamp(r.favor + (taker < giver ? 1 : -1), -3, 3); s.countries[giver].stats.aid++; };
/* ───────── Cupo por turno ───────── Cada país firma lo que le quepa en el turno; al siguiente vuelve a empezar de cero */
const QUOTA = { alianza: ['alliances', 'alliance', 'alianzas'], pacto: ['pacts', null, 'pactos'], comercio: ['trades', 'slots', 'tratados comerciales'] };
export const quota = (s, c, kind) => { const [id, extra] = QUOTA[kind], n = rule(s, id); return n && n < NO_LIMIT ? n + (extra ? Math.max(0, Math.round(mod(s, c, extra))) : 0) : n; };
export const signedNow = (s, c, kind) => s.countries[c].signed?.[kind] || 0;
function quotaCheck(s, a, b, kind) {
  if (!rule(s, QUOTA[kind][0])) return `En esta partida no hay ${QUOTA[kind][2]}.`;
  const full = [a, b].find(x => signedNow(s, x, kind) >= quota(s, x, kind)); return full ? `${COUNTRIES[full].name} ya firmó ${kind === 'alianza' ? 'las alianzas' : 'los ' + QUOTA[kind][2]} que le caben este turno.` : null;
}
/* Aliados que un país puede tener sin que ninguno se sienta uno más */
export const allianceFit = (s, c) => B.slots.fit + Math.round(mod(s, c, 'alliance'));
const crowd = (s, c) => Math.max(0, allies(s, c).length - allianceFit(s, c));
/* Lo que x puede dar si se le pide */
export function favorAmount(s, x, kind) {
  const st = s.countries[x], F = B.favor;
  if (kind === 'dinero') return Math.min(Math.floor(st.money), Math.round(aidAmount(x) * F.money));
  if (kind === 'recursos') return Math.min(Math.floor(st.res), Math.max(3, Math.round(F.res * sizeOf(x))));
  if (kind === 'tropas') return Math.max(1, Math.floor(armyOf(s, x) * F.troops));
  return 0;
}
/* Ayuda que se ofrece sin que la pidan: dinero, recursos o, a un aliado, tropas */
export const GIFTS = ['dinero', 'recursos', 'tropas'];
export const giftAmount = (s, c, what = 'dinero') => (what === 'dinero' ? aidAmount(c) : favorAmount(s, c, what));
/* De dónde salen: primero lo que está más lejos de cualquier frontera ajena y mejor guarnecido */
function sendTroops(s, from, to, n, prov) {
  const spare = p => s.provinces[p].troops - (NEIGHBORS[p].some(k => controller(s, k.id) !== from) ? 2 : 0);
  let left = n;
  while (left > 0) { const p = controlled(s, from).filter(p => s.provinces[p].troops > 1).sort((a, b) => spare(b) - spare(a) || (a < b ? -1 : 1))[0]; if (!p) break; s.provinces[p].troops--; left--; }
  s.provinces[prov].troops += n - left; return n - left;
}
const landing = (s, c, prov) => (prov && s.provinces[prov] && controller(s, prov) === c ? prov : controller(s, CAPITAL[c]) === c ? CAPITAL[c] : controlled(s, c)[0]);

/* Pérdida de reputación: el mundo toma nota y cada testigo confía menos */
function shame(s, c, points, against) {
  const p = points * soften(s, c);
  s.countries[c].reputation = Math.round(clamp(s.countries[c].reputation - p, 0, 100) * 10) / 10;
  for (const o of others(c)) if (o !== against && s.countries[o].alive) addTrust(s, c, o, -p * B.penalties.witness * (allied(s, o, against) ? 2 : 1));
}

export const occupiedBetween = (s, by, from) => HOME_ALL.filter(pid => s.provinces[pid].occupier === by && s.provinces[pid].owner === from);
export const pacts = (s, c) => listed(s, 'pac' + c, () => others(c).filter(x => s.countries[x].alive && rel(s, c, x).treaty === 'pacto'));
const HOME_ALL = Object.keys(PROVINCES);
/* Condiciones de paz con vencedor: se queda la tierra que ocupa (por defecto), la devuelve a cambio de reparaciones, o las dos cosas */
export const PEACES = ['tierra', 'tributo', 'todo'];

/* ¿Puede existir este acuerdo? Devuelve el motivo si no. */
export function treatyCheck(s, a, b, kind, terms = {}) {
  if (a === b || !s.countries[a]?.alive || !s.countries[b]?.alive) return 'Ese país no puede negociar.';
  const r = rel(s, a, b);
  if (kind === 'paz') {
    if (!r.war) return 'No están en guerra.'; const from = peaceFrom(s, a, b); if (from) return `Terminator no deja firmar la paz hasta el turno ${from}.`;
    if (terms.winner && terms.winner !== a && terms.winner !== b) return 'Condiciones no válidas.';
    if (terms.mode && (!PEACES.includes(terms.mode) || !terms.winner)) return 'Condiciones no válidas.';
    if (terms.winner && terms.mode !== 'tributo' && !occupiedBetween(s, terms.winner, terms.winner === a ? b : a).length) return 'No ocupa ninguna provincia que pueda quedarse.';
    return null;
  }
  if (r.war) return 'Primero hay que firmar la paz.';
  if (kind === 'prestamo' || kind === 'credito') { const l = lenderOf(a, b, kind); return loanCheck(s, l, l === a ? b : a); }
  if (kind === 'coalicion') { const k = s.blocs.find(x => x.id === terms.bloc); return k && !k.members.includes(a) ? 'No forma parte de esa coalición.' : joinCheck(s, b, k); }
  if (kind === 'ultimatum') return demandCheck(s, a, b, terms);
  if (kind === 'secreto') return plotCheck(s, a, b, terms.against);
  if (REQUESTS.includes(kind)) {                     // a pide, b da
    const F = B.favor, ally = r.treaty === 'alianza' || (kind === 'guerra' && sworn(s, a, b, terms.against));
    if (kind === 'guerra' || kind === 'tropas' ? !ally : !r.treaty) return kind === 'guerra' || kind === 'tropas' ? 'Solo se le pide a un aliado.' : 'Hace falta una alianza o un pacto.';
    if (kind !== 'guerra' && bond(s, a, b) < F.level[kind]) return 'Todavía no hay confianza suficiente.';
    if (owes(s, a, b) >= F.debt) return `Ya le deben ${F.debt} favores.`;
    if (s.turn < (r.asked[a] || 0)) return `Se le puede volver a pedir en ${r.asked[a] - s.turn} ${r.asked[a] - s.turn === 1 ? 'turno' : 'turnos'}.`;
    if (kind === 'guerra') return !atWar(s, a, terms.against) ? 'No hay guerra contra ese país.' : s.calls.some(k => k.by === a && k.to === b && k.against === terms.against) ? 'Ya tiene una petición en curso.' : terms.against === b ? 'Condiciones no válidas.' : warCheck(s, b, terms.against);
    return favorAmount(s, b, kind) < 1 ? 'No tiene nada que dar.' : null;
  }
  if (sanctions(s, a, b) && !r.sanc[a]) return 'Lo impide la coalición contra él.'; if (sanctions(s, b, a) && !r.sanc[b]) return 'Lo impide la coalición contra ti.';
  if (kind === 'comercio') {
    if (r.trade) return 'Ya hay un tratado comercial.';
    return quotaCheck(s, a, b, kind);
  }
  if (kind === 'pacto') {
    if (r.treaty) return 'Ya hay un acuerdo de seguridad.';
    return quotaCheck(s, a, b, kind);
  }
  if (kind === 'alianza') {
    if (r.treaty === 'alianza') return 'Ya son aliados.';
    const full = quotaCheck(s, a, b, kind); if (full) return full;
    const clash = others(a).find(x => (atWar(s, a, x) && allied(s, b, x)) || (atWar(s, b, x) && allied(s, a, x)));
    return clash ? 'Uno está en guerra con un aliado del otro.' : null;
  }
  return 'Acuerdo desconocido.';
}

export function sign(s, a, b, kind, terms = {}) {
  const r = rel(s, a, b);
  if (kind === 'paz') {
    const loser = terms.winner ? (terms.winner === a ? b : a) : null, pays = loser && (terms.mode === 'tributo' || terms.mode === 'todo');
    const moved = settle(s, a, b, terms.mode === 'tributo' ? null : terms.winner || null);
    r.war = null; r.truceUntil = s.turn + B.truce + (pays ? B.tribute.truce : 0); r.treaty = null; if (pays) pledgeTribute(s, loser, terms.winner); remember(s, a, b, 'paz', terms.winner || null);
    r.trust = Math.max(r.trust, 25);
    s.calls = s.calls.filter(k => !((k.by === a && k.against === b) || (k.by === b && k.against === a)));
    if (loser) for (const o of others(terms.winner)) if (o !== loser && s.countries[o].alive) addTrust(s, terms.winner, o, -2 * moved.length);
    emit(s, 'paz', 'critica', 3, { who: [a, b], winner: terms.winner || null, moved, mode: terms.mode || null }); if (terms.by) mediated(s, terms.by, a, b);
    dismiss(s); census(s);                           // quien solo tenía territorio ajeno se queda sin nada
    return;
  }
  if (kind === 'prestamo' || kind === 'credito') { const l = lenderOf(a, b, kind); lend(s, l, l === a ? b : a); return; }
  if (kind === 'coalicion') { enter(s, b, s.blocs.find(x => x.id === terms.bloc)); return; }
  if (kind === 'ultimatum') { giveIn(s, a, b, terms); return; }
  if (kind === 'secreto') { conspire(s, a, b, terms.against); return; }
  if (REQUESTS.includes(kind)) {
    const n = favorAmount(s, b, kind); r.asked[a] = s.turn + B.favor.wait;
    if (kind === 'guerra') { s.calls.push({ by: a, to: b, against: terms.against, until: s.turn + B.callTurns, pledged: true }); emit(s, 'promesa', 'diplomatica', 2, { who: [b, a, terms.against], until: s.turn + B.callTurns }); return; }
    const A = s.countries[a], Z = s.countries[b]; let got = n, prov = null;
    if (kind === 'dinero') { A.money = round1(A.money + n); Z.money = round1(Z.money - n); }
    else if (kind === 'recursos') { A.res = round1(A.res + n); Z.res = round1(Z.res - n); }
    else { prov = landing(s, a, terms.prov); got = sendTroops(s, b, a, n, prov); }
    favorDone(s, b, a); addTrust(s, a, b, B.favor.trust);
    emit(s, 'favor', 'diplomatica', 2, { who: [b, a], what: kind, n: got, prov }); return;
  }
  for (const x of [a, b]) (s.countries[x].signed ??= {})[kind] = signedNow(s, x, kind) + 1;
  lift(s, a, b, true); lift(s, b, a, true);                       // firmar algo levanta las sanciones entre los dos
  if (kind === 'comercio') { r.trade = true; addTrust(s, a, b, 6); }
  else { r.treaty = kind; r.since = s.turn; addTrust(s, a, b, kind === 'alianza' ? 12 : 6); }
  emit(s, 'tratado', kind === 'comercio' ? 'economica' : 'diplomatica', 2, { who: [a, b], treaty: kind });
}

/* Romper un acuerdo tiene un precio proporcional a lo prometido */
export function breakTreaty(s, c, x, kind, quiet = false) {
  const r = rel(s, c, x), k = B.penalties[kind];
  if (kind === 'comercio') r.trade = false; else r.treaty = null; if (kind === 'alianza') disown(s, c);
  shame(s, c, k.reputation, x);
  addTrust(s, c, x, -k.trust); if (kind !== 'comercio') remember(s, c, x, quiet ? 'traicion' : 'ruptura', c);
  if (!quiet) emit(s, 'ruptura', 'diplomatica', kind === 'comercio' ? 1 : 2, { who: [c, x], treaty: kind });
}

/* Declaración de guerra. Si había tratado, es una traición; si se ataca el mismo turno, un ataque sorpresa. */
export function declareWar(s, c, x, { surprise = false } = {}) {
  const r = rel(s, c, x), helping = s.calls.some(k => k.to === c && k.against === x);
  const betrayed = r.treaty, near = closeness(s, x), warned = s.threats.some(t => t.from === c && t.to === x), debt = loanBetween(s, c, x);
  /* Frenar al líder se perdona; avisar antes, ir en coalición o castigar a quien no pagó también cuentan */
  const excuse = near >= 1 ? 0 : (1 - pressure(s, x)) * (joined(s, c, x) ? B.bloc.war : warned ? B.ultimatum.war : 1);
  if (r.treaty) breakTreaty(s, c, x, r.treaty, true);
  if (r.trade) r.trade = false; if (!betrayed) remember(s, c, x, 'guerra', c);
  if (debt?.to === c) changeReputation(s, c, -B.loan.reputation); if (debt) s.loans = s.loans.filter(l => l !== debt);      // la guerra borra la deuda, pero todos ven quién no pagó
  if (warned) { s.threats = s.threats.filter(t => !(t.from === c && t.to === x)); s.countries[c].bluffs = Math.max(0, s.countries[c].bluffs - 1); }
  r.war = { since: s.turn, by: c };
  r.base = clamp(r.base - (betrayed ? B.grudge.betrayal : B.grudge.war), 0, 100);   // la memoria histórica no se borra
  addTrust(s, c, x, -B.penalties.war.trust);
  if (!helping) shame(s, c, (B.penalties.war.reputation + (surprise ? B.penalties.surprise.reputation : 0)) * excuse, x);
  s.proposals = s.proposals.filter(p => relKey(p.from, p.to) !== relKey(c, x));
  emit(s, betrayed ? 'traicion' : 'guerra', betrayed ? 'critica' : 'militar', 3, { who: [c, x], treaty: betrayed, surprise, helping, stop: near >= 0.85, warned, prov: null });
  if (helping) {
    for (const k of s.calls) if (k.to === c && k.against === x) { addTrust(s, c, k.by, 15); rel(s, c, k.by).base = clamp(rel(s, c, k.by).base + B.grudge.help, 0, 100); favorDone(s, c, k.by); emit(s, 'auxilio', 'diplomatica', 2, { who: [c, k.by, x] }); }
    s.calls = s.calls.filter(k => !(k.to === c && k.against === x));
    s.countries[c].reputation = clamp(s.countries[c].reputation + 3, 0, 100);
  } else {
    /* Los aliados del agredido que pueden llegar hasta el agresor reciben una petición de auxilio con plazo */
    for (const a of others(x)) if (a !== c && s.countries[a].alive && (allied(s, a, x) || sworn(s, a, x, c)) && !warCheck(s, a, c) && inContact(s, a, c)) {
      s.calls.push({ by: x, to: a, against: c, until: s.turn + B.callTurns });
      emit(s, 'llamada', 'critica', 3, { who: [x, c], against: c, by: x, until: s.turn + B.callTurns }, [a]);
    }
  }
}
/* Protección de una persona frente a la IA en los niveles suaves: unos turnos de calma al empezar y un tope de guerras a la vez. El tope sube cuando está por ganar */
function shield(s, c, x) {
  if (!s.countries[x].human || s.countries[c].human) return null;
  if (s.turn <= s.config.calm) return 'Todavía dura la calma inicial.';
  const { foes, rally } = s.config, cap = foes && foes + (rally && closeness(s, x) >= rally.at ? rally.max : 0);
  return cap && others(x).filter(y => atWar(s, x, y)).length >= cap ? 'Ya tiene bastantes guerras abiertas.' : null;
}
export function warCheck(s, c, x) {
  if (c === x || !s.countries[x]?.alive) return 'Ese país no existe ya.';
  if (!rule(s, 'war')) return 'En esta partida nadie puede declarar la guerra.';
  const r = rel(s, c, x);
  if (r.war) return 'Ya están en guerra.';
  if (s.turn < r.truceUntil) return `Hay tregua hasta el turno ${r.truceUntil}.`;
  if (mates(s, c, x)) return 'Están en la misma coalición: primero habría que salir de ella.';
  return shield(s, c, x);
}

/* Fin de turno: plazos, confianza, reputación e influencia */
export function diplomacyTick(s) {
  for (const k of s.calls.filter(k => s.turn >= k.until)) {
    const pal = allied(s, k.by, k.to); if (!atWar(s, k.by, k.against) || !(pal || sworn(s, k.by, k.to, k.against)) || warCheck(s, k.to, k.against)) continue;      // no se culpa a quien no podía declararla
    shame(s, k.to, B.penalties.abandon.reputation, k.by);
    addTrust(s, k.to, k.by, -B.penalties.abandon.trust);
    if (pal) { rel(s, k.to, k.by).treaty = null; disown(s, k.to); } else leave(s, k.to, true);
    remember(s, k.to, k.by, 'abandono', k.to);
    emit(s, 'abandono', 'diplomatica', 3, { who: [k.to, k.by, k.against] });
  }
  s.calls = s.calls.filter(k => s.turn < k.until && atWar(s, k.by, k.against));
  /* Un ultimátum sin respuesta es un no */
  for (const p of s.proposals) if (p.kind === 'ultimatum' && s.turn >= p.until && !demandCheck(s, p.from, p.to, p.terms)) defy(s, p.from, p.to, p.terms);
  commitmentsTick(s); pressureTick(s); for (const c in s.countries) s.countries[c].signed = {};
  s.proposals = s.proposals.filter(p => s.turn < p.until && !treatyCheck(s, p.from, p.to, p.kind, p.terms));

  const ids = aliveIds(s);
  const threat = Object.fromEntries(ids.map(c => [c, foreignHeld(s, c).length])), lead = front(s), gross = reading(s, () => Object.fromEntries(ids.map(c => [c, economyReport(s, c).gross])));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j], r = rel(s, a, b), ca = s.countries[a], cb = s.countries[b];
    if (r.war) { r.trust = Math.max(0, r.trust - 1); continue; }
    const target = trustGoal(s, a, b, threat, lead, gross).goal;
    const up = (B.drift + (ca.dev.dip + cb.dev.dip) * T.trust) * Math.max(0.3, 1 + mod(s, a, 'trust') + mod(s, b, 'trust'));
    r.trust = Math.round((r.trust < target ? Math.min(target, r.trust + up) : Math.max(target, r.trust - B.drift)) * 10) / 10;
  }
  for (const c of ids) {
    const st = s.countries[c];
    st.reputation = Math.min(Math.max(st.reputation, B.reputation.start), st.reputation + (tainted(s, c) ? 0 : B.reputation.recover));
    st.influence = Math.round((st.influence + influenceGain(s, c)) * 10) / 10;
    st.warTurns = others(c).some(x => atWar(s, c, x)) ? st.warTurns + 1 + wearies(s, c) : Math.max(0, st.warTurns - 2);
    st.aidSent = 0; st.alert = Math.max(0, st.alert - 1); st.curses = st.curses.filter(k => s.turn < k.until);
  }
}
/* Hacia dónde tiende la confianza entre dos países, con las razones que la explican */
export function trustGoal(s, a, b, threat = null, lead = front(s), gross = null) {
  const r = rel(s, a, b), ca = s.countries[a], cb = s.countries[b], th = x => (threat ? threat[x] : foreignHeld(s, x).length), parts = [], add = (why, v) => { if (v) parts.push([why, v]); };
  add('Historia común', r.base);
  if (r.treaty) { add(r.treaty === 'alianza' ? 'Alianza' : 'Pacto', r.treaty === 'alianza' ? 22 : 10); add('Turnos cumpliendo lo firmado', Math.min(B.bond.years.max, (s.turn - r.since) * B.bond.years[r.treaty])); if (r.treaty === 'alianza') add('Aliados de más', -B.slots.dilute * (crowd(s, a) + crowd(s, b))); }
  if (r.trade) { add('Comercio', 10); add('Dependencia económica', Math.round(Math.min(B.trade.bind.max, dependence(s, a, b, gross) * B.trade.bind.per) * 10) / 10); }
  const foes = enemies(s, a).filter(x => atWar(s, b, x)).length; if (foes && !r.war) add('Enemigos en común', Math.min(10, foes * 5));
  if (mates(s, a, b)) add('Misma coalición', B.bloc.trust); if (sanctions(s, a, b) || sanctions(s, b, a)) add('Sanciones', -B.sanction.goal);
  add('Reputación', (ca.reputation + cb.reputation - 120) * 0.25); add('Territorio ajeno', -(th(a) + th(b)) * 1.5); add('Diplomacia', (ca.dev.dip + cb.dev.dip) * 2.5);
  if (lead?.heat && (lead.c === a || lead.c === b) && r.treaty !== 'alianza') add(s.endless ? 'Recelo hacia el más grande' : 'Recelo hacia quien va primero', -lead.heat * B.pressure.trust);
  return { goal: clamp(parts.reduce((t, p) => t + p[1], 0), 0, 100), parts };
}
/* Dependencia económica: la parte de los ingresos del más dependiente de los dos que sale de comerciar con el otro */
export const dependence = (s, a, b, gross = null) => { const own = c => Math.max(1, gross ? gross[c] : economyReport(s, c).gross); return rel(s, a, b).trade ? Math.max(tradeValue(s, a, b) / own(a), tradeValue(s, b, a) / own(b)) : 0; };
export function influenceGain(s, c) {
  const st = s.countries[c], I = B.influence;
  return Math.round((I.base + st.dev.dip * T.influence + weigh(allies(s, c).length, allianceFit(s, c)) * I.alianza + weigh(tradePartners(s, c).length, tradeSlots(s, c)) * I.comercio + weigh(pacts(s, c).length, B.slots.fit) * I.pacto) * (st.reputation / 60) * factor(s, c, 'influence') * 10) / 10;
}

/* ───────── Mandos inmediatos: se aplican durante la planificación ───────── */
export function checkCommand(s, c, cmd) {
  if (s.over) return 'La partida ha terminado.';
  const st = s.countries[c];
  if (!st?.alive) return 'Tu país ha colapsado.';
  if (cmd.t === 'proponer') {
    const dup = s.proposals.some(p => p.from === c && p.to === cmd.to && p.kind === cmd.kind);
    return dup ? 'Ya hay una propuesta en estudio.' : treatyCheck(s, c, cmd.to, cmd.kind, cmd.terms) || (cmd.kind === 'ultimatum' ? demandReady(s, c, cmd.to) : null);
  }
  if (cmd.t === 'responder') {
    const p = s.proposals.find(x => x.id === cmd.id);
    if (!p || p.to !== c) return 'La propuesta ya no está disponible.';
    return cmd.accept ? treatyCheck(s, p.from, p.to, p.kind, p.terms) : null;
  }
  if (cmd.t === 'coalicion') return foundCheck(s, c, cmd.target);
  if (cmd.t === 'unirse') return joinCheck(s, c, s.blocs.find(b => b.id === cmd.id));
  if (cmd.t === 'mediar') return mediateCheck(s, c, cmd.a, cmd.b);
  if (cmd.t === 'ayuda') {
    if (!s.countries[cmd.to]?.alive || cmd.to === c) return 'Destino no válido.';
    if (atWar(s, c, cmd.to)) return 'No se envía ayuda a un enemigo.';
    if (st.aidSent >= B.aid.max) return `Máximo ${B.aid.max} envíos por turno.`;
    const what = cmd.what || 'dinero', n = giftAmount(s, c, what); if (!GIFTS.includes(what)) return 'Ayuda desconocida.';
    if (what === 'tropas') return allied(s, c, cmd.to) ? (armyOf(s, c) <= n + 1 ? 'No te sobran tropas.' : null) : 'Solo se mandan tropas a un aliado.';
    if (what === 'recursos') return n < 1 || st.res - (cmd.reservedRes || 0) < n ? 'No hay recursos disponibles.' : null;
    return st.money - (cmd.reserved || 0) < n ? 'No hay dinero disponible.' : null;
  }
  return 'Mando desconocido.';
}
export function applyCommand(s, c, cmd) {
  const err = checkCommand(s, c, cmd);
  if (err) return { ok: false, error: err };
  if (cmd.t === 'proponer') {
    const p = { id: s.nextId++, from: c, to: cmd.to, kind: cmd.kind, terms: cmd.terms || {}, until: s.turn + (cmd.kind === 'ultimatum' ? 1 : 2) };
    s.proposals.push(p); if (cmd.kind === 'ultimatum') demandSent(s, c, cmd.to);
    return { ok: true, proposal: p };
  }
  if (cmd.t === 'responder') {
    const p = s.proposals.find(x => x.id === cmd.id);
    s.proposals = s.proposals.filter(x => x !== p && !(relKey(x.from, x.to) === relKey(p.from, p.to) && x.kind === p.kind));
    if (cmd.accept) sign(s, p.from, p.to, p.kind, p.terms);
    else if (p.kind === 'ultimatum') defy(s, p.from, p.to, p.terms);
    else if (REQUESTS.includes(p.kind)) {
      const debt = owes(s, c, p.from); rel(s, c, p.from).asked[p.from] = s.turn + B.favor.wait;
      if (debt) { rel(s, c, p.from).favor += c < p.from ? -1 : 1; addTrust(s, c, p.from, -B.favor.refuse); }     // se niega a devolver un favor
      emit(s, 'negativa', 'diplomatica', 1, { who: [c, p.from], what: p.kind, against: p.terms.against || null, debt: !!debt, reason: cmd.reason || null }, [p.from, p.to]);
    } else emit(s, 'rechazo', 'diplomatica', 1, { who: [p.to, p.from], treaty: p.kind, reason: cmd.reason || null }, [p.from, p.to]);
    return { ok: true, accepted: !!cmd.accept };
  }
  if (cmd.t === 'coalicion') return { ok: true, bloc: found(s, c, cmd.target) };
  if (cmd.t === 'unirse') { enter(s, c, s.blocs.find(b => b.id === cmd.id)); return { ok: true }; }
  if (cmd.t === 'mediar') { mediateStart(s, c); return { ok: true }; }
  const what = cmd.what || 'dinero', A = s.countries[c], Z = s.countries[cmd.to]; let n = giftAmount(s, c, what), prov = null;
  if (what === 'dinero') { A.money = round1(A.money - n); Z.money = round1(Z.money + n); } else if (what === 'recursos') { A.res = round1(A.res - n); Z.res = round1(Z.res + n); } else { prov = landing(s, cmd.to, cmd.prov); n = sendTroops(s, c, cmd.to, n, prov); }
  A.aidSent++;
  /* La gratitud depende de lo que la ayuda representa para quien la recibe */
  addTrust(s, c, cmd.to, Math.min(B.aid.trust * 1.5, what === 'dinero' ? B.aid.trust * n / aidAmount(cmd.to) : B.aid.trust));
  s.countries[c].influence += 1; favorDone(s, c, cmd.to);
  emit(s, 'ayuda', 'economica', 1, { who: [c, cmd.to], n, what, prov });
  return { ok: true };
}
