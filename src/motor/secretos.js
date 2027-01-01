/* Objetivos secretos: uno por país, repartido antes de empezar. Al cumplirlo queda ganado para siempre y se hace público. */
import { B } from '../datos/balance.js';
import { secretsOn } from '../datos/reglas.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { COUNTRIES, COUNTRY_IDS } from '../datos/paises.js';
import { HOME, HOME_ECO, NEIGHBORS, TOUCH, aliveIds, allied, allies, armyOf, controlled, controller, emit, enemies, keyed, others, rel, sizeOf } from './estado.js';
import { bond, economyReport, tradePartners } from './economia.js';

const ports = (s, c) => controlled(s, c).filter(p => PROVINCES[p].tags.includes('puerto')).length;
const near = (s, c, f) => Math.max(1, ...TOUCH[c].filter(x => s.countries[x].alive).map(f));
const homePorts = c => HOME[c].filter(p => PROVINCES[p].tags.includes('puerto')).length;
/* give = parámetros para un país, o null si a ese país no le encaja · done = [lo que lleva, lo que hace falta] */
export const SECRET_RULES = {
  rival: { give: c => { const t = [...COUNTRIES[c].rivals, ...COUNTRY_IDS.filter(x => COUNTRIES[x].rivals.includes(c))].filter(x => TOUCH[c].includes(x))[0]; return t ? { t, n: HOME[t].length > 6 ? 3 : 2 } : null; }, done: (s, c, x) => [HOME[x.t].filter(p => controller(s, p) !== x.t).length, x.n] },
  llave: { give: c => { const p = [...new Set(HOME[c].flatMap(a => NEIGHBORS[a].flatMap(n => [n.id, ...NEIGHBORS[n.id].map(m => m.id)])))].filter(k => KEYS[k] && PROVINCES[k].origin !== c).sort()[0]; return p ? { p } : null; }, done: (s, c, x) => { const o = controller(s, x.p); return [o === c || (allied(s, c, o) && bond(s, c, o) >= 4) ? 1 : 0, 1]; } },
  puertos: { give: c => (homePorts(c) >= 1 ? { n: homePorts(c) + 1 } : null), done: (s, c, x) => [ports(s, c), x.n] },
  aliados: { give: () => ({ n: 4 }), done: (s, c, x) => [allies(s, c).filter(y => s.turn - rel(s, c, y).since >= 6).length, x.n] },
  cuartel: { give: c => (TOUCH[c].length ? { n: 3 } : null), done: (s, c, x) => [s.countries[c].stats.calm, x.n] },
  barrio: { give: c => { const top = Math.max(0, ...TOUCH[c].map(x => HOME_ECO[x])) / HOME_ECO[c]; return top > 0.95 && top < 1.7 ? {} : null; }, done: (s, c) => [economyReport(s, c).gross, near(s, c, x => economyReport(s, x).gross) + 0.1] },
  aislar: { give: c => { const t = COUNTRIES[c].rivals[0]; return t ? { t } : null; }, done: (s, c, x) => [s.turn > 8 && allies(s, x.t).length < 3 ? 1 : 0, 1] },
  sombras: { give: () => ({ n: 7 }), done: (s, c, x) => [s.countries[c].stats.clean, x.n] },
  sabio: { give: () => ({ n: 6 }), done: (s, c, x) => [s.countries[c].techs.length, x.n] },
  negocios: { give: () => ({ n: 14 }), done: (s, c, x) => [s.countries[c].stats.deals, x.n] },
  feria: { give: () => ({ n: 9 }), done: (s, c, x) => [tradePartners(s, c).length, x.n] },
  siesta: { give: c => (TOUCH[c].length > 1 ? { n: 12 } : null), done: (s, c, x) => [s.countries[c].stats.peace, x.n] },
  padrino: { give: () => ({ n: 6 }), done: (s, c, x) => [s.countries[c].stats.aid, x.n] },
  colchon: { give: c => ({ n: Math.round(130 * sizeOf(c) / 5) * 5 }), done: (s, c, x) => [Math.floor(s.countries[c].money), x.n] },
  cielo: { give: c => (TOUCH[c].length ? {} : null), done: (s, c) => [s.turn > 5 ? s.countries[c].air : 0, near(s, c, x => s.countries[x].air) + 3] },
  muralla: { give: c => ({ n: Math.min(4, HOME[c].length) }), done: (s, c, x) => [controlled(s, c).filter(p => s.provinces[p].fort >= B.fort.max).length, x.n] }
};
const IDS = Object.keys(SECRET_RULES);

/* sealed: clave que el servidor se guarda en las partidas en línea. Con la otra, cualquiera podría repetir el reparto en su casa.
   Reparto: cada país recorre la lista desde un punto propio y se queda con el primero que le encaja y que tiene menos gente */
export function dealSecrets(s) {
  const used = {};
  for (const c of COUNTRY_IDS) {
    const at = keyed(`${c}/${s.config.sealed ?? s.config.seed}/${s.config.variant}`) % IDS.length, list = IDS.map((_, i) => IDS[(at + i * 5) % IDS.length]);
    const fit = list.map(id => ({ id, x: SECRET_RULES[id].give(c) })).filter(o => o.x).sort((a, b) => (used[a.id] || 0) - (used[b.id] || 0));
    s.countries[c].secret = { id: fit[0].id, ...fit[0].x, done: secretsOn(s) ? null : -1 }; used[fit[0].id] = (used[fit[0].id] || 0) + 1;
  }
}
export const secretProgress = (s, c) => { const x = s.countries[c].secret; return x.done ? null : SECRET_RULES[x.id].done(s, c, x); };
export function secretsTick(s) {
  for (const c of aliveIds(s)) {
    const st = s.countries[c], quiet = !enemies(s, c).length;
    st.stats.peace = quiet ? st.stats.peace + 1 : 0;
    st.stats.calm = quiet && armyOf(s, c) > near(s, c, x => armyOf(s, x)) ? st.stats.calm + 1 : 0;
    if (st.secret.done) continue;
    const [v, n] = secretProgress(s, c);
    if (v >= n) { st.secret.done = s.turn; emit(s, 'secreto', 'critica', 2, { who: [c], secret: { ...st.secret } }); }
  }
}
