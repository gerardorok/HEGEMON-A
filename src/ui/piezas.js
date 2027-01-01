/* Piezas de interfaz que comparten todos los paneles. No saben nada de reglas. */
import { COUNTRIES } from '../datos/paises.js';
import { icon } from './iconos.js';

export const nf = (v, d = 0) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d).replace('.', ',');
export const nd = v => nf(v, Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1);          // un decimal solo si hace falta
export const sg = (v, d = 0) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d).replace('.', ',');
export const sd = v => sg(v, Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1);
export const pc = v => Math.round(100 * v) + ' %';
export const divs = n => `${n} ${n === 1 ? 'división' : 'divisiones'}`;
export const turns = n => `${n} ${n === 1 ? 'turno' : 'turnos'}`;
export const listOf = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l.at(-1));
export const low = t => t[0].toLowerCase() + t.slice(1);
/* Todo lo que escribe una persona (nombres, mensajes) pasa por aquí antes de pintarse */
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const enc = o => encodeURIComponent(JSON.stringify(o));
/* Bandera: el dibujo llega por CSS (ver app.js). Siempre va junto al nombre del país o dentro de un botón que lo dice */
export const flag = (c, cls = '') => `<i class="fl f-${c} ${cls}"></i>`;
export const pips = (n, max) => `<span class="pips" aria-label="${n} de ${max}">${Array.from({ length: max }, (_, i) => `<b class="${i < n ? 'on' : ''}"></b>`).join('')}</span>`;
export const btn = (act, label, { cls = '', data = {}, off = null, sub = '', confirm = '' } = {}) =>
  `<button class="b ${cls}" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${v}"`).join(' ')} ${off ? `disabled title="${off}"` : ''} ${confirm ? `data-confirm="${confirm}"` : ''}><span>${label}</span>${off || sub ? `<small>${off || sub}</small>` : ''}</button>`;
export const row = (k, v, cls = '') => `<div class="row ${cls}"><span>${k}</span><b>${v}</b></div>`;
export const costText = k => [k.money > 0 && `${nd(k.money)} dinero`, k.res > 0 && `${nd(k.res)} ${k.res === 1 ? 'recurso' : 'recursos'}`, k.cap > 0 && `${k.cap} industria`].filter(Boolean).join(' · ');
/* Coste con iconos, para botones estrechos */
export const coins = k => `<span class="coins">${[['money', 'dinero', 'dinero'], ['res', 'recursos', 'recursos'], ['cap', 'industria', 'industria']].filter(([f]) => k[f] > 0).map(([f, i, t]) => `<i title="${t}">${icon(i)}${nd(k[f])}</i>`).join('')}</span>`;
export const bar = (pct, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>`;
/* Secciones dentro de un panel */
export const seg = (u, view, list) => `<nav class="seg" role="tablist">${list.map(([k, t, n]) => `<button role="tab" data-act="seg" data-view="${view}" data-k="${k}" class="${u.seg[view] === k ? 'on' : ''}" aria-selected="${u.seg[view] === k}">${t}${n ? `<em>${n}</em>` : ''}</button>`).join('')}</nav>`;
/* Detalle que se abre al tocarlo y sigue abierto aunque el panel se repinte */
export const fold = (u, key, title, body) => { const open = u.folds.has(key); return `<div class="fold"><button data-act="fold" data-k="${key}" aria-expanded="${open}">${title}</button>${open ? body : ''}</div>`; };
/* Lista de efectos con su signo: verde lo que ayuda, rojo lo que cuesta */
export const effects = list => `<ul class="fx">${list.map(x => `<li class="${x.good ? 'ok' : 'bad'}">${x.text}</li>`).join('')}</ul>`;
/* De otra persona no se sabe lo que dirá: se pregunta */
export const moodOf = o => (o.person ? [`Lo decide ${o.person}`, 'mid'] : mood(o.score));
export const mood = v => (v >= 0 ? ['Aceptaría', 'ok'] : v > -10 ? ['Le falta poco', 'mid'] : ['Diría que no', 'no']);

/* Color de cada ministerio. Provincia y país usan el color con que se ven en el mapa */
export const WALL = { gabinete: '#5a2a66', produccion: '#e8743b', hacienda: '#f6bd27', desarrollo: '#2f55c8', defensa: '#c9302c', cancilleria: '#0a7d7a', hegemonia: '#d81b74', ordenes: '#5a2a66', sala: '#5a2a66' };
const lum = h => { const f = i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(1) + 0.7152 * f(3) + 0.0722 * f(5); };
/* Texto claro u oscuro: el que más contraste tenga */
export const inkOn = h => (1.05 / (lum(h) + 0.05) > (lum(h) + 0.05) / (lum('#2b1a33') + 0.05) ? '#ffffff' : '#2b1a33');
export const wallOf = c => COUNTRIES[c].color;
export { icon };
