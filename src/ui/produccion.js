/* Producción: obras de cada provincia y mercado de recursos. */
import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import { PRODUCT } from '../datos/productos.js';
import { WORK } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { btn, coins, costText, enc, icon, nd, nf, sd, turns } from './piezas.js';

export const WORK_ICON = { ext: 'extraer', fab: 'fabrica', pol: 'poligono' };
const up = t => t[0].toUpperCase() + t.slice(1);
const planned = (u, pid) => u.orders.filter(o => o.t === 'construir' && o.prov === pid);

/* Huecos de una provincia: lo construido, lo ordenado y lo libre */
export function slots(u, pid) {
  const v = u.s.provinces[pid], plan = planned(u, pid), free = Math.max(0, M.freeSlots(u.s, pid, u.orders));
  return `<span class="slots" aria-label="${v.works.length} obras, ${free} huecos libres">${v.works.map(w => `<i class="slot ${w}">${icon(WORK_ICON[w])}</i>`).join('')}${plan.map(o => `<i class="slot ${o.work} plan">${icon(WORK_ICON[o.work])}</i>`).join('')}${'<i class="slot"></i>'.repeat(free)}</span>`;
}
const gainText = g => [g.res > 0 && `${sd(g.res)} recursos`, g.money > 0 && `${sd(g.money)} dinero`, g.res < 0 && `${sd(g.res)} recursos`, g.cap > 0 && `${sd(g.cap)} industria`].filter(Boolean).join(', ') || 'Hoy no rendiría: falta materia prima';
/* Las tres obras posibles, con lo que darían aquí y lo que tardan en pagarse */
export function builder(u, pid) {
  const { s, me, orders } = u, plan = planned(u, pid)[0], v = s.provinces[pid];
  if (v.occupier) return '<p class="note">En tierra ocupada no se construye. Anexiónala primero.</p>';
  if (plan) return `<div class="made">${icon(WORK_ICON[plan.work])}<span><b>${WORK[plan.work].of(pid)}</b><small>Se levanta al terminar el turno</small></span>${btn('cancel', 'Cancelar', { data: { i: orders.indexOf(plan) } })}</div>`;
  if (!M.freeSlots(s, pid, orders)) return '<p class="note">No quedan huecos para obras.</p>';
  return `<div class="works">${M.WORKS.map(w => {
    const o = { t: 'construir', prov: pid, work: w }, k = M.workCost(s, me, w), g = M.workGain(s, me, pid, w), off = M.checkOrder(s, me, o, orders);
    const net = w === 'ext' ? g.res * s.market.price * B.market.sell : g.money + g.res * s.market.price * B.market.sell, pay = w !== 'pol' && net > 0 ? Math.ceil((k.money + k.res * s.market.price) / net) : 0;
    const focus = v.works.length && v.works.every(x => x === w) && M.freeSlots(s, pid, orders) === 1;
    return `<button class="work ${w}" data-act="order" data-o="${enc(o)}" ${off ? 'disabled' : ''}>${icon(WORK_ICON[w])}<span><b>${WORK[w].of(pid)}</b><strong>${gainText(g)}</strong><small>${off || [pay && `se paga en ${turns(pay)}`, focus && `especializa la provincia: +${Math.round((B.works.focus - 1) * 100)} %`, w === 'pol' && 'permite construir, invertir y reclutar más'].filter(Boolean).map((t, i) => (i ? t : up(t))).join('; ')}</small></span>${coins(k)}</button>`;
  }).join('')}</div>`;
}
export function worksSection(u, pid) {
  const mine = M.controller(u.s, pid) === u.me, v = u.s.provinces[pid];
  if (!mine) return v.works.length ? `<section><h3>Obras</h3>${slots(u, pid)}<p class="note">Pasan a ser tuyas si la conquistas. El asalto se lleva la última.</p></section>` : '';
  return `<section><h3>Obras ${slots(u, pid)}</h3>${builder(u, pid)}</section>`;
}

export function productionView(u) {
  const { s, me, orders } = u, r = M.economyReport(s, me), w = M.nationWorks(s, me), provs = M.controlled(s, me), count = k => provs.reduce((a, p) => a + s.provinces[p].works.filter(x => x === k).length, 0), cap = M.capacity(s, me), b = M.budget(s, me, orders);
  const card = (k, n, big, txt) => `<div class="${k}">${icon(WORK_ICON[k])}<b>${big}</b><span>${txt}</span><small>${n === 1 ? '1 obra' : `${n} obras`}</small></div>`;
  /* Primero donde hay hueco, y dentro de eso lo más rico */
  const list = [...provs].sort((x, y) => !!s.provinces[x].occupier - !!s.provinces[y].occupier || (M.freeSlots(s, y) > 0) - (M.freeSlots(s, x) > 0) || PROVINCES[y].eco + PROVINCES[y].res - PROVINCES[x].eco - PROVINCES[x].res || (x < y ? -1 : 1));
  const free = provs.filter(p => !s.provinces[p].occupier).reduce((a, p) => a + Math.max(0, M.freeSlots(s, p, orders)), 0), open = u.build && provs.includes(u.build) ? u.build : null;
  const lots = Math.min(B.market.limit, Math.floor(b.res)), mk = s.market, d = Math.round((mk.price - mk.last) * 100) / 100;
  const buy = (label, o, opt = {}) => btn('order', label, { data: { o: enc(o) }, off: M.checkOrder(s, me, o, orders), sub: costText(M.orderCost(s, me, o) || {}), ...opt }), sale = n => `+${nd(-M.orderCost(s, me, { t: 'vender', n }).money)} dinero`;
  return `<section><p class="lede">La tierra da recursos, las fábricas los convierten en dinero y los polígonos permiten hacer más cosas por turno.</p>
    <div class="chain">${card('ext', count('ext'), `${sd(r.land + r.dug)}`, 'recursos por turno')}${card('fab', count('fab'), `${sd(r.made)}`, `dinero${r.eaten ? `, usando ${nd(r.eaten)} recursos` : ''}`)}${card('pol', count('pol'), String(cap), 'industria por turno')}</div>
    ${r.run < 1 ? '<p class="alertline">Las fábricas trabajan a medias: falta materia prima. Construye explotaciones o compra recursos.</p>' : ''}</section>
  <section><h3>Tus provincias <em>${free ? `${free} ${free === 1 ? 'hueco libre' : 'huecos libres'}` : 'sin huecos libres'}</em></h3><p class="note">Una obra por provincia y turno. Cada una encarece un poco la siguiente.</p>
    <div class="sites">${list.map(p => `<article class="${p === open ? 'open' : ''}"><button data-act="site" data-p="${p}" aria-expanded="${p === open}"><span><b>${PROVINCES[p].name}</b><small>${up(PRODUCT[p].name)}</small></span>${slots(u, p)}</button>${p === open ? builder(u, p) : ''}</article>`).join('')}</div></section>
  <section><h3>Mercado de recursos</h3><p class="price"><b>${nf(mk.price, 2)}</b> por recurso <em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? `sube ${nf(d, 2)}` : d < 0 ? `baja ${nf(-d, 2)}` : 'estable'}</em></p><p class="note">Sube con las guerras y cuando todos compran. Baja cuando todos venden.</p>
    <div class="acts">${buy('Comprar 5', { t: 'comprar', n: 5 })}${buy('Vender 5', { t: 'vender', n: 5 }, { sub: sale(5), off: b.res < 5 ? 'No tienes tantos' : M.checkOrder(s, me, { t: 'vender', n: 5 }, orders) })}${lots > 5 ? buy(`Vender ${lots}`, { t: 'vender', n: lots }, { sub: sale(lots) }) : ''}</div></section>`;
}
