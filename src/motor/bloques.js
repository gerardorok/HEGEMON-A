/* Coaliciones y sanciones: quién está con quién y contra quién. Solo consulta el estado; las decisiones están en presion.js. */
import { listed, others, rel } from './estado.js';

/* Un país está como mucho en una coalición, y contra un país hay como mucho una */
export const blocOf = (s, c) => s.blocs.find(b => b.members.includes(c)) || null;
export const blocAgainst = (s, x) => s.blocs.find(b => b.target === x) || null;
export const mates = (s, a, b) => a !== b && !!blocOf(s, a)?.members.includes(b);
/* ¿Comparten coalición contra x? */
export const sworn = (s, a, b, x) => a !== b && s.blocs.some(k => k.target === x && k.members.includes(a) && k.members.includes(b));
export const joined = (s, c, x) => !!blocAgainst(s, x)?.members.includes(c);

/* Quién sanciona a x: por su cuenta o como miembro de una coalición contra él */
export const sanctions = (s, c, x) => !!rel(s, c, x).sanc[c] || joined(s, c, x);
export const sanctioners = (s, x) => listed(s, 'san' + x, () => { const k = blocAgainst(s, x)?.members; return others(x).filter(c => s.countries[c].alive && (rel(s, c, x).sanc[c] || k?.includes(c))); });
export const sanctioned = (s, c) => listed(s, 'imp' + c, () => { const k = blocOf(s, c)?.target; return others(c).filter(x => s.countries[x].alive && (rel(s, c, x).sanc[c] || k === x)); });
