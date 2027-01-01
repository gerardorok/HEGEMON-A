/* Compromisos con fecha: préstamos, reparaciones de guerra, acuerdos secretos y mediación. Cada uno dice qué se debe, cuándo y qué pasa si se falta a él. */
import { B } from '../datos/balance.js';
import { allied, aliveIds, atWar, clamp, emit, inContact, rel, remember, round1 } from './estado.js';
import { aidAmount, bond, economyReport, pay } from './economia.js';
import { addTrust, changeReputation, treatyCheck, warCheck } from './diplomacia.js';

/* ───────── Préstamos ───────── kind 'prestamo': a pide, b presta · 'credito': a ofrece, b recibe */
export const lenderOf = (a, b, kind) => (kind === 'prestamo' ? b : a);
export const loanRate = (s, a, b) => B.loan.rate[bond(s, a, b)];
export function loanTerms(s, lender, debtor) {
  const n = Math.floor(Math.min(s.countries[lender].money * B.loan.share, aidAmount(lender) * B.loan.size, aidAmount(debtor) * B.loan.size * 1.5)), rate = loanRate(s, lender, debtor) ?? 0;
  return { n, rate, pay: Math.round(n * (1 + rate)), turns: B.loan.turns };
}
export const debtsOf = (s, c) => s.loans.filter(l => l.to === c);
export const loanBetween = (s, a, b) => s.loans.find(l => (l.from === a && l.to === b) || (l.from === b && l.to === a)) || null;
export function loanCheck(s, lender, debtor) {
  if (loanRate(s, lender, debtor) === null) return 'Nadie presta a quien no soporta.';
  if (loanBetween(s, lender, debtor)) return 'Ya hay un préstamo entre los dos.';
  if (debtsOf(s, debtor).length >= B.loan.max) return `Máximo ${B.loan.max} deudas a la vez.`;
  return loanTerms(s, lender, debtor).n < 3 ? 'No tiene dinero que prestar.' : null;
}
export function lend(s, lender, debtor) {
  const t = loanTerms(s, lender, debtor), n = -pay(s, lender, -t.n); pay(s, debtor, n);
  s.loans.push({ from: lender, to: debtor, n, pay: Math.round(n * (1 + t.rate)), due: s.turn + t.turns }); addTrust(s, lender, debtor, 4);
  emit(s, 'prestamo', 'economica', 2, { who: [lender, debtor], n, pay: t.pay, until: s.turn + t.turns });
}
function loansTick(s) {
  for (const l of s.loans.filter(l => s.turn >= l.due)) {
    if (!s.countries[l.from].alive || !s.countries[l.to].alive) continue;
    const n = -pay(s, l.to, -l.pay), ok = n >= l.pay - 0.05; pay(s, l.from, n);
    if (ok) { addTrust(s, l.from, l.to, 6); changeReputation(s, l.to, 1); } else { addTrust(s, l.from, l.to, -B.loan.trust); changeReputation(s, l.to, -B.loan.reputation); remember(s, l.to, l.from, 'impago', l.to); }
    emit(s, 'vence', 'economica', ok ? 1 : 3, { who: [l.to, l.from], ok, n: round1(n), due: l.pay }, ok ? [l.from, l.to] : null);
  }
  s.loans = s.loans.filter(l => s.turn < l.due && s.countries[l.from].alive && s.countries[l.to].alive);
}

/* ───────── Reparaciones ───────── el vencido paga una parte de sus ingresos durante unos turnos */
export const tributeValue = (s, from) => round1(economyReport(s, from).gross * B.tribute.share);
export function pledgeTribute(s, from, to) { s.tributes = s.tributes.filter(t => !(t.from === from && t.to === to)); s.tributes.push({ from, to, until: s.turn + B.tribute.turns }); }
function tributesTick(s) {
  s.tributes = s.tributes.filter(t => s.countries[t.from].alive && s.countries[t.to].alive && !atWar(s, t.from, t.to));
  for (const t of s.tributes) { const n = -pay(s, t.from, -tributeValue(s, t.from)); pay(s, t.to, n); }
  s.tributes = s.tributes.filter(t => s.turn < t.until);
}

/* ───────── Acuerdos secretos ───────── dos países prometen atacar a un tercero antes de una fecha. Solo lo saben ellos, y quien los espíe */
export const plotsOf = (s, c) => s.plots.filter(p => p.a === c || p.b === c);
export const partner = (p, c) => (p.a === c ? p.b : p.a);
export function plotCheck(s, a, b, x) {
  if (!s.countries[x]?.alive || x === a || x === b) return 'Condiciones no válidas.';
  if (bond(s, a, b) < B.plot.level && !allied(s, a, b)) return 'No hay confianza para contarse secretos.';
  if (plotsOf(s, a).length || plotsOf(s, b).length) return 'Uno de los dos ya tiene otro acuerdo secreto.';
  if (allied(s, a, x) || allied(s, b, x)) return 'Uno de los dos es aliado de ese país.';
  if (atWar(s, a, x) && atWar(s, b, x)) return 'Los dos están ya en guerra con él.';
  for (const c of [a, b]) { if (!inContact(s, c, x)) return 'Uno de los dos no llega hasta allí.'; const no = !atWar(s, c, x) && warCheck(s, c, x); if (no) return no; }
  return null;
}
export function conspire(s, a, b, x) { const until = s.turn + B.plot.turns; s.plots.push({ id: s.nextId++, a, b, target: x, until }); addTrust(s, a, b, B.plot.help); emit(s, 'complot', 'diplomatica', 2, { who: [a, b, x], until }, [a, b]); }
/* Un espía encuentra los papeles. Si el que mira es la víctima, se entera todo el mundo */
export function leak(s, spy, c) {
  for (const p of plotsOf(s, c)) if (p.target === spy) {
    for (const k of [p.a, p.b]) { addTrust(s, k, spy, -B.plot.leak.trust); changeReputation(s, k, -B.plot.leak.reputation); }
    s.plots = s.plots.filter(x => x !== p); emit(s, 'filtracion', 'critica', 3, { who: [spy, p.a, p.b] });
  }
}
function plotsTick(s) {
  for (const p of [...s.plots]) {
    const drop = () => { s.plots = s.plots.filter(x => x !== p); }, { a, b, target: x } = p, A = atWar(s, a, x), Z = atWar(s, b, x);
    if (![a, b, x].every(c => s.countries[c].alive) || atWar(s, a, b)) { drop(); continue; }
    if (A && Z) { addTrust(s, a, b, B.plot.trust); const r = rel(s, a, b); r.base = clamp(r.base + B.plot.help, 0, 100); remember(s, a, b, 'cumplido', a); emit(s, 'cumplido', 'diplomatica', 2, { who: [a, b, x] }, [a, b]); drop(); continue; }
    if (s.turn < p.until) continue;
    drop(); if (!A && !Z) { emit(s, 'enfriado', 'diplomatica', 1, { who: [a, b, x] }, [a, b]); continue; }
    const liar = A ? b : a, left = A ? a : b; if (warCheck(s, liar, x)) continue;
    addTrust(s, a, b, -B.plot.fail); const r = rel(s, a, b); r.base = clamp(r.base - B.plot.grudge, 0, 100); remember(s, liar, left, 'plantado', liar); emit(s, 'plantado', 'diplomatica', 3, { who: [liar, left, x] }, [a, b]);
  }
}

/* ───────── Mediación ───────── un tercero neutral propone la paz entre dos países en guerra */
export function mediateCheck(s, c, a, b) {
  if (a === b || a === c || b === c || !s.countries[a]?.alive || !s.countries[b]?.alive) return 'Elige dos países en guerra.';
  const no = treatyCheck(s, a, b, 'paz', { winner: null }); if (no) return no;
  for (const x of [a, b]) if (atWar(s, c, x)) return 'No eres neutral.'; else if (rel(s, c, x).trust < B.mediate.trust) return 'Uno de los dos no se fía lo bastante del mediador.';
  if (s.countries[c].mediated === s.turn) return 'Una mediación por turno.';
  return s.countries[c].influence < B.mediate.influence ? `Cuesta ${B.mediate.influence} de influencia.` : null;
}
export function mediateStart(s, c) { const st = s.countries[c]; st.influence = round1(st.influence - B.mediate.influence); st.mediated = s.turn; }
export function mediated(s, c, a, b) {
  const st = s.countries[c]; if (!st?.alive) return; st.influence = round1(st.influence + B.mediate.influence + B.mediate.pay); changeReputation(s, c, B.mediate.reputation);
  for (const x of [a, b]) addTrust(s, c, x, B.mediate.bond); emit(s, 'mediacion', 'diplomatica', 2, { who: [c, a, b] });
}
export function commitmentsTick(s) { loansTick(s); tributesTick(s); plotsTick(s); }
/* Dinero que entra o sale cada turno por reparaciones */
export const tributeFlow = (s, c) => round1(s.tributes.reduce((n, t) => n + (t.to === c ? tributeValue(s, t.from) : t.from === c ? -tributeValue(s, c) : 0), 0));
/* Todas las parejas de países en pie, siempre en el mismo orden */
export const alivePairs = s => { const l = aliveIds(s); return l.flatMap((a, i) => l.slice(i + 1).map(b => [a, b])); };
