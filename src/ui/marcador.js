/* Lo que siempre está a la vista: caja, carrera hacia la meta, calle de ministerios y siguiente asunto. */
import { PROVINCES } from '../datos/provincias.js';
import { N } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { flag, icon, nf, sg } from './piezas.js';
import { advice, matters } from './gabinete.js';
import { reach, trend } from './hegemonia.js';

export function topBar(u) {
  const { s, me } = u, b = M.budget(s, me, u.orders), r = M.economyReport(s, me), cap = M.capacity(s, me);
  const st = (tab, i, name, v, extra, bad) => `<button class="st" data-act="tab" data-tab="${tab}" aria-label="${name}">${icon(i)}<b>${v}</b><small class="${bad ? 'bad' : ''}">${extra}</small></button>`;
  return `<button class="nation ${u.tab === 'nacion' ? 'on' : ''}" data-act="tab" data-tab="nacion" aria-label="Mi país: ${N(me)}">${flag(me, 'xl')}<span><b>${N(me)}</b><small>Turno ${s.turn}</small></span></button>
  ${st('hacienda', 'dinero', `Dinero: ${nf(b.money)}, ${sg(r.net)} por turno`, nf(b.money), sg(r.net), r.net < 0)}${st('produccion', 'recursos', `Recursos: ${nf(b.res)}, ${sg(r.res)} por turno`, nf(b.res), sg(r.res), r.res < 0)}${st('produccion', 'industria', `Industria libre: ${b.cap} de ${cap}`, b.cap, `de ${cap}`, b.cap < 1)}`;
}

/* Carrera hacia la meta: cada bandera, en el punto que le falta para ganar. Los de cabeza y tú; el resto, en la clasificación */
export function race(u, width) {
  const { s, me } = u, table = M.ranking(s).map((r, i) => { const x = reach(s, r); return { ...r, i, ...x, k: Math.min(1, x.k) }; }), w = Math.max(200, width - 74), size = 34;
  const n = Math.max(3, Math.min(8, Math.floor(w / 74))), show = [...table].sort((a, b) => b.k - a.k || a.i - b.i).slice(0, n); if (!show.some(r => r.c === me)) { const mine = table.find(r => r.c === me); if (mine) show.push(mine); }
  /* Sin pisarse: se separan lo justo, sin cambiar el orden */
  const line = show.sort((a, b) => a.k - b.k || b.i - a.i).map(r => ({ ...r, x: r.k * w }));
  for (let i = 1; i < line.length; i++) line[i].x = Math.max(line[i].x, line[i - 1].x + size + 2);
  let edge = w; for (let i = line.length - 1; i >= 0; i--) { line[i].x = Math.min(line[i].x, edge); edge = line[i].x - size - 2; }
  const mine = table.find(r => r.c === me), at = r => `${r.i + 1}.º ${N(r.c)}, ${r.n} de ${r.of} ${r.unit}`, d = c => trend(s, c);
  return `<button class="lane" data-act="open" data-view="hegemonia" data-k="tabla" aria-label="Clasificación. ${mine ? `Vas ${mine.i + 1}.º con ${mine.n} ${mine.unit}` : ''}"><i class="road"></i><i class="end">${icon('meta')}</i></button>${line.map(r => `<button class="run ${r.c === me ? 'me' : ''} ${r.k >= 1 ? 'top' : ''} ${M.atWar(s, me, r.c) ? 'war' : M.allied(s, me, r.c) ? 'ok' : ''}" style="left:${(r.x + 4).toFixed(1)}px" data-act="${r.c === me ? 'open' : 'country'}" ${r.c === me ? 'data-view="hegemonia" data-k="puntos"' : `data-c="${r.c}"`} aria-label="${at(r)}" title="${at(r)}">${flag(r.c)}<b class="${d(r.c) > 0 ? 'up' : d(r.c) < 0 ? 'down' : ''}">${r.n}</b></button>`).join('')}`;
}

/* Calle de ministerios. El número avisa de lo que espera dentro */
export const HOUSES = [['gabinete', 'Gabinete', 'ordenes'], ['produccion', 'Producción', 'fabrica'], ['hacienda', 'Hacienda', 'dinero'], ['desarrollo', 'Desarrollo', 'ciencia'], ['defensa', 'Defensa', 'escudo'], ['cancilleria', 'Cancillería', 'tratado']];
export function street(u) {
  const { s, me } = u, n = { gabinete: matters(u).length + advice(u).length, defensa: u.dangers.length, cancilleria: s.proposals.filter(p => p.to === me).length + (s.summit && !s.over && s.countries[me].alive && !u.orders.some(o => o.t === 'votar') ? 1 : 0) };
  return HOUSES.map(([k, name, i]) => `<button class="house ${k} ${u.tab === k && u.open ? 'on' : ''}" data-act="tab" data-tab="${k}" aria-pressed="${u.tab === k && u.open}"><span class="wall">${icon(i)}${n[k] ? `<em class="${k === 'defensa' ? 'hot' : ''}">${n[k]}</em>` : ''}</span><span class="name">${name}</span></button>`).join('');
}
/* Junto a «Terminar turno»: lo primero que conviene mirar */
export function nextMatter(u) {
  const m = matters(u).find(m => !(m.k === 'peligro' && u.open && u.tab === 'provincia' && u.sel === m.go.p)), tips = advice(u).length;
  if (m && (m.hot || !(u.open && u.tab === 'gabinete' && u.seg.gabinete === 'asuntos'))) return { hot: m.hot, data: m.go ?? { act: 'open', view: 'gabinete', k: 'asuntos' }, html: `${m.flag ? flag(m.flag, 'l') : icon(m.icon)}<span><b>${m.title}</b><small>${m.k === 'peligro' ? m.tag === 'A salvo' ? 'Verla' : `${m.tag} de conservarla` : matters(u).length > 1 ? `y ${matters(u).length - 1} más` : 'Decidir'}</small></span>` };
  if (tips && !(u.open && u.tab === 'gabinete' && u.seg.gabinete === 'asuntos')) return { data: { act: 'open', view: 'gabinete', k: 'asuntos' }, html: `${icon('ordenes')}<span><b>${tips === 1 ? 'Un consejo' : `${tips} consejos`} de tus ministros</b><small>Verlos</small></span>` };
  const k = u.orders.length; return { data: { act: 'open', view: 'gabinete', k: 'ordenes' }, html: `${icon('ordenes')}<span><b>${k ? `${k} ${k === 1 ? 'orden dada' : 'órdenes dadas'}` : 'Sin órdenes'}</b><small>${k ? 'Revisarlas' : 'Aún no decides nada'}</small></span>` };
}
