/* Hegemonía: clasificación, puntos propios y alerta de quien está por ganar. */
import { B } from '../datos/balance.js';
import { N, OBJECTIVE, STOP } from '../datos/textos.js';
import { rule, secretsOn } from '../datos/reglas.js';
import { PROVINCES } from '../datos/provincias.js';
import { COUNTRY_IDS } from '../datos/paises.js';
import { volunteers } from '../ia/coalicion.js';
import * as M from '../motor/index.js';
import { bar, btn, esc, flag, fold, icon, nd, nf, pc, seg, turns } from './piezas.js';
import { changeList, changes } from './editor.js';
import { secretBox } from './nacion.js';
import { governs } from './linea.js';

/* Lo que cada país ganó o perdió en el último turno */
const LAND = Object.keys(PROVINCES).length;
/* Lo que se compara entre países: puntos contra la meta o, si se juega sin meta, provincias contra todo el continente */
export const reach = (s, r) => (s.endless ? { n: r.provs, k: r.provs / LAND, of: LAND, unit: 'provincias' } : { n: r.ph, k: r.ph / M.goalOf(s, r.c), of: M.goalOf(s, r.c), ...(M.byLand(s) ? { unit: '% del continente', mark: ' %' } : { unit: 'puntos' }) });
/* «31 puntos», «12 % del continente» o «9 provincias»: lo que cuenta en esta partida */
export const worth = (s, r) => { const x = reach(s, r); return `${x.n} ${x.n === 1 ? { puntos: 'punto', provincias: 'provincia' }[x.unit] ?? x.unit : x.unit}`; };
const landTrend = (s, c) => Object.entries(s.provinces).reduce((a, [id, p]) => { const last = p.history.at(-1); if (last?.turn !== s.turn - 1) return a; const h = p.history.findLast(x => x.turn < s.turn - 1), was = h ? h.occupier ?? h.owner : PROVINCES[id].origin; return a + (M.controller(s, id) === c) - (was === c); }, 0);
export const trend = (s, c) => { if (s.endless) return landTrend(s, c); const a = s.scores[s.turn - 1]?.[c], b = s.scores[s.turn - 2]?.[c]; return a === undefined || b === undefined ? 0 : a - b; };
const move = d => (d ? `<small class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</small>` : '<small></small>');
const relMark = (s, me, c) => { const r = M.rel(s, me, c); return r.war ? '<em class="war">Guerra</em>' : r.treaty ? `<em class="ok">${r.treaty === 'alianza' ? 'Aliado' : 'Pacto'}</em>` : ''; };

/* Lo que esta partida cambia respecto a la clásica */
const houseRules = u => { const x = u.s.config.setup, n = x ? changes(x).length : 0; return n ? `<section>${fold(u, 'reglas', `Reglas de esta partida (${n})`, changeList(x))}</section>` : ''; };
export function hegemonyView(u) { if (u.s.endless) return empire(u) + rankList(u) + houseRules(u); if (M.byLand(u.s)) return standings(u) + houseRules(u); return seg(u, 'hegemonia', [['tabla', 'Clasificación'], ['puntos', 'Mis puntos']]) + (u.seg.hegemonia === 'tabla' ? standings(u) + houseRules(u) : objectives(u)); }
function standings(u) {
  const { s, me } = u, table = M.ranking(s), goal = M.goalOf(s), top = table[0], theirs = goal + M.marginOf(s), heat = M.pressure(s, top.c), land = M.byLand(s), fall = !land && rule(s, 'fall'), limit = rule(s, 'limit'), hold = rule(s, 'hold'), part = M.domination(s), pct = land ? ' %' : '';
  return `<section><p class="lede">${land ? 'Gana quien controle esa parte de la riqueza del continente' : 'Gana quien llegue a su meta'} y la sostenga ${hold === 1 ? 'un turno más' : `${hold} turnos seguidos`}.</p>
    <div class="goals"><div class="me">${flag(me, 'l')}<b>${goal}${pct}</b><span>tu meta</span></div><div>${icon('mundo')}<b>${theirs}${pct}</b><span>la de tus rivales</span></div></div>
    <p class="note">${limit ? `La partida acaba en el turno ${limit}: si nadie ganó antes, gana quien esté más cerca de su meta.` : 'No hay límite de turnos.'}${fall ? s.turn > fall ? ' Las metas bajan 1 punto cada turno.' : ` Desde el turno ${fall + 1} las metas empiezan a bajar.` : ''}${part ? ` También gana en el acto quien controle el ${pc(part)} de la riqueza del continente.` : ''}${rule(s, 'shared') ? ` Quien gane comparte la victoria con sus aliados de ${B.shared} turnos o más.` : ''}</p>
    ${heat > 0.05 ? `<p class="lead1">${top.c === me ? `Vas en cabeza, y eso tiene un precio: quien no es tu aliado confía en ti hasta ${nf(heat * B.pressure.trust)} puntos menos y se lo piensa menos antes de atacarte.` : `${N(top.c)} va en cabeza, y eso tiene un precio: quien no es su aliado confía hasta ${nf(heat * B.pressure.trust)} puntos menos en ese gobierno, y declararle la guerra mancha ${pc(heat)} menos.`}</p>` : ''}
  ${M.claimants(s).map(k => `<p class="alertline"><b>${claimText(s, me, k)}.</b> ${k.c === me ? 'Todos miran tu frontera.' : `<button class="lnk" data-act="alert" data-c="${k.c}">Cómo frenarlo</button>`}</p>`).join('')}</section>
  ${rankList(u)}`;
}
/* Partida sin meta: cuánto falta para quedarse con todo */
function empire(u) {
  const { s, me } = u, mine = M.controlled(s, me).length, left = M.aliveIds(s).length - 1, top = M.ranking(s)[0], heat = M.pressure(s, me), war = s.endless.how === 'conquista', extra = war ? 0 : s.turn - s.endless.since - 1, limit = war && rule(s, 'limit');
  return `<section class="net"><b>${mine}</b><span>de ${LAND} provincias. ${left ? `Quedan ${left} ${left === 1 ? 'país' : 'países'} además del tuyo.` : 'No queda nadie más.'}</span>${bar(100 * mine / LAND)}</section>
  <section><p class="lede">${war ? 'Gana quien se quede con todo el continente. No hay puntos ni meta.' : `${s.endless.winner === me ? 'Ganaste' : `${N(s.endless.winner)} ganó`} en el turno ${s.endless.since} y la partida sigue sin meta de puntos.`}</p><p class="note">${extra ? `Llevas ${turns(extra)} de más. ` : ''}${limit ? `En el turno ${limit} se cierra y gana quien tenga más provincias. ` : ''}La partida acaba si conquistas todos los países, si pierdes el tuyo o cuando la cierres desde el menú.</p><p class="note"><b>Rendición:</b> un país que pasa ${B.surrender.turns} turnos sin su capital y sin la mitad de sus provincias de origen entrega todo lo suyo a quien la tenga. Tú nunca te rindes.</p>
  ${heat > 0.05 ? `<p class="lead1">Eres el más grande del continente, y eso tiene un precio: quien no es tu aliado confía en ti hasta ${nf(heat * B.pressure.trust)} puntos menos.</p>` : top.c === me ? '' : `<p class="lead1">${N(top.c)} tiene más provincias que tú.</p>`}</section>`;
}
function rankList(u) {
  const { s, me } = u, who = c => { const x = c !== me && governs(u.room, c); return x ? `<small>${esc(x.name)}</small>` : ''; };      // en línea, quién gobierna
  return `<section><div class="rank">${M.ranking(s).map((r, i) => `<button data-act="country" data-c="${r.c}" class="${r.c === me ? 'me' : ''}"><span>${i + 1}</span>${flag(r.c)}<b>${N(r.c)}${who(r.c)}</b>${r.c === me ? '' : relMark(s, me, r.c)}${move(trend(s, r.c))}<i>${reach(s, r).n}${reach(s, r).mark ?? ''}</i>${bar(100 * reach(s, r).k)}</button>`).join('')}</div></section>`;
}
function objectives(u) {
  const { s, me } = u, sc = M.scoreOf(s, me), goal = M.goalOf(s), obj = sc.parts.filter(p => p.tier !== undefined);
  return `<section class="net"><b>${sc.total}</b><span>de ${goal} puntos de hegemonía. Se ganan y se pierden; solo el objetivo secreto es para siempre.</span>${bar(100 * sc.total / goal)}</section>
  ${secretsOn(s) ? `<section><h3>Objetivo secreto</h3>${secretBox(s, me)}</section>` : ''}
  ${obj.length ? `<section><h3>Objetivos públicos</h3><div class="obj">${obj.map(p => { const o = OBJECTIVE[p.k], d = B.objectives[p.k]; return `<div><h4>${o.name}<em>${p.pts}</em></h4><small>${o.does}. Ahora: <b>${o.fmt(p.v)}</b></small><div class="tiers">${d.tiers.map((t, i) => `<i class="${p.tier > i ? 'on' : ''}"><b>${o.fmt(t)}</b>${d.pts[i]} puntos</i>`).join('')}</div></div>`; }).join('')}</div></section>` : ''}
  ${rule(s, 'firsts') ? `<section><h3>Primeros puestos</h3><p class="note">Cada uno vale ${B.leaders.ingresos} puntos para quien lo tenga en solitario.</p><div class="firsts">${Object.entries(M.leaders(s)).map(([k, l]) => `<div class="${l.id === me ? 'me' : ''}">${l.id ? flag(l.id, 'l') : '<i class="fl l none"></i>'}<span><b>${OBJECTIVE['lider_' + k].name}</b><small>${l.id ? (l.id === me ? 'Es tuyo' : N(l.id)) : 'Vacante por empate'}</small></span></div>`).join('')}</div></section>` : ''}
  <section>${sc.parts.filter(p => p.k === 'perdidas').map(p => `<p class="alertline">${OBJECTIVE.perdidas.name}: ${nf(p.pts)} puntos.</p>`).join('')}</section>`;
}

/* ───────── Quién vendrá por el que está a punto de ganar ───────── */
export const CLOSE = 0.85;                                        // desde aquí conviene avisar
export function hunters(s, x, soon = false) { return { at: M.enemies(s, x), next: volunteers(s, x, soon) }; }
const names = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
function hunt(u, c) {
  const { s, me } = u, h = hunters(s, c), mine = c === me, next = h.next.filter(x => x !== me), row = (x, t, cls) => `<div class="${cls}">${flag(x, 'l')}<span><b>${x === me ? 'Tú' : N(x)}</b><small>${t}</small></span></div>`;
  const list = [...h.at.map(x => row(x, 'Ya está en guerra', 'war')), ...next.map(x => row(x, mine ? `Confía en ti ${nf(M.rel(s, me, x).trust)} de 100` : 'Podría sumarse', ''))];
  if (!list.length) return mine ? '<h3>Quién puede atacarte</h3><p>Ningún vecino parece dispuesto a impedírtelo. Aun así, cuida la capital.</p>' : '';
  return `<h3>${mine ? 'Quién puede atacarte' : 'Quién puede frenarlo'}</h3><p>${mine ? 'Los países que desconfían de ti no quieren verte ganar. Los aliados y quienes confían en ti se quedan en casa.' : `No quieren que ${N(c)} gane y pueden atacarlo este turno.`}</p><div class="hunt">${list.join('')}</div>`;
}
/* Asunto del gabinete cuando te falta poco: quién se te vendrá encima, para llegar preparado */
export function nearMatter(u) {
  const { s, me } = u, near = M.closeness(s, me); if (near < CLOSE || me in s.claims) return null;
  const next = hunters(s, me, true).next, l = next.slice(0, 3).map(N);
  return { flag: me, title: 'Estás cerca de ganar', body: next.length ? `${names(l)}${next.length > 3 ? ` y ${next.length - 3} más` : ''} ${next.length === 1 ? 'desconfía de ti y puede atacarte' : 'desconfían de ti y pueden atacarte'} al llegar a la meta. Refuerza la frontera o gánate su confianza.` : 'Ningún vecino parece dispuesto a impedírtelo. Aun así, cuida la capital.', who: next[0] };
}

/* ───────── Alerta de hegemonía ───────── */
const turnsLeft = (s, k) => Math.max(1, k.left);
export const claimText = (s, me, k) => { const l = turnsLeft(s, k), when = l === 1 ? 'al terminar este turno' : `en ${l} turnos`; return k.c === me ? `Ganas ${when} si aguantas` : `${N(k.c)} gana ${when}`; };
/* Franja fija mientras alguien esté en la meta: manda el rival más cercano a ganar */
export function claimBanner(u) {
  const l = M.claimants(u.s), rivals = l.filter(k => k.c !== u.me), k = rivals[0] ?? l[0];
  if (!k || u.s.over) return null;
  return { c: k.c, mine: k.c === u.me, last: turnsLeft(u.s, k) === 1, html: `${flag(k.c, 'l')}<div><b>${claimText(u.s, u.me, k)}</b>${l.length > 1 ? `<small>${l.length - 1 === 1 ? 'y otro más está en la meta' : `y ${l.length - 1} más están en la meta`}</small>` : ''}</div><span>${k.c === u.me ? 'Qué te sostiene' : 'Cómo frenarlo'}</span>` };
}
export function claimAlert(u, c) {
  const { s, me } = u, goal = M.goalOf(s, c), k = M.claimants(s).find(x => x.c === c), sc = M.scoreOf(s, c), mine = c === me, name = N(c), last = turnsLeft(s, k) === 1, over = sc.total - goal + 1, land = M.byLand(s), left = turnsLeft(s, k), span = left === 1 ? 'este turno' : left === 2 ? 'este turno y el siguiente' : `los próximos ${left} turnos`;
  const src = sc.parts.filter(p => p.pts).sort((a, b) => b.pts - a.pts), pts = n => (land ? `${n} %${n === sc.total ? ' del continente' : ''}` : `${n} ${n === 1 ? 'punto' : 'puntos'}`), G = land ? `${goal} %` : goal, reached = land ? `al ${sc.total} % del continente` : `a ${sc.total} puntos`;
  /* Lo que perdería al bajar un escalón en cada objetivo */
  const drop = p => (p.tier ? p.pts - (B.objectives[p.k].pts[p.tier - 2] ?? 0) : p.pts);
  return `<header>${flag(c, 'xl')}<h2 id="alerta-t">${mine ? (last ? 'Aguanta este turno y ganas' : `Llegaste ${reached}`) : last ? `Último turno para frenar a ${name}` : `${name} llegó ${reached}`}</h2>
    <p>${mine ? (last ? `Tienes ${pts(sc.total)}. Si terminas este turno con ${G} o más, la partida es tuya.` : `Si terminas ${span} con ${G} o más, ganas la partida.`) : last ? `Tiene ${pts(sc.total)}. Si termina este turno con ${G} o más, gana la partida.` : `Si termina ${span} con ${G} o más, gana la partida.`}</p></header>
  <div class="txt"><p>${mine ? `Te sobran ${pts(over - 1)} sobre la meta. ${land ? 'Cada provincia que pierdas resta lo que vale.' : `Perder una provincia tuya cuesta ${B.lost.province}; la capital, ${B.lost.province + B.lost.capital}.`}` : `Hay que quitarle <b>${pts(over)}</b>. ${land ? 'Cada provincia que le quites resta lo que vale: ve por las ricas.' : `Ocuparle una provincia suya le resta ${B.lost.province}; la capital, ${B.lost.province + B.lost.capital}.`}${rule(s, 'war') ? ' Como va primero, declararle la guerra apenas mancha tu reputación, y puedes pedir a tus aliados que entren contigo.' : ''}${rule(s, 'press') ? ` Desde su pestaña Presión ${rule(s, 'war') ? 'también ' : ''}puedes sancionarlo o convocar una coalición.` : ''}`}</p>
  ${hunt(u, c)}${land ? '' : `<h3>${mine ? 'Lo que te sostiene' : 'De dónde salen sus puntos'}</h3>`}
  <ul ${land ? 'hidden' : ''}>${src.map(p => `<li><b>${OBJECTIVE[p.k].name}</b><i class="${p.pts < 0 ? 'bad' : ''}">${nf(p.pts)}</i>${mine || p.pts < 0 ? '' : `<small>${STOP[p.k]}${drop(p) >= over ? ` <em>Basta con esto.</em>` : ''}</small>`}</li>`).join('')}</ul></div>
  <footer>${mine ? '' : btn('alertgo', `Ver ${name}`, { cls: 'main', data: { c } })}${btn('alertok', 'Entendido', { cls: mine ? 'main' : '' })}</footer>`;
}
