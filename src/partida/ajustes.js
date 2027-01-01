/* Ajustes de partida guardados: la lista con nombre de cada quien y el código de texto para pasárselos a otra persona. */
import { clean } from '../datos/reglas.js';

const MARK = 'HG1.', MAX = 40, NAME = 28;
export const tidyName = t => String(t ?? '').replace(/[<>&"'`\s]+/g, ' ').trim().slice(0, NAME);
/* Código: el nombre y solo lo que cambia, en texto que aguanta un mensaje */
export const toCode = (name, setup) => MARK + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ n: tidyName(name), s: clean(setup) })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function fromCode(text) {
  const t = String(text ?? '').replace(/\s+/g, ''), at = t.indexOf(MARK); if (at < 0) return null;
  try { const x = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.slice(at + MARK.length).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); return x && typeof x.s === 'object' ? { name: tidyName(x.n) || 'Partida recibida', setup: clean(x.s) } : null; } catch { return null; }
}
/* La lista: el mismo nombre se sobrescribe, lo último va primero */
export const keep = (list, name, setup) => [{ name: tidyName(name), setup: clean(setup) }, ...list.filter(x => x.name !== tidyName(name))].slice(0, MAX);
export const drop = (list, name) => list.filter(x => x.name !== name);
/* Lo que haya en el almacenamiento puede venir de otra versión: se limpia al leerlo */
export const readList = raw => (Array.isArray(raw) ? raw.filter(x => x && tidyName(x.name)).map(x => ({ name: tidyName(x.name), setup: clean(x.setup) })) : []);
