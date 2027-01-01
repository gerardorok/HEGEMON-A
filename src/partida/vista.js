/* Lo que el servidor le manda a cada persona: la misma partida, sin lo que no le toca saber.
   De otra persona nunca salen sus órdenes, su caja, su investigación ni su objetivo secreto, salvo que un informe o La Pola lo cuenten, igual que en el juego en solitario.
   De la IA va lo justo para que el panel calcule qué contestaría a una propuesta. La clave con que se repartieron los secretos (config.sealed) se queda en el servidor. */
import * as M from '../motor/index.js';
import { decide } from '../ia/estratega.js';
import { reveals } from '../ia/postura.js';

const SAID = ['aliados', 'feria', 'padrino'];      // secretos que una IA deja ver al explicar sus respuestas
const secret = (x, open) => (open || x.done ? x : { id: 'reservado', done: x.done });

function other(s, me, c) {
  const st = s.countries[c], know = M.informed(s, me, c), out = { ...st, stats: {}, intel: {}, deals: [], curses: st.curses.map(k => ({ ...k, by: null })) };
  if (st.ai) {
    const m = st.ai.memory, plan = m.plan && { target: know || m.plan.target === me ? m.plan.target : null, since: 0 }, stance = m.stance && (reveals(s, me, c) ? m.stance : { id: m.stance.id, x: null });
    return { ...out, secret: secret(st.secret, know || SAID.includes(st.secret.id)), stats: know ? st.stats : {}, ai: { ...st.ai, memory: { ...(plan ? { plan } : {}), ...(stance ? { stance } : {}) } } };
  }
  if (know) return { ...out, stats: st.stats };
  /* Su caja no se sabe: se pone lo que ingresa, que sí es público, y las existencias justas para que esa cifra salga igual */
  const r = M.economyReport(s, c); return { ...out, secret: secret(st.secret, false), money: Math.round(r.gross), res: r.run < 1 ? st.res : Math.max(0, M.round1(r.eaten - r.land - r.dug + 0.2)), study: null };
}
export function viewFor(s, me) {
  return M.reading(s, () => {
    const { sealed, ...config } = s.config, countries = {}, relations = {}, mine = k => k.startsWith(me + '|') || k.endsWith('|' + me);
    for (const c in s.countries) countries[c] = c === me ? { ...s.countries[c], curses: s.countries[c].curses.map(k => ({ ...k, by: null })) } : other(s, me, c);
    for (const k in s.relations) relations[k] = mine(k) ? s.relations[k] : { ...s.relations[k], asked: {} };
    return {
      ...s, config, countries, relations, log: s.log.filter(e => !e.to || e.to.includes(me)), proposals: s.proposals.filter(p => p.from === me || p.to === me), calls: s.calls.filter(k => k.to === me || k.by === me),
      plots: s.plots.filter(p => [p.a, p.b].some(x => x === me || M.informed(s, me, x))), threats: s.threats.filter(t => t.from === me || t.to === me)
    };
  });
}
/* Lo que planean los países de los que se tiene informe. De una persona son las órdenes que lleva dadas hasta ahora */
export function plansFor(s, me, orders) {
  const out = {}; if (s.over || !s.countries[me].alive) return out;
  M.reading(s, () => { for (const c of M.others(me)) if (s.countries[c].alive && M.informed(s, me, c)) out[c] = s.countries[c].ai ? decide(s, c).orders : orders[c] ?? []; });
  return out;
}
