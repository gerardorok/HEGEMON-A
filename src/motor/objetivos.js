/* Objetivos y victoria. Todo se recalcula desde el estado: los puntos se ganan y se pierden. */
import { B } from '../datos/balance.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { HOME, HOME_ECO, CAPITAL, controlled, controller, aliveIds, allies, rel, emit, once, clone, reading } from './estado.js';
import { bond, economyReport, goalOf, mapShare } from './economia.js';
import { mightOf } from './militar.js';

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
  for (const k in O) {
    const v = METRICS[k](s, c), t = tier(v, O[k]);
    parts.push({ k, v, tier: t, next: O[k].tiers[t] ?? null, pts: t ? O[k].pts[t - 1] : 0 });
  }
  for (const k in lead) if (lead[k].id === c) parts.push({ k: 'lider_' + k, v: lead[k].value, pts: B.leaders[k] });
  const x = s.countries[c].secret; if (x?.done) parts.push({ k: 'secreto', v: x.done, pts: B.secret });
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
export const claimants = s => Object.keys(s.claims).map(c => ({ c, left: B.hold - (s.turn - 1 - s.claims[c]) })).sort((a, b) => a.left - b.left || (a.c < b.c ? -1 : 1));

export function checkVictory(s) {
  const table = reading(s, () => ranking(s)), top = table[0];
  s.scores[s.turn] = Object.fromEntries(table.map(r => [r.c, r.ph]));
  const end = (winner, how) => { s.over = { winner, how, turn: s.turn }; emit(s, 'final', 'critica', 3, { who: [winner], how }); };
  if (table.length === 1) return end(top.c, 'ultimo');
  const humans = s.config.humans, gone = humans.length && humans.every(h => !s.countries[h].alive);
  if (s.endless) return gone ? end(top.c, 'derrota') : undefined;
  const dom = aliveIds(s).find(c => mapShare(s, c) >= B.domination);
  if (dom) return end(dom, 'dominacion');
  /* Cada país que llega a la meta lleva su propia cuenta: que otro lo adelante no se la reinicia */
  const goal = goalOf(s), above = table.filter(r => r.ph >= goalOf(s, r.c));
  const done = above.find(r => s.turn - s.claims[r.c] >= B.hold);
  if (done) return end(done.c, 'hegemonia');
  for (const c of Object.keys(s.claims)) if (!above.some(r => r.c === c)) { delete s.claims[c]; emit(s, 'aspirante_cae', 'critica', 2, { who: [c] }); }
  for (const r of above) if (!(r.c in s.claims)) { s.claims[r.c] = s.turn; emit(s, 'aspirante', 'critica', 3, { who: [r.c], ph: r.ph }); }
  if (goal > goalOf({ ...s, turn: s.turn + 1 }) && s.turn === B.fall.from) emit(s, 'meta_baja', 'critica', 2, {});
  if (gone) return end(top.c, 'derrota');
}

/* ───────── Seguir jugando después de ganar ─────────
   Ya no hay meta de puntos ni dominio del mapa: acaba si un país se queda solo en el continente, si la persona desaparece o cuando ella quiera cerrarla */
export const canGoOn = (s, c) => !!s.over && !['derrota', 'ultimo'].includes(s.over.how) && s.countries[c].alive && s.over.winner === c;
export function goOn(state) {
  const s = clone(state); s.endless ??= { since: s.over.turn, how: s.over.how };
  s.turn = s.over.turn + 1; const c = s.over.winner; if (s.over.how !== 'retiro') emit(s, 'sigue', 'critica', 3, { who: [c] }); s.over = null; s.claims = {}; return s;
}
export const canRetire = s => !!s.endless && !s.over;
export function retire(state, c) { const s = clone(state); s.over = { winner: c, how: 'retiro', turn: s.turn - 1 }; return s; }
