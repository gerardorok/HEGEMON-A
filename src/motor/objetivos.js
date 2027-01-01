/* Objetivos y victoria. Todo se recalcula desde el estado: los puntos se ganan y se pierden. */
import { B } from '../datos/balance.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { HOME, HOME_ECO, CAPITAL, controlled, controller, aliveIds, allies, rel, emit, once, clone, reading } from './estado.js';
import { rule } from '../datos/reglas.js';
import { bond, byLand, domination, economyReport, goalOf, lead as near, mapShare } from './economia.js';
import { mightOf } from './militar.js';
import { mercsGuard } from './mercenarios.js';

const O = B.objectives;
const tier = (v, o) => o.tiers.reduce((n, t, i) => (v >= t - 1e-9 ? i + 1 : n), 0);

/* Tecnología e influencia se miden contra la media continental: si todos corren hacia lo mismo, deja de puntuar */
const mean = (s, f) => { const l = aliveIds(s); return l.reduce((a, c) => a + f(s.countries[c]), 0) / l.length; };

/* Saber de un país: su nivel de tecnología y medio punto por cada avance terminado */
export const knowledge = x => x.dev.tec + x.techs.length * O.vanguardia.tech;

/* Medida de cada objetivo público para un país */
export const METRICS = {
  crecimiento: (s, c) => economyReport(s, c).gross / (s.countries[c].baseIncome || 1),
  vanguardia: (s, c) => knowledge(s.countries[c]) - mean(s, knowledge),
  expansion: (s, c) => controlled(s, c).filter(p => PROVINCES[p].origin !== c).reduce((a, p) => a + PROVINCES[p].eco * (s.provinces[p].occupier ? O.expansion.occupied : 1), 0) / HOME_ECO[c],
  llaves: (s, c) => controlled(s, c).filter(p => KEYS[p] && PROVINCES[p].origin !== c).length,
  influencia: (s, c) => (s.countries[c].influence + O.influencia.pad) / (mean(s, x => x.influence) + O.influencia.pad),
  coalicion: (s, c) => allies(s, c).filter(x => s.turn - rel(s, c, x).since >= O.coalicion.minTurns && bond(s, c, x) >= O.coalicion.level).length
};
const LEAD = {
  ingresos: (s, c) => economyReport(s, c).gross,
  ejercito: (s, c) => mightOf(s, c),
  tecnologia: (s, c) => knowledge(s.countries[c]),
  influencia: (s, c) => s.countries[c].influence
};

/* Primer puesto mundial en cada liderazgo; si hay empate, queda vacante */
export const leaders = s => once(s, 'lead', () => findLeaders(s));
function findLeaders(s) {
  const out = {};
  for (const k in LEAD) {
    let best = null, top = 0, tie = false;
    for (const c of aliveIds(s)) { const v = LEAD[k](s, c); if (v > top + 1e-9) { top = v; best = c; tie = false; } else if (Math.abs(v - top) < 1e-9) tie = true; }
    out[k] = { id: tie ? null : best, value: top };
  }
  return out;
}

export const scoreOf = (s, c) => once(s, 'score' + c, () => score(s, c, leaders(s)));
function score(s, c, lead) {
  const parts = [];
  if (!s.countries[c].alive) return { total: 0, parts };
  /* Si gana quien controle parte del continente, los puntos son ese porcentaje */
  if (byLand(s)) { const v = mapShare(s, c); return { total: Math.round(v * 100), parts: [{ k: 'tierra', v, pts: Math.round(v * 100) }] }; }
  for (const k of rule(s, 'goals')) {
    const v = METRICS[k](s, c), t = tier(v, O[k]);
    parts.push({ k, v, tier: t, next: O[k].tiers[t] ?? null, pts: t ? O[k].pts[t - 1] : 0 });
  }
  if (rule(s, 'firsts')) for (const k in lead) if (lead[k].id === c) parts.push({ k: 'lider_' + k, v: lead[k].value, pts: B.leaders[k] });
  const x = s.countries[c].secret; if (x?.done > 0) parts.push({ k: 'secreto', v: x.done, pts: B.secret });
  const lost = HOME[c].filter(p => controller(s, p) !== c).length;
  if (lost) parts.push({ k: 'perdidas', v: lost, pts: -lost * B.lost.province - (controller(s, CAPITAL[c]) !== c ? B.lost.capital : 0) });
  return { total: Math.max(0, parts.reduce((a, p) => a + p.pts, 0)), parts };
}
export function allScores(s) {
  const lead = leaders(s);
  return Object.fromEntries(aliveIds(s).map(c => [c, once(s, 'score' + c, () => score(s, c, lead)).total]));
}
/* Clasificación con desempates fijos: PH, ingresos, provincias, identificador. En una partida sin meta mandan las provincias */
export function ranking(s) {
  const sc = allScores(s);
  return aliveIds(s).map(c => ({ c, ph: sc[c], income: economyReport(s, c).gross, provs: controlled(s, c).length }))
    .sort((a, b) => (s.endless ? b.provs - a.provs : 0) || b.ph - a.ph || b.income - a.income || b.provs - a.provs || (a.c < b.c ? -1 : 1));
}

/* Países que ya están en la meta, con los turnos que les faltan para ganar (contando el que se está jugando) */
export const claimants = s => Object.keys(s.claims).map(c => ({ c, left: rule(s, 'hold') - (s.turn - 1 - s.claims[c]) })).sort((a, b) => a.left - b.left || (a.c < b.c ? -1 : 1));

export function checkVictory(s) {
  const table = reading(s, () => ranking(s)), top = table[0];
  s.scores[s.turn] = Object.fromEntries(table.map(r => [r.c, r.ph]));
  /* Con victoria compartida ganan también los aliados de siempre, no los del último turno */
  const end = (winner, how) => {
    const mates = rule(s, 'shared') && !s.endless && how !== 'derrota' ? allies(s, winner).filter(c => s.turn - rel(s, winner, c).since >= B.shared) : [];
    s.over = { winner, how, turn: s.turn, ...(mates.length ? { with: mates } : {}) }; emit(s, 'final', 'critica', 3, { who: [winner, ...mates], how });
  };
  if (table.length === 1) return end(top.c, 'ultimo');
  const humans = s.config.humans, gone = humans.length && humans.every(h => !s.countries[h].alive);
  /* El límite de turnos solo cierra la partida que se pactó, no lo que se juegue de más */
  const pact = !s.endless || s.endless.how === 'conquista', late = pact && rule(s, 'limit') && s.turn >= rule(s, 'limit');
  if (s.endless) return gone ? end(top.c, 'derrota') : late ? end(top.c, 'tiempo') : undefined;
  const part = domination(s), dom = part && aliveIds(s).find(c => mapShare(s, c) >= part);
  if (dom) return end(dom, 'dominacion');
  /* Cada país que llega a la meta lleva su propia cuenta: que otro lo adelante no se la reinicia */
  const goal = goalOf(s), above = table.filter(r => r.ph >= goalOf(s, r.c));
  const done = above.find(r => s.turn - s.claims[r.c] >= rule(s, 'hold'));
  if (done) return end(done.c, 'hegemonia');
  if (gone) return end(top.c, 'derrota');
  if (late) return end([...table].sort((a, b) => near(s, b.c, b.ph) - near(s, a.c, a.ph) || table.indexOf(a) - table.indexOf(b))[0].c, 'tiempo');
  for (const c of Object.keys(s.claims)) if (!above.some(r => r.c === c)) { delete s.claims[c]; emit(s, 'aspirante_cae', 'critica', 2, { who: [c] }); }
  for (const r of above) if (!(r.c in s.claims)) { s.claims[r.c] = s.turn; emit(s, 'aspirante', 'critica', 3, { who: [r.c], ph: r.ph, land: byLand(s), hold: rule(s, 'hold') }); }
  if (goal > goalOf({ ...s, turn: s.turn + 1 }) && s.turn === rule(s, 'fall')) emit(s, 'meta_baja', 'critica', 2, {});
}

/* ───────── Seguir jugando cuando alguien gana ───────── Da igual quién haya ganado: mientras la persona conserve su país, puede seguir.
   Ya no hay meta de puntos ni dominio del mapa: acaba si un país se queda solo en el continente, si la persona desaparece o cuando ella quiera cerrarla */
export const canGoOn = (s, c) => !!s.over && !['derrota', 'ultimo'].includes(s.over.how) && !!s.countries[c]?.alive;
export function goOn(state) {
  const s = clone(state); if (!s.endless || s.endless.how === 'conquista') s.endless = { since: s.over.turn, how: s.over.how, winner: s.over.winner };
  s.turn = s.over.turn + 1; if (s.over.how !== 'retiro') emit(s, 'sigue', 'critica', 3, { who: [s.over.winner] }); s.over = null; s.claims = {}; mercsGuard(s); return s;
}
export const canRetire = s => !!s.endless && !s.over;
export function retire(state, c) { const s = clone(state); s.over = { winner: c, how: 'retiro', turn: s.turn - 1 }; return s; }
