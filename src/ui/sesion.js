/* Lo que comparten todos los paneles: la partida, quién juega, qué está abierto y tres preguntas al motor y a la IA. No toca la página, así que las pruebas pueden dibujar cualquier panel sin navegador. */
import * as M from '../motor/index.js';
import { evaluate } from '../ia/diplomatico.js';
import { decide } from '../ia/estratega.js';
import { governs } from './linea.js';
import { esc } from './piezas.js';

export const SEGMENTS = { gabinete: 'asuntos', cancilleria: 'vecinos', hegemonia: 'tabla', pais: 'trato', defensa: 'tropas' };
export function session() {
  const u = { s: null, me: 'COL', host: null, sel: null, country: null, tab: 'gabinete', open: false, back: null, build: null, draft: { kind: null, parts: {}, arms: {} }, allNews: false, lessons: true, tips: [], orders: [], dangers: [],
    seg: { ...SEGMENTS }, folds: new Set(), target: null, against: null, memo: {},
    room: null, say: '', to: '', mute: new Set(),                                      // solo en línea: la sala y lo que se está escribiendo
    /* Lo que contestaría una IA. Por otra persona no se puede hablar */
    opinion: (c, kind, terms) => !u.s.countries[c].ai ? { score: -1, factors: [], person: esc(governs(u.room, c)?.name ?? 'una persona') } : evaluate(u.s, c, { from: u.me, to: c, kind, terms }),
    /* Lo que una IA haría este turno si nada cambia. Solo lo enseña un informe vigente */
    plan: c => { if (u.host?.plans) return u.host.plans[c] ?? []; if (!u.s.countries[c].ai) return []; const s = M.clone(u.s); return M.reading(s, () => decide(s, c).orders); },
    /* Provincias desde las que pueden salir tropas hacia la seleccionada */
    sources(kind) {
      const { s, me, sel } = u, used = M.budget(s, me, u.orders).used, free = p => s.provinces[p].troops - (used[p] || 0);
      const list = kind === 'atacar' ? M.NEIGHBORS[sel].filter(n => M.controller(s, n.id) === me).map(n => ({ from: n.id, sea: n.sea })) : Object.keys(M.reach(s, me, sel, M.moveRange(M.preview(s, me, u.orders), me))).filter(p => p !== sel).map(p => ({ from: p }));
      return list.map(x => ({ ...x, free: free(x.from) })).filter(x => x.free > 0).sort((a, b) => b.free - a.free || (a.from < b.from ? -1 : 1));
    },
    resetDraft() {
      u.more = false; u.draft = { kind: null, parts: {}, arms: {} }; if (!u.sel) return;
      const mine = M.controller(u.s, u.sel) === u.me; u.draft.kind = mine ? 'mover' : 'atacar';
      if (!mine) { const src = u.sources('atacar'), landed = src.some(x => !x.sea); for (const x of src) u.draft.parts[x.from] = x.sea && landed ? 0 : Math.max(0, x.free - (x.from === M.CAPITAL[u.me] ? Math.ceil(x.free / 2) : 1)); }
    } };
  return u;
}
