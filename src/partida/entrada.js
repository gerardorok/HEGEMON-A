/* Aduana: lo que llega por la red no es de fiar. Aquí se comprueba la forma de cada orden y de cada mando; si se pueden dar, lo decide el motor.
   Solo pasan los campos de la lista, con el tipo que toca: lo demás se tira. */
import { B } from '../datos/balance.js';
import { COUNTRIES } from '../datos/paises.js';
import { PROVINCES } from '../datos/provincias.js';
import { MERCS } from '../datos/mercenarios.js';

const own = o => v => typeof v === 'string' && Object.hasOwn(o, v), among = (...l) => v => l.includes(v), word = v => typeof v === 'string' && /^[\w-]{1,24}$/.test(v) && !(v in Object.prototype);
const land = own(COUNTRIES), prov = own(PROVINCES), count = v => Number.isInteger(v) && v > 0 && v < 1e4, id = v => Number.isInteger(v) && v >= 0, bool = v => typeof v === 'boolean', arm = among('air', 'navy');
const maybe = f => Object.assign(v => v === undefined || v === null || f(v), { free: true });

const ORDERS = {
  guerra: { target: land }, romper: { target: land, kind: among('alianza', 'pacto', 'comercio') }, sancionar: { target: land }, levantar: { target: land }, salir: {},
  invertir: { area: among(...B.areas) }, investigar: { id: word }, negocio: { id: word }, comprar: { n: count }, vender: { n: count },
  reclutar: { prov, n: count }, movilizar: { prov, n: count }, resistir: { prov }, fortificar: { prov }, construir: { prov, work: among('ext', 'fab', 'pol') }, anexionar: { prov },
  mover: { from: prov, to: prov, n: count }, atacar: { from: prov, to: prov, n: count }, equipar: { arm, n: count }, apoyo: { arm, to: prov, n: count }, bombardeo: { arm, to: prov, n: count }, bloqueo: { arm, target: land, n: count },
  habilidad: { target: maybe(land) }, contratar: { id: own(MERCS), target: land }, espiar: { op: word, target: land }, votar: { v: among(1, -1), push: maybe(bool) }
};
/* «by» (quién media en una paz) no está: eso solo lo escribe el servidor */
const TERMS = { winner: maybe(land), mode: maybe(among('todo', 'tributo')), against: maybe(land), prov: maybe(prov), want: maybe(word), bloc: maybe(id) };
const KINDS = ['alianza', 'pacto', 'comercio', 'paz', 'dinero', 'recursos', 'tropas', 'guerra', 'prestamo', 'credito', 'secreto', 'ultimatum', 'coalicion'];
const COMMANDS = {
  proponer: { to: land, kind: among(...KINDS) }, responder: { id, accept: bool }, ayuda: { to: land, what: maybe(among('dinero', 'recursos', 'tropas')), prov: maybe(prov) },
  coalicion: { target: land }, unirse: { id }, mediar: { a: land, b: land }
};
function shape(x, rules, out = {}) {
  for (const k in rules) { const v = x?.[k]; if (!rules[k](v)) return null; if (v !== undefined && v !== null) out[k] = v; }
  return out;
}
const typed = (x, list) => x && typeof x === 'object' && typeof x.t === 'string' && Object.hasOwn(list, x.t) ? shape(x, list[x.t], { t: x.t }) : null;

export const MAX_ORDERS = 250;
/* Lista de órdenes: las que no tienen forma de orden se descartan */
export const readOrders = list => (Array.isArray(list) ? list.slice(0, MAX_ORDERS).map(o => typed(o, ORDERS)).filter(Boolean) : []);
export function readCommand(x) {
  const c = typed(x, COMMANDS); if (c?.t !== 'proponer') return c;
  const terms = shape(x.terms && typeof x.terms === 'object' ? x.terms : {}, TERMS); if (!terms) return null;
  if (c.kind === 'paz') terms.winner ??= null; return { ...c, terms };
}
export const ORDER_KINDS = Object.keys(ORDERS);
/* Texto de una persona: sin caracteres de control y corto. Al pintarlo, además, se escapa */
export const tidyText = (t, max) => String(t ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).replace(/[\ud800-\udbff]$/, '');
