/* Presión sin guerra: sanciones, ultimátums y coaliciones contra un país; y el panel Mundo, con la cumbre y lo que pasa entre los demás. */
import { B } from '../datos/balance.js';
import { rule } from '../datos/reglas.js';
import { N, MOTION, WHY, describe } from '../datos/textos.js';
import { ballots, evaluate, recruits } from '../ia/diplomatico.js';
import * as M from '../motor/index.js';
import { btn, enc, flag, fold, low, mood, nd, nf, pc, turns } from './piezas.js';
import { ask } from './tratos.js';

export const chips = (u, list, cls = '') => `<div class="chips">${list.map(x => `<button class="chip ${cls}" data-act="country" data-c="${x}">${flag(x)}${x === u.me ? 'Tú' : N(x)}</button>`).join('')}</div>`;
const say = v => { const m = mood(v); return `<em class="${m[1]}">${m[0]}</em>`; };
const order = (u, label, o, opt = {}) => btn('order', label, { data: { o: enc(o) }, off: M.checkOrder(u.s, u.me, o, u.orders), ...opt });
const mando = (u, label, cmd, opt = {}) => btn('mando', label, { data: { o: enc(cmd) }, off: M.checkCommand(u.s, u.me, cmd), ...opt });

/* ───────── Presión sobre un país ───────── */
export function pressView(u, c) { const safe = M.rel(u.s, u.me, c).treaty; return `${safe ? `<section><p class="lede">Hay un tratado firmado entre los dos. Para presionarlo, primero tendrías que romperlo.</p></section>` : ''}${sanctions(u, c)}${safe ? '' : ultimatum(u, c)}${bloc(u, c)}`; }

function sanctions(u, c) {
  const { s, me, orders } = u, K = B.sanction, by = M.sanctioners(s, c), mine = M.sanctions(s, me, c), why = M.grievance(s, me, c), r = M.economyReport(s, c), hit = M.sanctionHit(s, me, c), cost = M.sanctionPrice(s, me, c), lost = r.gross + r.suffer > 0 ? r.suffer / (r.gross + r.suffer) : 0;
  const on = orders.some(o => o.t === 'sancionar' && o.target === c), act = mine ? order(u, 'Levantar mis sanciones', { t: 'levantar', target: c }) : M.rel(s, me, c).treaty ? '' :
    order(u, on ? 'Sanción ordenada' : 'Sancionarlo', { t: 'sancionar', target: c }, { ...(on ? { off: 'Empieza al terminar el turno' } : {}), sub: why ? 'Hay motivo: no mancha tu reputación' : `Sin motivo: ${K.reputation} de reputación menos`, confirm: why ? '' : '¿Sin motivo? Confirmar' });
  return `<section><h3>Sanciones</h3>${by.length ? `<p>${by.length === 1 ? 'Lo sanciona 1 país' : `Lo sancionan ${by.length} países`} y pierde el ${pc(lost)} de sus ingresos.</p>${chips(u, by)}` : ''}
    <p class="note">${mine ? `Le quitas ${nd(hit)} de dinero por turno y a ti te cuesta ${nd(cost)}.` : `Le quitarías ${nd(hit)} de dinero por turno y a ti te costaría ${nd(cost)}. No podrían comerciar.`}${why && !mine ? ` ${WHY[why]}.` : ''} Entre todos, el tope es el ${pc(K.cap)} de sus ingresos.</p>${act}</section>`;
}
function ultimatum(u, c) {
  const { s, me } = u, K = B.ultimatum, due = s.threats.find(t => t.from === me && t.to === c); if (M.atWar(s, me, c)) return '';
  if (due) return `<section><h3>Ultimátum</h3><p class="alertline">Te dijo que no. Si no le declaras la guerra antes de que acabe el turno ${due.until}, pierdes ${K.reputation} de reputación y ${K.standing} de influencia.</p>${order(u, 'Cumplir la amenaza', { t: 'guerra', target: c }, { cls: 'war', sub: 'Avisar antes mancha menos que atacar sin avisar', confirm: '¿Guerra? Confirmar' })}</section>`;
  const sum = M.demandSum(s, me, c), near = x => (M.rel(s, me, x).treaty || M.rel(s, me, x).trade ? 1 : 0), foes = M.enemies(s, c).filter(x => x !== me).sort((a, b) => near(b) - near(a) || (a < b ? -1 : 1)), ties = M.others(c).filter(x => x !== me && s.countries[x].alive && M.rel(s, c, x).treaty);
  const sure = { confirm: '¿Ultimátum? Confirmar' }, rest = [...foes.slice(1).map(x => ['paz', x]), ...ties.slice(1).map(x => ['ruptura', x])], one = ([want, x]) => ask(u, c, 'ultimatum', want === 'paz' ? `Que haga la paz con ${N(x)}` : `Que rompa su tratado con ${N(x)}`, { terms: { want, against: x }, ...sure });
  const faith = M.credit(s, me);
  return `<section><h3>Ultimátum</h3><p class="note">Exige algo y amenaza con la guerra. Cuesta ${K.influence} de influencia. Si se niega y no atacas a tiempo, pierdes ${K.reputation} de reputación y ${K.standing} de influencia.${faith < 1 ? ` Por tus faroles, tus amenazas pesan el ${pc(faith)}.` : ''}</p>
    ${ask(u, c, 'ultimatum', sum ? `Que te pague ${sum} de dinero` : 'Que te pague', { terms: { want: 'tributo' }, ...sure })}${foes.slice(0, 1).map(x => one(['paz', x])).join('')}${ties.slice(0, 1).map(x => one(['ruptura', x])).join('')}
    ${rest.length ? fold(u, 'exigir', 'Exigir otra cosa', rest.map(one).join('')) : ''}</section>`;
}
function bloc(u, c) {
  const { s, me } = u, b = M.blocAgainst(s, c), mine = M.blocOf(s, me), K = B.bloc; if (b) return `<section><h3>Coalición en su contra</h3>${blocCard(u, b)}</section>`;
  const cmd = { t: 'coalicion', target: c }, off = M.checkCommand(s, me, cmd); if (M.rel(s, me, c).treaty) return '';
  const list = off ? [] : (u.memo['reclutas' + c] ??= M.reading(s, () => recruits(s, me, c)));
  return `<section><h3>Coalición</h3><p class="note">Quien se suma lo sanciona y acude si él ataca a otro miembro. Entre miembros no hay guerras, y atacarlo mancha un ${pc(1 - K.war)} menos.</p>
    ${list.length ? `<p><b>Hoy se ${list.length === 1 ? 'sumaría' : 'sumarían'}:</b></p>${chips(u, list)}` : off ? '' : `<p>Hoy nadie se sumaría. ${mine ? '' : 'Ayuda que tenga mala fama, que vaya ganando o que se fíen de ti.'}</p>`}
    ${btn('mando', 'Convocar una coalición', { cls: list.length ? 'main' : '', data: { o: enc(cmd) }, off: off || (list.length ? null : 'Nadie respondería'), sub: `${K.influence} de influencia` })}</section>`;
}
/* Ficha de una coalición: quién, contra quién y qué puedes hacer tú */
export function blocCard(u, b) {
  const { s, me, orders } = u, mine = b.members.includes(me), left = M.blocLeft(s, b), out = { t: 'salir' }, leaving = orders.some(o => o.t === 'salir');
  return `<article class="bloc"><h4>«${b.name}»</h4><p class="note">Contra <button class="lnk" data-act="press" data-c="${b.target}">${b.target === me ? 'ti' : N(b.target)}</button> desde el turno ${b.since}. ${left ? `Dura al menos ${turns(left)} más.` : 'Se disuelve cuando deje de ser un peligro.'}</p>${chips(u, b.members)}
    ${mine ? btn('order', leaving ? 'Saldrás al terminar el turno' : 'Salir de la coalición', { data: { o: enc(out) }, off: leaving ? 'Está en tus órdenes' : M.checkOrder(s, me, out, orders), sub: `Pierdes ${B.bloc.leave} de reputación y confianza`, confirm: '¿Salir? Confirmar' }) : b.target === me ? '' : mando(u, 'Sumarme', { t: 'unirse', id: b.id }, { cls: 'main', sub: 'Lo sancionarías con ellos' })}</article>`;
}

/* ───────── Mundo ───────── */
/* Votos que se esperan hoy de los demás gobiernos, y el tuyo si ya lo decidiste */
export function forecast(u) {
  const { s, me, orders } = u, o = orders.find(x => x.t === 'votar'), votes = { ...(u.memo.votos ??= M.reading(s, () => ballots(s))) }; delete votes[me]; if (o) votes[me] = { v: o.v, push: o.push };
  return { ...M.tally(s, votes), votes, mine: o };
}
export function summitCard(u) {
  const { s, me } = u, k = s.summit, f = forecast(u), o = f.mine, S = B.summit.push, w = M.voteWeight(s, me), sum = Math.max(1, f.yes + f.no), yes = f.yes > f.no;
  const side = v => Object.entries(f.votes).filter(([c, x]) => x.v === v && c !== me).map(([c]) => c), vote = (v, t) => btn('vote', t, { cls: o?.v === v ? 'done' : '', data: { v } });
  return `<div class="summit"><h4>${MOTION[k.motion].name(k.target)}</h4><p class="note">${MOTION[k.motion].does}</p>
    <div class="tally" role="img" aria-label="${f.yes} a favor, ${f.no} en contra"><i class="yes" style="flex:${f.yes / sum}"></i><i class="no" style="flex:${f.no / sum}"></i></div><div class="versus"><span><b>${f.yes}</b> a favor</span><span>en contra <b>${f.no}</b></span></div>
    <p class="note">${o ? 'Con tu voto' : 'Sin tu voto'}, ${yes ? 'saldría' : 'no saldría'}. Tu voto pesa ${w}: ${B.summit.base} más tu influencia.</p>
    <div class="acts">${vote(1, 'A favor')}${vote(-1, 'En contra')}</div>${o ? btn('push', o.push ? 'Presionando a los indecisos' : 'Presionar a los indecisos', { cls: o.push ? 'done' : '', off: o.push ? null : M.voteCheck(s, me, { ...o, push: true }), sub: o.push ? 'Toca otra vez para no gastarla' : `${S.influence} de influencia: tu voto pesa ${S.weight} más` }) : ''}
    ${fold(u, 'votos', 'Quién vota qué', `${side(1).length ? `<div class="rels"><span>A favor</span>${chips(u, side(1))}</div>` : ''}${side(-1).length ? `<div class="rels"><span>En contra</span>${chips(u, side(-1))}</div>` : ''}<p class="note">El resto se abstiene. Es lo que piensan hoy: pueden cambiar si cambia algo.</p>`)}</div>`;
}
/* Guerras ajenas, con lo que contestaría cada parte si la mediaras tú */
function wars(u) {
  const { s, me } = u, near = c => (c === me ? 2 : M.inContact(s, me, c) || M.rel(s, me, c).treaty ? 1 : 0), list = M.alivePairs(s).filter(([a, b]) => M.rel(s, a, b).war).sort((x, y) => near(y[0]) + near(y[1]) - near(x[0]) - near(x[1])), K = B.mediate; if (!list.length) return '<section><h3>Guerras</h3><p class="note">Ninguna. Alguien debe de estar de vacaciones.</p></section>';
  const line = ([a, b]) => {
    const own = a === me || b === me, cmd = { t: 'mediar', a, b }, off = own ? 'propia' : M.checkCommand(s, me, cmd), says = off ? [] : (u.memo['media' + a + b] ??= M.reading(s, () => [[a, b], [b, a]].map(([x, y]) => (s.countries[x].human ? 0 : evaluate(s, x, { from: y, to: x, kind: 'paz', terms: { winner: null, by: me } }).score))));
    return `<div class="war2">${flag(a)}<button data-act="country" data-c="${a}">${a === me ? 'Tú' : N(a)}</button><i>contra</i>${flag(b)}<button data-act="country" data-c="${b}">${b === me ? 'Tú' : N(b)}</button>${off ? '' : `<span class="med">${say(Math.min(...says))}${btn('mando', 'Mediar', { data: { o: enc(cmd) } })}</span>`}</div>`;
  };
  const open = u.folds.has('guerras'), cut = open || list.length < 9 ? 99 : 7;
  return `<section><h3>Guerras <em>${list.length}</em></h3><p class="note">Si los dos confían en ti (${K.trust} o más) puedes mediar por ${K.influence} de influencia. Si firman, ganas ${K.pay} de influencia, ${K.reputation} de reputación y la confianza de ambos.</p>${list.slice(0, cut).map(line).join('')}${list.length > cut ? `<div class="fold"><button data-act="fold" data-k="guerras">Ver ${list.length - cut} más</button></div>` : ''}</section>`;
}
export function worldView(u) {
  const { s, me } = u, next = M.nextSummit(s), by = M.sanctioners(s, me), to = M.sanctioned(s, me), r = M.economyReport(s, me), k = s.summit ? null : M.motionFor(s);
  return `${rule(s, 'summit') ? `<section><h3>Cumbre continental</h3>${s.summit ? summitCard(u) : `<p>La próxima es ${next - s.turn <= 1 ? 'el turno que viene' : `en el turno ${next}`}. Cada país vota y pesa según su influencia.</p><p class="note">Si fuera hoy, se votaría: ${low(MOTION[k.motion].name(k.target))}.</p>`}</section>` : ''}
  ${rule(s, 'press') ? `<section><h3>Coaliciones</h3>${s.blocs.length ? s.blocs.map(b => blocCard(u, b)).join('') : '<p class="note">No hay ninguna. Para convocar una, entra en un país y abre Presión.</p>'}</section>` : ''}
  ${by.length || to.length ? `<section><h3>Sanciones</h3>${by.length ? `<div class="rels"><span>Te sancionan: pierdes ${nd(r.suffer)} por turno</span>${chips(u, by)}</div>` : ''}${to.length ? `<div class="rels"><span>Sancionas: te cuesta ${nd(r.impose)} por turno</span>${chips(u, to)}</div>` : ''}</section>` : ''}
  ${s.fair > s.turn ? `<section><h3>Feria continental</h3><p>Hasta el turno ${s.fair}, los tratados comerciales rinden ×${nf(B.summit.comercio.factor, 1)}.</p></section>` : ''}${wars(u)}`;
}
