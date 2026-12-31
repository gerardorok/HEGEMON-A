/* Hegemonía: clasificación, puntos propios y alerta de quien está por ganar. */
import { B } from '../datos/balance.js';
import { N, OBJECTIVE, STOP } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { bar, btn, flag, icon, nd, nf, pc, seg } from './piezas.js';
import { secretBox } from './nacion.js';

/* Lo que cada país ganó o perdió en el último turno */
export const trend = (s, c) => { const a = s.scores[s.turn - 1]?.[c], b = s.scores[s.turn - 2]?.[c]; return a === undefined || b === undefined ? 0 : a - b; };
const move = d => (d ? `<small class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</small>` : '<small></small>');
const relMark = (s, me, c) => { const r = M.rel(s, me, c); return r.war ? '<em class="war">Guerra</em>' : r.treaty ? `<em class="ok">${r.treaty === 'alianza' ? 'Aliado' : 'Pacto'}</em>` : ''; };

export function hegemonyView(u) { return seg(u, 'hegemonia', [['tabla', 'Clasificación'], ['puntos', 'Mis puntos']]) + (u.seg.hegemonia === 'tabla' ? standings(u) : objectives(u)); }
function standings(u) {
  const { s, me } = u, table = M.ranking(s), goal = M.goalOf(s), top = table[0], theirs = goal + (s.config.margin || 0), heat = M.pressure(s, top.c), falls = s.turn > B.fall.from;
  return `<section><p class="lede">Gana quien llegue a su meta y la sostenga ${B.hold} turnos seguidos.</p>
    <div class="goals"><div class="me">${flag(me, 'l')}<b>${goal}</b><span>tu meta</span></div><div>${icon('mundo')}<b>${theirs}</b><span>la de tus rivales</span></div></div>
    <p class="note">No hay límite de turnos${falls ? ': las metas bajan 1 punto cada turno' : `; desde el turno ${B.fall.from + 1} las metas empiezan a bajar`}.</p>
    ${heat > 0.05 ? `<p class="lead1">${top.c === me ? `Vas en cabeza, y eso tiene un precio: quien no es tu aliado confía en ti hasta ${nf(heat * B.pressure.trust)} puntos menos y se lo piensa menos antes de atacarte.` : `${N(top.c)} va en cabeza, y eso tiene un precio: quien no es su aliado confía hasta ${nf(heat * B.pressure.trust)} puntos menos en ese gobierno, y declararle la guerra mancha ${pc(heat)} menos.`}</p>` : ''}
  ${M.claimants(s).map(k => `<p class="alertline"><b>${claimText(s, me, k)}.</b> ${k.c === me ? 'Todos miran tu frontera.' : `<button class="lnk" data-act="alert" data-c="${k.c}">Cómo frenarlo</button>`}</p>`).join('')}</section>
  <section><div class="rank">${table.map((r, i) => `<button data-act="country" data-c="${r.c}" class="${r.c === me ? 'me' : ''}"><span>${i + 1}</span>${flag(r.c)}<b>${N(r.c)}</b>${r.c === me ? '' : relMark(s, me, r.c)}${move(trend(s, r.c))}<i>${r.ph}</i>${bar(100 * r.ph / M.goalOf(s, r.c))}</button>`).join('')}</div></section>`;
}
function objectives(u) {
  const { s, me } = u, sc = M.scoreOf(s, me), goal = M.goalOf(s), obj = sc.parts.filter(p => p.tier !== undefined);
  return `<section class="net"><b>${sc.total}</b><span>de ${goal} puntos de hegemonía. Se ganan y se pierden; solo el objetivo secreto es para siempre.</span>${bar(100 * sc.total / goal)}</section>
  <section><h3>Objetivo secreto</h3>${secretBox(s, me)}</section>
  <section><h3>Objetivos públicos</h3><div class="obj">${obj.map(p => { const o = OBJECTIVE[p.k], d = B.objectives[p.k]; return `<div><h4>${o.name}<em>${p.pts}</em></h4><small>${o.does}. Ahora: <b>${o.fmt(p.v)}</b></small><div class="tiers">${d.tiers.map((t, i) => `<i class="${p.tier > i ? 'on' : ''}"><b>${o.fmt(t)}</b>${d.pts[i]} puntos</i>`).join('')}</div></div>`; }).join('')}</div></section>
  <section><h3>Primeros puestos</h3><p class="note">Cada uno vale ${B.leaders.ingresos} puntos para quien lo tenga en solitario.</p><div class="firsts">${Object.entries(M.leaders(s)).map(([k, l]) => `<div class="${l.id === me ? 'me' : ''}">${l.id ? flag(l.id, 'l') : '<i class="fl l none"></i>'}<span><b>${OBJECTIVE['lider_' + k].name}</b><small>${l.id ? (l.id === me ? 'Es tuyo' : N(l.id)) : 'Vacante por empate'}</small></span></div>`).join('')}</div>
    ${sc.parts.filter(p => p.k === 'perdidas').map(p => `<p class="alertline">${OBJECTIVE.perdidas.name}: ${nf(p.pts)} puntos.</p>`).join('')}</section>`;
}

/* ───────── Alerta de hegemonía ───────── */
const turnsLeft = (s, k) => Math.max(1, k.left);
export const claimText = (s, me, k) => { const l = turnsLeft(s, k), when = l === 1 ? 'al terminar este turno' : `en ${l} turnos`; return k.c === me ? `Ganas ${when} si aguantas` : `${N(k.c)} gana ${when}`; };
/* Franja fija mientras alguien esté en la meta: manda el rival más cercano a ganar */
export function claimBanner(u) {
  const l = M.claimants(u.s), rivals = l.filter(k => k.c !== u.me), k = rivals[0] ?? l[0];
  if (!k || u.s.over) return null;
  return { c: k.c, mine: k.c === u.me, last: turnsLeft(u.s, k) === 1, html: `${flag(k.c, 'l')}<b>${claimText(u.s, u.me, k)}</b>${l.length > 1 ? `<small>${l.length - 1 === 1 ? 'y otro más está en la meta' : `y ${l.length - 1} más están en la meta`}</small>` : ''}<span>${k.c === u.me ? 'Qué te sostiene' : 'Cómo frenarlo'}</span>` };
}
export function claimAlert(u, c) {
  const { s, me } = u, goal = M.goalOf(s, c), k = M.claimants(s).find(x => x.c === c), sc = M.scoreOf(s, c), mine = c === me, name = N(c), last = turnsLeft(s, k) === 1, over = sc.total - goal + 1;
  const src = sc.parts.filter(p => p.pts).sort((a, b) => b.pts - a.pts), pts = n => `${n} ${n === 1 ? 'punto' : 'puntos'}`;
  /* Lo que perdería al bajar un escalón en cada objetivo */
  const drop = p => (p.tier ? p.pts - (B.objectives[p.k].pts[p.tier - 2] ?? 0) : p.pts);
  return `<header>${flag(c, 'xl')}<h2 id="alerta-t">${mine ? (last ? 'Aguanta este turno y ganas' : `Llegaste a ${sc.total} puntos`) : last ? `Último turno para frenar a ${name}` : `${name} llegó a ${sc.total} puntos`}</h2>
    <p>${mine ? (last ? `Tienes ${pts(sc.total)}. Si terminas este turno con ${goal} o más, la partida es tuya.` : `Si terminas este turno y el siguiente con ${goal} o más, ganas la partida.`) : last ? `Tiene ${pts(sc.total)}. Si termina este turno con ${goal} o más, gana la partida.` : `Si termina este turno y el siguiente con ${goal} o más, gana la partida.`}</p></header>
  <div class="txt"><p>${mine ? `Te sobran ${pts(over - 1)} sobre la meta. Perder una provincia tuya cuesta ${B.lost.province}; la capital, ${B.lost.province + B.lost.capital}.` : `Hay que quitarle <b>${pts(over)}</b>. Ocuparle una provincia suya le resta ${B.lost.province}; la capital, ${B.lost.province + B.lost.capital}. Como va primero, declararle la guerra apenas mancha tu reputación, y puedes pedir a tus aliados que entren contigo.`}</p>
  <h3>${mine ? 'Lo que te sostiene' : 'De dónde salen sus puntos'}</h3>
  <ul>${src.map(p => `<li><b>${OBJECTIVE[p.k].name}</b><i class="${p.pts < 0 ? 'bad' : ''}">${nf(p.pts)}</i>${mine || p.pts < 0 ? '' : `<small>${STOP[p.k]}${drop(p) >= over ? ` <em>Basta con esto.</em>` : ''}</small>`}</li>`).join('')}</ul></div>
  <footer>${mine ? '' : btn('alertgo', `Ver ${name}`, { cls: 'main', data: { c } })}${btn('alertok', 'Entendido', { cls: mine ? 'main' : '' })}</footer>`;
}
