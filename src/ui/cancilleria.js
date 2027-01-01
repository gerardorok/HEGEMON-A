/* Cancillería: todos los países de un vistazo y, al entrar en uno, trato, presión, espionaje y ficha. */
import { B, PERSONALITIES } from '../datos/balance.js';
import { COUNTRIES } from '../datos/paises.js';
import { NATIONS } from '../datos/naciones.js';
import { TECHS } from '../datos/tecnologias.js';
import { N, AREA, BOND, OP, PAST, RESULT, STANCE, TREATY, armText, secretText } from '../datos/textos.js';
import { PROVINCES } from '../datos/provincias.js';
import { temperOf } from '../datos/temperamentos.js';
import { evaluate } from '../ia/diplomatico.js';
import { PREFERS, covet, reveals } from '../ia/postura.js';
import * as M from '../motor/index.js';
import { bar, btn, costText, enc, esc, flag, fold, icon, listOf, low, mood, nd, nf, pc, pips, row, seg, sg, turns } from './piezas.js';
import { NO_LIMIT, rule, secretsOn } from '../datos/reglas.js';
import { worth } from './hegemonia.js';
import { ask, offer } from './tratos.js';
import { governs } from './linea.js';
import { pressView, worldView } from './presion.js';
import { abilityCard, character, territoryBar } from './nacion.js';
import { orderText } from './gabinete.js';
import { hireBox } from './mercenarios.js';

const SHORT = { comercio: 'comercio', pacto: 'pacto', alianza: 'alianza', paz: 'la paz' };
/* Lo mejor que ese país firmaría hoy: se calcula una vez por situación */
function wouldSign(u, c) {
  return (u.memo['trato' + c] ??= (() => {
    const { s, me } = u, war = M.atWar(s, me, c), out = [];
    for (const kind of war ? ['paz'] : ['alianza', 'pacto', 'comercio']) for (const terms of war && M.occupiedBetween(s, me, c).length ? [{ winner: me }, { winner: null }] : [{}]) {
      if (out.length > 1 || M.checkCommand(s, me, { t: 'proponer', to: c, kind, terms: war ? { winner: null, ...terms } : terms })) continue;
      if (u.opinion(c, kind, war ? { winner: null, ...terms } : terms).score >= 0 && !out.some(x => x.kind === 'alianza' && kind === 'pacto')) out.push({ kind, t: enc(war ? { winner: null, ...terms } : terms) });
    }
    return out;
  })());
}
/* Lo que queda por firmar este turno y cuántos tratados rinden enteros. El cupo se renueva cada turno: no hay tope por partida */
function pactNote(s, me) {
  const one = (k, label) => { const q = M.quota(s, me, k), n = M.signedNow(s, me, k); return q ? `<div class="${q < NO_LIMIT && n >= q ? 'full' : ''}"><b>${q < NO_LIMIT ? `${n} de ${q}` : 'Sin límite'}</b><span>${label}</span></div>` : ''; }, boxes = one('alianza', 'alianzas') + one('pacto', 'pactos') + one('comercio', 'comercio'), full = M.tradeSlots(s, me), fit = M.allianceFit(s, me), part = pc(B.slots.rest);
  return `${boxes ? `<h3>Firmado este turno</h3><div class="quota">${boxes}</div>` : ''}<p class="note">${boxes ? 'El cupo se renueva cada turno. ' : ''}Tus ${full} mejores tratados comerciales rinden enteros y los demás, el ${part}. Diplomacia sube ese número. Con más de ${fit} aliados, la confianza de todos ellos baja.</p>`;
}
export function foreignView(u) {
  const { s, me } = u, live = M.others(me).filter(c => s.countries[c].alive), near = c => M.inContact(s, me, c), rel = c => M.rel(s, me, c), view = u.seg.cancilleria;
  const tied = live.filter(c => rel(c).treaty || rel(c).trade), foes = M.enemies(s, me), list = view === 'vecinos' ? live.filter(c => near(c) || foes.includes(c)) : view === 'socios' ? tied : live;
  const inbox = c => s.proposals.some(p => p.from === c && p.to === me), rank = c => (inbox(c) ? 400 : 0) + (rel(c).war ? 300 : 0) + (rel(c).treaty === 'alianza' ? 200 : rel(c).treaty ? 150 : 0) + rel(c).trust;
  const line = c => {
    const r = rel(c), lvl = M.bondLevel(r.trust), state = r.war ? ['En guerra', 'war'] : r.treaty === 'alianza' ? ['Aliado', 'ok'] : r.treaty ? ['Pacto', 'ok'] : near(c) ? ['Vecino', ''] : ['', ''], deals = wouldSign(u, c);
    return `<article class="${r.war ? 'war' : ''}"><button class="who" data-act="country" data-c="${c}">${flag(c, 'l')}<span><b>${N(c)}</b><small>${[state[0], r.trade && 'comercio', !r.war && BOND[lvl].toLowerCase()].filter(Boolean).join(' · ')}</small></span><span class="tr l${lvl}" aria-label="Confianza ${nf(r.trust)} de 100">${bar(r.trust)}<b>${nf(r.trust)}</b></span></button>
      ${inbox(c) ? `<div class="sign">${btn('country', 'Te hizo una propuesta: verla', { cls: 'main', data: { c } })}</div>` : deals.length ? `<div class="sign">${deals.map(d => btn('propose', `Proponer ${SHORT[d.kind]}`, { data: { to: c, kind: d.kind, t: d.t } })).join('')}</div>` : ''}</article>`;
  };
  const nav = seg(u, 'cancilleria', [['vecinos', 'Vecinos'], ['socios', 'Socios', tied.length], ['todos', 'Todos'], ['mundo', 'Mundo', s.summit && !u.orders.some(o => o.t === 'votar') ? '!' : '']]); if (view === 'mundo') return nav + worldView(u);
  return `${nav}<section>
    ${view === 'socios' ? pactNote(s, me) : '<p class="note">La barra es la confianza mutua. Si aparece «Proponer», hoy ese gobierno diría que sí. Toca un país para ver todo lo demás.</p>'}
    <div class="lands">${list.sort((a, b) => rank(b) - rank(a) || N(a).localeCompare(N(b))).map(line).join('') || '<p class="note">Todavía no tienes tratados. Empieza por el comercio: casi nadie dice que no al dinero.</p>'}</div></section>`;
}

export const countryOf = u => u.country ?? (u.sel ? M.controller(u.s, u.sel) : u.me);
export function countryTitle(u) {
  const { s } = u, c = countryOf(u), alive = s.countries[c].alive, pos = M.ranking(s).findIndex(x => x.c === c) + 1;
  const who = governs(u.room, c); return { title: N(c), flag: c, sub: alive ? NATIONS[c].spec : 'Sin territorio. Su gobierno sigue en el exilio', tags: alive ? [...(who && c !== u.me ? [`Gobierna ${esc(who.name)}`] : []), `${pos}.º con ${worth(s, M.ranking(s)[pos - 1])}`] : [] };
}
export function countryView(u) {
  const { s, me } = u, c = countryOf(u); if (!s.countries[c].alive) return exile(u, c);
  const tabs = [['trato', 'Trato'], rule(s, 'press') && ['presion', 'Presión'], rule(s, 'spies') && ['espionaje', 'Espías'], ['ficha', 'Ficha']].filter(Boolean); if (!tabs.some(t => t[0] === u.seg.pais)) u.seg.pais = 'trato';
  const view = c === me ? 'ficha' : u.seg.pais;
  return `${c === me ? '' : seg(u, 'pais', tabs)}${{ trato: deal, presion: pressView, espionaje: spying, ficha: file }[view](u, c)}`;
}

/* Un país sin territorio: quién se quedó con sus provincias */
function exile({ s }, c) {
  const by = {}; for (const p of M.HOME[c]) (by[M.controller(s, p)] ??= []).push(PROVINCES[p].name);
  return `<section><h3>Quién tiene sus provincias</h3><div class="rank">${Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([x, l], i) => `<button data-act="country" data-c="${x}"><span>${i + 1}</span>${flag(x)}<b>${N(x)}</b><i>${l.length}</i></button>`).join('')}</div><p class="note">Si una de ellas se subleva, ${N(c)} vuelve al mapa.</p></section>`;
}

/* ───────── Trato ───────── */
export function trustBox(u, c) {
  const { s, me } = u, r = M.rel(s, me, c), lvl = M.bondLevel(r.trust), g = M.trustGoal(s, me, c), next = B.bond.levels[lvl], way = r.war ? 0 : g.goal - r.trust;
  const gives = lv => `el comercio rinde ×${nf(B.bond.trade[lv], 2)}${B.bond.support[lv] ? ` y un aliado defiende con el ${pc(B.bond.support[lv])} de sus tropas vecinas` : ''}`;
  return `<div class="trust"><b class="lv l${lvl}">${BOND[lvl]}</b><span>${nf(r.trust)} de 100</span></div><div class="ticks">${bar(r.trust, 'l' + lvl)}${B.bond.levels.map(x => `<i style="left:${x}%"></i>`).join('')}</div>
    <p class="note">${r.war ? 'La guerra la hunde turno a turno.' : way > 1 ? `Sube cada turno, hacia ${nf(g.goal)}.` : way < -1 ? `Baja cada turno, hacia ${nf(g.goal)}.` : 'Estable.'}${r.war ? '' : ` En este nivel, ${gives(lvl)}.`}${next && !r.war ? ` Con ${next}, ${BOND[lvl + 1].toLowerCase()}: ${gives(lvl + 1)}.` : ''}</p>
    ${r.war ? '' : fold(u, 'porque', 'Por qué', g.parts.map(([k, v]) => row(k, k === 'Historia común' ? nf(v) : sg(v, Number.isInteger(v) ? 0 : 1), v < 0 ? 'bad' : '')).join('') + row('Hacia dónde va', nf(g.goal), 'total'))}`;
}
function deal(u, c) {
  const { s, me, orders } = u, r = M.rel(s, me, c), inbox = s.proposals.filter(p => p.from === c && p.to === me), calls = s.calls.filter(k => k.to === me && k.against === c), due = s.calls.filter(k => k.to === c && k.by === me);
  const state = r.war ? ['En guerra', 'war'] : r.treaty ? [`${TREATY[r.treaty][0].toUpperCase() + TREATY[r.treaty].slice(1)} desde el turno ${r.since}`, 'ok'] : s.turn < r.truceUntil ? [`Tregua hasta el turno ${r.truceUntil}`, ''] : ['Sin acuerdo de seguridad', ''];
  const declared = orders.some(o => o.t === 'guerra' && o.target === c), iOwe = M.owes(s, me, c), owed = M.owes(s, c, me), ally = r.treaty === 'alianza', foes = M.enemies(s, me), P = NATIONS[me].power;
  const favors = n => `${n} ${n === 1 ? 'favor' : 'favores'}`;
  const ships = r.war && M.idleArms(s, me, 'navy', orders), block = { t: 'bloqueo', arm: 'navy', target: c, n: ships }, bk = ships > 0 && M.blockadePower(M.preview(s, me, orders), me, c, ships);
  return `<section>${trustBox(u, c)}<p class="state ${state[1]}">${state[0]}${r.trade ? ` · Comercio: ${sg(M.tradeValue(s, me, c), 1)} por turno` : ''}</p>
    ${owed ? `<p class="owe ok">Te debe ${favors(owed)}. Si le pides algo, le costará negarse.</p>` : ''}${iOwe ? `<p class="owe">Le debes ${favors(iOwe)}. Si te pide algo y te niegas, la confianza cae.</p>` : ''}
  ${inbox.map(p => { const o = offer(u, p); return `<div class="offer"><b>${o.title}</b><p>${o.body}</p><div class="acts">${o.acts}</div></div>`; }).join('')}
  ${calls.map(k => (declared ? '' : btn('order', k.pledged ? `Cumplir con ${N(k.by)}` : `Acudir en auxilio de ${N(k.by)}`, { cls: 'war', data: { o: enc({ t: 'guerra', target: c }) }, off: M.checkOrder(s, me, { t: 'guerra', target: c }, orders), sub: 'Declara la guerra sin coste de reputación' }))).join('')}
  ${due.map(k => `<p class="owe ok">${k.pledged ? 'Prometió entrar' : 'Le toca entrar'} en la guerra contra ${N(k.against)} antes de que acabe el turno ${k.until}.</p>`).join('')}</section>
  ${r.war ? `<section><h3>Hacer la paz</h3>${peaces(u, c)}</section>
    ${hireBox(u, c)}
    <section><h3>Presionar desde el mar</h3>${btn('order', 'Bloquear sus puertos', { data: { o: enc(block) }, off: ships > 0 ? M.checkOrder(s, me, block, orders) : 'No quedan barcos libres.', sub: bk ? (bk.works ? `Con ${armText('navy', ships)}: le corta el comercio este turno` : `Su flota es mayor: ${nf(bk.d, 1)} contra ${nf(bk.a, 1)}`) : '' })}</section>`
    : `${r.treaty ? `<section><h3>Pedirle ayuda</h3>
      ${ally ? foes.filter(e => !M.atWar(s, c, e)).map(e => ask(u, c, 'guerra', `Que entre en la guerra contra ${N(e)}`, { terms: { against: e }, data: { a: e }, sub: 'Si promete y no va, se rompe la alianza' })).join('') : ''}
      ${ally ? ask(u, c, 'tropas', `Tropas: ${nd(M.favorAmount(s, c, 'tropas'))} ${M.favorAmount(s, c, 'tropas') === 1 ? 'división' : 'divisiones'}`, { sub: 'Llegan a tu capital. Para otra provincia, pídelas desde su defensa' }) : ''}
      ${ask(u, c, 'dinero', `Dinero: ${nd(M.favorAmount(s, c, 'dinero'))}`)}${ask(u, c, 'recursos', `Recursos: ${nd(M.favorAmount(s, c, 'recursos'))}`)}
      <p class="note">${ally ? '' : 'Tropas y guerra solo se le piden a un aliado. '}Cada ayuda es un favor que tendrás que devolver.</p></section>` : ''}
    <section><h3>${r.treaty === 'alianza' && r.trade ? 'Cuidar la relación' : 'Acordar'}</h3>${r.trade ? '' : ask(u, c, 'comercio', 'Tratado comercial', { sub: `${sg(M.tradeValue(s, me, c), 1)} de dinero por turno, más con más confianza` })}${r.treaty ? '' : ask(u, c, 'pacto', 'Pacto de no agresión', { sub: 'Romperlo cuesta reputación' })}${ally ? '' : ask(u, c, 'alianza', 'Alianza', { sub: 'Defensa mutua, tropas y ayuda' })}
    ${plot(u, c)}
    ${P.target && rule(s, 'powers') ? btn('order', `Usar ${P.name}`, { data: { o: enc({ t: 'habilidad', target: c }) }, off: M.checkOrder(s, me, { t: 'habilidad', target: c }, orders), sub: costText(M.powerCost(me)) }) : ''}</section>
    ${money(u, c, iOwe)}${mediate(u, c)}
    <section><h3>Romper</h3><div class="acts">${r.treaty ? btn('order', `Romper ${ally ? 'alianza' : 'pacto'}`, { data: { o: enc({ t: 'romper', target: c, kind: r.treaty }) }, off: M.checkOrder(s, me, { t: 'romper', target: c, kind: r.treaty }, orders), confirm: '¿Romperlo? Confirmar' }) : ''}${r.trade ? btn('order', 'Cortar el comercio', { data: { o: enc({ t: 'romper', target: c, kind: 'comercio' }) }, off: M.checkOrder(s, me, { t: 'romper', target: c, kind: 'comercio' }, orders), confirm: '¿Cortarlo? Confirmar' }) : ''}
    ${btn('order', declared ? 'Guerra ordenada' : 'Declarar la guerra', { cls: 'war', data: { o: enc({ t: 'guerra', target: c }) }, off: declared ? 'Está en tus órdenes' : M.checkOrder(s, me, { t: 'guerra', target: c }, orders), confirm: r.treaty ? '¿Traicionarlo? Confirmar' : '¿Guerra? Confirmar' })}</div>${ally && M.hires(M.preview(s, me, orders), me).some(m => m.id === 'toretto') ? '<p class="alertline">Si lo traicionas, Toretto se va y no devuelve el dinero.</p>' : ''}${M.pressure(s, c) > 0.15 ? '<p class="note">Va primero: declararle la guerra te cuesta menos reputación.</p>' : ''}</section>`}`;
}

/* Maneras de terminar una guerra: blanca, con tierra, con reparaciones o con las dos cosas */
function peaces(u, c) {
  const { s, me } = u, T = B.tribute, won = M.occupiedBetween(s, me, c).length, lost = M.occupiedBetween(s, c, me).length, due = x => `${nd(M.tributeValue(s, x))} de dinero por turno durante ${T.turns} turnos`, way = (label, winner, mode, sub) => ask(u, c, 'paz', label, { terms: { winner, mode }, sub });
  return `${ask(u, c, 'paz', 'Paz blanca', { terms: { winner: null }, sub: 'Cada uno devuelve lo que ocupa' })}${won ? way('Quedarte lo ocupado', me, 'tierra', won === 1 ? '1 provincia' : `${won} provincias`) : ''}${way('Que te pague reparaciones', me, 'tributo', `${due(c)}${won ? '. Devuelves lo ocupado' : ''}`)}${won ? way('Las dos cosas', me, 'todo', 'Tierra y reparaciones') : ''}
    ${fold(u, 'rendirse', 'Ceder', `${way('Pagarle reparaciones', c, 'tributo', `${due(me)}${lost ? '. Recuperas lo ocupado' : ''}`)}${lost ? way('Entregar lo ocupado', c, 'tierra', lost === 1 ? '1 provincia' : `${lost} provincias`) : ''}`)}`;
}
/* Acuerdo secreto: atacar los dos a un tercero antes de una fecha */
function plot(u, c) {
  const { s, me } = u, mine = M.plotsOf(s, me).find(p => M.partner(p, me) === c); if (mine) return `<p class="owe ok">Acuerdo secreto: atacar los dos a ${N(mine.target)} antes de que acabe el turno ${mine.until}.</p>`;
  const list = M.others(me).filter(x => x !== c && !M.checkCommand(s, me, { t: 'proponer', to: c, kind: 'secreto', terms: { against: x } })).sort((a, b) => N(a).localeCompare(N(b))); if (!list.length) return '';
  const x = list.includes(u.prey) ? u.prey : list.find(x => M.atWar(s, me, x)) ?? list[0];
  return `<div class="pick"><label for="presa">Acuerdo secreto contra</label><select id="presa">${list.map(k => `<option value="${k}" ${k === x ? 'selected' : ''}>${N(k)}</option>`).join('')}</select></div>${ask(u, c, 'secreto', 'Proponer atacarlo juntos', { terms: { against: x }, sub: `Los dos, en ${turns(B.plot.turns)}. Solo lo sabrían ustedes` })}`;
}
/* Préstamos y regalos */
function money(u, c, iOwe) {
  const { s, me, orders } = u, b = M.budget(s, me, orders), st = s.countries[me], l = M.loanBetween(s, me, c), ally = M.allied(s, me, c), L = B.loan, t = (a, z) => { const k = M.loanTerms(s, a, z); return k.n > 0 ? `${k.n} ahora, ${k.pay} en ${turns(k.turns)}` : ''; };
  const gift = what => { const n = M.giftAmount(s, me, what), cmd = { t: 'ayuda', to: c, what }; return btn('mando', `${what === 'tropas' ? `${n} ${n === 1 ? 'división' : 'divisiones'}` : `${nd(n)} de ${what}`}`, { data: { o: enc(cmd) }, off: M.checkCommand(s, me, { ...cmd, reserved: st.money - b.money, reservedRes: st.res - b.res }) }); };
  return `<section><h3>Préstamos</h3>${l ? `<p class="owe ${l.to === me ? '' : 'ok'}">${l.to === me ? `Le debes ${l.pay} de dinero` : `Te debe ${l.pay} de dinero`}. Se paga al terminar el turno ${l.due}.</p>` : `${ask(u, c, 'prestamo', 'Pedirle prestado', { sub: t(c, me) })}${ask(u, c, 'credito', 'Prestarle', { sub: t(me, c) })}<p class="note">Cuanta más confianza, menos interés. Quien no paga pierde ${L.reputation} de reputación.</p>`}</section>
    <section><h3>Regalos</h3><div class="acts">${gift('dinero')}${gift('recursos')}${ally ? gift('tropas') : ''}</div><p class="note">Suben la confianza ${iOwe ? 'y devuelven un favor' : 'y te deberá un favor'}. ${B.aid.max === 1 ? 'Uno' : `Hasta ${B.aid.max}`} por turno.</p></section>`;
}
/* Mediar en las guerras de este país */
function mediate(u, c) {
  const { s, me } = u, K = B.mediate, list = M.enemies(s, c).filter(x => x !== me).map(x => ({ x, cmd: { t: 'mediar', a: c, b: x } })).map(k => ({ ...k, off: M.checkCommand(s, me, k.cmd) })).filter(k => !k.off); if (!list.length) return '';
  const says = ({ x }) => mood(Math.min(...(u.memo['media' + c + x] ??= M.reading(s, () => [[c, x], [x, c]].map(([a, b]) => s.countries[a].human ? { score: 0 } : evaluate(s, a, { from: b, to: a, kind: 'paz', terms: { winner: null, by: me } }).score)))));
  return `<section><h3>Mediar</h3>${list.slice(0, 3).map(k => { const m = says(k); return `<div class="ask">${btn('mando', `Paz con ${N(k.x)}`, { data: { o: enc(k.cmd) }, sub: `${K.influence} de influencia. Si firman, ganas ${K.pay} y su confianza` })}<em class="${m[1]}">${{ ok: 'Firmarían', mid: 'Les falta poco', no: 'No quieren' }[m[1]]}</em></div>`; }).join('')}</section>`;
}

/* ───────── Espionaje ───────── */
const PLAN = new Set(['guerra', 'atacar', 'espiar', 'bombardeo', 'bloqueo', 'romper', 'habilidad', 'investigar']);
function spying(u, c) {
  const { s, me, orders } = u, st = s.countries[c], know = M.informed(s, me, c), done = orders.find(o => o.t === 'espiar'), K = B.ops;
  const secrets = know ? `<section><h3>Lo que sabes</h3><p class="note">${M.overhears(s, me, c) ? `La Pola te lo cuenta todo mientras dure la guerra.` : (s.countries[me].intel[c] || 0) >= s.turn ? `Tu informe vale hasta el turno ${s.countries[me].intel[c]}.` : 'Te lo cuenta tu coalición.'}</p>${row('Dinero', nd(st.money))}${row('Recursos', nd(st.res))}${row('Investiga', st.study ? `${TECHS[st.study.id].name}, ${turns(st.study.left)}` : 'Nada')}
    ${secretsOn(s) ? `<h4 class="sub">Objetivo secreto</h4><p>${st.secret.done ? 'Ya lo cumplió.' : `${secretText(st.secret)}. Lleva ${nd(M.secretProgress(s, c)[0])} de ${nd(M.secretProgress(s, c)[1])}.`}</p>` : ''}
    ${M.plotsOf(s, c).map(p => `<p class="${p.target === me ? 'alertline' : 'lead1'}">Acuerdo secreto con ${N(M.partner(p, c))}: atacar los dos a ${p.target === me ? 'tu país' : N(p.target)} antes de que acabe el turno ${p.until}.</p>`).join('')}
    <h4 class="sub">Lo que planea para este turno</h4>${(l => (l.length ? `<ul class="plan">${l.slice(0, 8).map(o => `<li class="${o.target === me || (o.to && M.controller(s, o.to) === me) ? 'bad' : ''}">${orderText(o)}</li>`).join('')}</ul><p class="note">Puede cambiar si tú cambias algo.</p>` : '<p class="note">Nada que te deba quitar el sueño.</p>'))(u.plan(c).filter(o => PLAN.has(o.t)))}</section>` : '';
  const op = id => {
    const o = { t: 'espiar', op: id, target: c }, f = M.opForecast(s, me, id, c), off = M.checkOrder(s, me, o, orders), on = done?.op === id && done.target === c, tone = { limpio: 'ok', descubierto: 'mid', fallido: 'no' }[f.result];
    const extra = id === 'robo' ? (know ? `Te traería ${f.stolen}.` : `Hasta ${Math.round(K.robo.max * M.sizeOf(me))}, según lo que tenga.`) : id === 'discordia' && f.friend ? `Hoy sería con ${N(f.friend)}.` : id === 'rebeldes' && f.prov ? `Hoy sería en ${PROVINCES[f.prov].name}.` : '';
    return `<div class="op"><b>${OP[id].name}</b><p>${OP[id].does} ${extra}</p><em class="${tone}">${icon(f.result === 'fallido' ? 'cerrar' : f.result === 'limpio' ? 'int' : 'critica')}${RESULT[f.result]}</em>${btn('order', on ? 'Ordenado' : 'Ordenar', { cls: on ? 'done' : f.result === 'limpio' ? 'main' : '', data: { o: enc(o) }, off: on ? 'Al terminar el turno' : off, sub: `${M.opCost(s, me, id)} dinero`, confirm: f.result === 'limpio' || M.atWar(s, me, c) ? '' : f.result === 'fallido' ? '¿Aunque fracase?' : '¿Aunque lo sepan?' })}</div>`;
  };
  return `${secrets}<section><h3>Operaciones</h3><div class="versus"><span>Tu espionaje <b>${M.spySkill(s, me)}</b></span><span>Su vigilancia <b>${M.spyGuard(s, c)}</b></span></div><p class="note">Sin suerte de por medio: gana quien tiene mejor servicio. Sube Inteligencia en Desarrollo. Un informe previo ayuda a las demás operaciones. Tras cada operación, su vigilancia sube ${turns(K.alert)}.</p>
    <div class="ops">${M.OPS.map(op).join('')}</div><p class="note">Que te descubran cuesta ${K.trust} de confianza con ${N(c)} y ${K.reputation} de reputación. Una operación por turno.</p></section>`;
}

/* ───────── Ficha ───────── */
function file(u, c) {
  const { s, me } = u, k = COUNTRIES[c], st = s.countries[c], r = M.economyReport(s, c), t = M.territory(s, c, M.HOME[c], M.km2), ai = st.ai;
  return `<section>${character(s, c)}${c === me || !rule(s, 'powers') ? '' : abilityCard(u, c)}</section>
  <section><h3>Situación</h3><div class="facts">${row('Ingresos', `${nf(r.gross)} por turno`)}${row('Divisiones', r.troops)}${row('Aviación y flota', `${armText('air', st.air)}, ${armText('navy', st.navy)}`)}
    ${row('Estabilidad', `${r.stability} %`, r.stability < 60 ? 'bad' : '')}${row('Reputación', `${nf(st.reputation)} de 100`)}${row('Influencia', `${nf(st.influence)} (${sg(M.influenceGain(s, c), 1)})`)}</div>
    <div class="devs">${B.areas.map(a => `<div>${icon(a)}<span>${AREA[a].name}</span>${pips(st.dev[a], B.maxLevel)}</div>`).join('')}</div>${st.techs.length ? `<p class="note"><b>Avances:</b> ${listOf(st.techs.map(x => TECHS[x].name))}.</p>` : ''}</section>
  ${c === me ? '' : mind(u, c)}
  <section><h3>Relaciones</h3>${c === me ? '' : bind(s, c, me)}${relationsOf(s, c, me)}</section>
  <section><h3>Territorio</h3>${territoryBar(t)}</section>
  <section><p class="blurb">«${k.motto}» ${k.blurb}</p></section>`;
}
/* Cómo decide: gobierno, temperamento, postura de hoy, tierra que codicia y lo que ha pasado entre los dos */
function mind(u, c) {
  const { s, me } = u, ai = s.countries[c].ai, T = temperOf(c), P = ai && PERSONALITIES[ai.personality], now = ai?.memory.stance, seen = reveals(s, me, c), p = covet(c), past = [...M.rel(s, me, c).past].reverse(), line = (k, t) => `<div class="trait"><b>${k}</b><p class="note">${t}</p></div>`;
  return `<section><h3>Cómo piensa</h3>${P ? line(`Gobierno ${P.name.toLowerCase()}${ai.active ? '' : ', neutral en esta partida'}`, `${P.hint} Prefiere invertir en ${listOf(PREFERS(P).map(a => low(AREA[a].name)))}.`) : ''}${line(`Temperamento: ${T.name.toLowerCase()}`, T.does)}
    ${ai?.active ? (seen && now ? line(`Este turno: ${STANCE[now.id].name.toLowerCase()}`, STANCE[now.id].does(now.x === me ? me : now.x)) : line('Este turno: no se sabe', 'Te lo cuentan la confianza alta, compartir coalición o un informe secreto.')) : ''}
    ${p ? line('Tierra que codicia', `<button class="lnk" data-act="sel" data-p="${p}">${PROVINCES[p].name}</button>, hoy de ${M.controller(s, p) === me ? 'tu país' : N(M.controller(s, p))}.`) : ''}</section>
  <section><h3>Historia entre los dos</h3>${past.length ? `<ul class="plan">${past.map(k => `<li><b>Turno ${k.turn}.</b> ${PAST[k.k](k.by)}.</li>`).join('')}</ul>` : '<p class="note">Nada digno de un libro de texto. Todavía.</p>'}</section>`;
}
/* Cuánto depende cada economía de comerciar con la otra */
function bind(s, c, me) {
  const part = (a, b) => (M.rel(s, a, b).trade ? M.tradeValue(s, a, b) / Math.max(1, M.economyReport(s, a).gross) : 0), mine = part(me, c), his = part(c, me); if (!mine) return '';
  return `${row('Tu economía depende de la suya', pc(mine))}${row('La suya depende de la tuya', pc(his))}`;
}
function relationsOf(s, c, me) {
  const g = { 'En guerra con': M.enemies(s, c), Aliados: M.allies(s, c), Pactos: M.pacts(s, c), Comercio: M.tradePartners(s, c) };
  const out = Object.entries(g).filter(([, l]) => l.length).map(([k, l]) => `<div class="rels"><span>${k}</span><div class="chips">${l.map(x => `<button class="chip ${k === 'En guerra con' ? 'war' : ''}" data-act="country" data-c="${x}">${flag(x)}${x === me ? 'Tú' : N(x)}${k === 'Aliados' ? ` <small>${BOND[M.bond(s, c, x)].toLowerCase()}</small>` : ''}</button>`).join('')}</div></div>`).join('');
  return out || '<p class="note">Sin acuerdos ni guerras.</p>';
}
