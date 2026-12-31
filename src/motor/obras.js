/* Obras: cada provincia propia tiene huecos donde levantar explotaciones, fábricas o polígonos.
   Explotación = más recursos · Fábrica = convierte recursos en dinero · Polígono = más capacidad industrial.
   Rinden cada turno, se dañan en los asaltos y pasan a manos de quien conquista la provincia. */
import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import { HOME, controlled, controller, isDisputed, legalStatus } from './estado.js';

const W = B.works;
export const WORKS = ['ext', 'fab', 'pol'];
export const slotsOf = pid => W.slots + (PROVINCES[pid].tags.includes('capital') ? W.capital : 0);
export const freeSlots = (s, pid, orders = []) => slotsOf(pid) - s.provinces[pid].works.length - orders.filter(o => o.t === 'construir' && o.prov === pid).length;
/* Con todos los huecos dedicados a lo mismo, la provincia se especializa y rinde más */
export const focused = (pid, works) => works.length === slotsOf(pid) && works.every(w => w === works[0]);

/* Lo que da una obra en una provincia en tierra propia, antes de los multiplicadores del país */
export const workBase = (pid, type) => { const k = W[type], p = PROVINCES[pid]; return k.base + k.per * (type === 'ext' ? p.res : type === 'fab' ? p.eco : p.ind); };
/* Suma por tipo de todo lo construido en una provincia, según quién la controla y en qué situación está */
export function worksOf(s, pid, works = s.provinces[pid].works) {
  const out = { ext: 0, fab: 0, pol: 0, eats: 0 }; if (!works.length) return out;
  const k = B.yields[legalStatus(s, pid)] * (isDisputed(s, pid) ? B.disputed : 1) * (focused(pid, works) ? W.focus : 1);
  for (const w of works) { out[w] += workBase(pid, w) * k; if (w === 'fab') out.eats += W.fab.eats * k; }
  return out;
}
export function nationWorks(s, c) {
  const out = { ext: 0, fab: 0, pol: 0, eats: 0 };
  for (const p of controlled(s, c)) if (s.provinces[p].works.length) { const w = worksOf(s, p); for (const k in out) out[k] += w[k]; }
  return out;
}
export const worksCount = (s, c) => controlled(s, c).reduce((a, p) => a + s.provinces[p].works.length, 0);

/* Cada obra encarece la siguiente: el país se va llenando y los buenos terrenos se acaban */
export function workCost(s, c, type) {
  const k = W[type], crowd = 1 + W.crowd * worksCount(s, c) / HOME[c].length;
  return { money: Math.round(k.money * crowd), res: k.res, cap: k.cap };
}
export function workCheck(s, c, pid, type, orders = []) {
  if (!WORKS.includes(type) || !s.provinces[pid]) return 'Obra desconocida.';
  if (controller(s, pid) !== c) return 'No controlas esa provincia.';
  if (s.provinces[pid].occupier) return 'Primero hay que anexionarla.';
  if (freeSlots(s, pid, orders) < 1) return 'No quedan huecos para obras.';
  if (orders.some(o => o.t === 'construir' && o.prov === pid)) return 'Una obra por provincia y turno.';
  return null;
}
export const build = (s, pid, type) => { s.provinces[pid].works.push(type); };
/* Los asaltos y las bombas se llevan por delante la obra más reciente */
export const wreck = (s, pid) => s.provinces[pid].works.pop() || null;
