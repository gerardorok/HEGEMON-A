/* Estado de la partida: creación y consultas básicas. Sin DOM, sin reloj y sin azar. */
import { B, DIFFICULTIES, PERSONALITY_ORDER } from '../datos/balance.js';
import { COUNTRIES, COUNTRY_IDS, COUNTRY_LIST } from '../datos/paises.js';
import { PROVINCES, PROVINCE_LIST, SEA_LINKS } from '../datos/provincias.js';
import { LAND_LINKS, MAP } from '../datos/mapa.js';
import { NATIONS } from '../datos/naciones.js';

export const VERSION = 8;

/* ───────── Vecindades (fijas) ───────── */
export const NEIGHBORS = Object.fromEntries(PROVINCE_LIST.map(p => [p.id, []]));
for (const [a, b] of LAND_LINKS) { NEIGHBORS[a].push({ id: b, sea: false }); NEIGHBORS[b].push({ id: a, sea: false }); }
for (const [a, b] of SEA_LINKS) { NEIGHBORS[a].push({ id: b, sea: true }); NEIGHBORS[b].push({ id: a, sea: true }); }
for (const k in NEIGHBORS) NEIGHBORS[k].sort((x, y) => (x.id < y.id ? -1 : 1));
export const link = (a, b) => NEIGHBORS[a]?.find(n => n.id === b) || null;

export const HOME = Object.fromEntries(COUNTRY_IDS.map(c => [c, PROVINCE_LIST.filter(p => p.origin === c).map(p => p.id)]));
export const CAPITAL = Object.fromEntries(COUNTRY_IDS.map(c => [c, HOME[c].find(p => PROVINCES[p].tags.includes('capital'))]));
export const HOME_ECO = Object.fromEntries(COUNTRY_IDS.map(c => [c, HOME[c].reduce((s, p) => s + PROVINCES[p].eco, 0)]));
export const HOME_CAP = Object.fromEntries(COUNTRY_IDS.map(c => [c, B.capacityBase + HOME[c].reduce((s, p) => s + PROVINCES[p].ind, 0)]));
export const MAP_ECO = PROVINCE_LIST.reduce((s, p) => s + p.eco, 0);
export const km2 = pid => MAP.geo[pid].km2;
/* Provincias a las que puede llegar una flota: con puerto o con ruta marítima */
export const coastal = pid => PROVINCES[pid].tags.includes('puerto') || NEIGHBORS[pid].some(n => n.sea);

/* Escala nacional: desarrollarse cuesta a todos un esfuerzo parecido */
export const sizeOf = c => Math.max(B.invest.sizeMin, HOME_ECO[c] / B.invest.sizeRef);

/* Países que se tocan al empezar */
export const TOUCH = Object.fromEntries(COUNTRY_IDS.map(c => [c, [...new Set(HOME[c].flatMap(p => NEIGHBORS[p].map(n => PROVINCES[n.id].origin)))].filter(x => x !== c).sort()]));

/* ───────── Consultas ───────── */
const KEYS_OF = Object.fromEntries(COUNTRY_IDS.map(a => [a, Object.fromEntries(COUNTRY_IDS.map(b => [b, a < b ? a + '|' + b : b + '|' + a]))]));
export const relKey = (a, b) => KEYS_OF[a]?.[b];
export const rel = (s, a, b) => s.relations[relKey(a, b)];
export const atWar = (s, a, b) => a !== b && !!rel(s, a, b)?.war;
export const allied = (s, a, b) => a !== b && rel(s, a, b)?.treaty === 'alianza';
export const controller = (s, pid) => s.provinces[pid].occupier || s.provinces[pid].owner;
/* Provincias que controla cada país. El índice se guarda por estado y se descarta cada vez que una provincia cambia de manos
   (solo ocurre en territorio.js), así que nunca es una segunda fuente de verdad. */
const holdings = new WeakMap();
export const invalidateHoldings = s => holdings.delete(s);
export function controlled(s, c) {
  let ix = holdings.get(s);
  if (!ix) {
    ix = Object.fromEntries(COUNTRY_IDS.map(k => [k, []]));
    for (const p of PROVINCE_LIST) ix[controller(s, p.id)].push(p.id);
    for (const k in ix) Object.freeze(ix[k]);
    holdings.set(s, ix);
  }
  return ix[c];
}
const OTHERS = Object.fromEntries(COUNTRY_IDS.map(c => [c, Object.freeze(COUNTRY_IDS.filter(x => x !== c))]));
export const others = c => OTHERS[c];

/* Lectura: mientras dura fn el estado no cambia, así que los informes caros se calculan una sola vez */
let still = null;
export function reading(s, fn) { const before = still; still = { s, memo: new Map() }; try { return fn(); } finally { still = before; } }
export function once(s, key, fn) { if (still?.s !== s) return fn(); let v = still.memo.get(key); if (v === undefined) still.memo.set(key, v = fn()); return v; }
export const aliveIds = s => COUNTRY_IDS.filter(c => s.countries[c].alive);
/* Listas de países que se consultan sin parar: una vez por lectura, y congeladas para que nadie las toque */
export const listed = (s, key, fn) => once(s, key, () => Object.freeze(fn()));
export const enemies = (s, c) => listed(s, 'foe' + c, () => others(c).filter(x => s.countries[x].alive && atWar(s, c, x)));
export const allies = (s, c) => listed(s, 'pal' + c, () => others(c).filter(x => s.countries[x].alive && allied(s, c, x)));
export const armyOf = (s, c) => { let n = 0; for (const p of controlled(s, c)) n += s.provinces[p].troops; return n; };

/* Situación territorial: se calcula siempre, nunca se guarda */
export const legalStatus = (s, pid) => {
  const p = s.provinces[pid];
  return p.occupier ? 'ocupado' : p.owner === PROVINCES[pid].origin ? 'nacional' : 'anexionado';
};
export const isDisputed = (s, pid) => s.turn - s.provinces[pid].battleTurn <= B.disputedTurns;
export const provinceStatus = (s, pid) => (isDisputed(s, pid) ? 'disputado' : legalStatus(s, pid));

/* Provincias controladas conectadas por tierra o mar con el origen */
export function reach(s, c, from, max = Infinity) {
  const dist = { [from]: 0 }, q = [from];
  while (q.length) {
    const p = q.shift();
    if (dist[p] >= max) continue;
    for (const n of NEIGHBORS[p]) if (!(n.id in dist) && controller(s, n.id) === c) { dist[n.id] = dist[p] + 1; q.push(n.id); }
  }
  return dist;
}
/* ¿Se tocan hoy dos países, por tierra o por una ruta marítima? */
export const inContact = (s, a, b) => controlled(s, a).some(p => NEIGHBORS[p].some(n => controller(s, n.id) === b));
export const holdsCapital = (s, c) => controller(s, CAPITAL[c]) === c;

/* ───────── Reparto determinista de n unidades según pesos ───────── */
export function apportion(n, weights) {
  const ids = Object.keys(weights), sum = ids.reduce((a, i) => a + weights[i], 0) || 1;
  const out = {}, rest = [];
  let left = n;
  for (const i of ids) { const q = n * weights[i] / sum; out[i] = Math.floor(q); left -= out[i]; rest.push([q - out[i], i]); }
  rest.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
  for (let k = 0; k < left; k++) out[rest[k % rest.length][1]]++;
  return out;
}

/* ───────── Partida nueva ───────── */
export const DEFAULT_CONFIG = {
  humans: ['COL'], seconds: B.seconds, difficulty: 'normal', rules: {},      // rules = lo que cambia del editor (datos/reglas.js)
  perCountry: {}, characters: {}, neutral: [],                              // dificultad y temperamento propios de cada país, y los que solo se defienden
  activeRivals: COUNTRY_IDS.length, start: 'normales', variant: 0, seed: 0, goal: B.goal
};

/* Rivales activos: los más próximos a los humanos por número de fronteras. El resto solo se defiende. */
function pickActive(humans, count, neutral) {
  const dist = Object.fromEntries(humans.map(h => [h, 0])), q = [...humans];
  while (q.length) { const c = q.shift(); for (const n of TOUCH[c]) if (!(n in dist)) { dist[n] = dist[c] + 1; q.push(n); } }
  return new Set(COUNTRY_IDS.filter(c => !humans.includes(c) && !neutral.includes(c)).sort((a, b) => (dist[a] ?? 99) - (dist[b] ?? 99) || (a < b ? -1 : 1)).slice(0, count));
}
export const personalityFor = (c, variant) => {
  if (!variant) return COUNTRIES[c].personality;
  const i = COUNTRY_IDS.indexOf(c);
  return PERSONALITY_ORDER[(i * (2 * (variant % 4) + 1) + variant) % PERSONALITY_ORDER.length];
};

export function createGame(cfg = {}) {
  const config = { ...DEFAULT_CONFIG, ...cfg };
  const level = config.humans.length ? DIFFICULTIES[config.difficulty] : {}; config.rules = { ...config.rules };
  config.margin ??= level.margin || 0; config.calm ??= level.calm || 0; config.foes ??= level.foes || 0; config.rally ??= level.rally || null; config.wary ??= level.wary || 0; config.boon ??= level.boon || null;
  for (const h of config.humans) if (!COUNTRIES[h]) throw new Error('País desconocido: ' + h);
  const active = pickActive(config.humans, config.activeRivals, config.neutral), f = B.startFactor[config.start] ?? 1;
  const s = { v: VERSION, config, turn: 1, over: null, countries: {}, provinces: {}, relations: {}, proposals: [], calls: [], log: [], nextId: 1, scores: {}, claims: {}, ...FRESH(), market: { price: B.market.price, last: B.market.price } };
  for (const p of PROVINCE_LIST) s.provinces[p.id] = { owner: p.origin, occupier: null, since: 1, troops: 0, fort: p.fort, entrench: 1, battleTurn: -9, resistance: 0, works: [], history: [] };
  invalidateHoldings(s);
  for (const c of COUNTRY_LIST) {
    const human = config.humans.includes(c.id);
    s.countries[c.id] = {
      id: c.id, alive: true, human, money: Math.round(c.money * f), res: Math.round(c.res * f), dev: { ...c.dev, int: NATIONS[c.id].int },
      air: NATIONS[c.id].air, navy: NATIONS[c.id].navy, techs: [], study: null, boost: 0, ready: 1, curses: [], intel: {}, alert: 0, deals: [], mercs: [], secret: null,
      stats: { deals: 0, clean: 0, aid: 0, peace: 0, calm: 0 },
      reputation: B.reputation.start, influence: 0, warTurns: 0, aidSent: 0, baseIncome: 0, bluffs: 0, mediated: 0,
      ai: human ? null : { personality: config.characters[c.id] || personalityFor(c.id, config.variant), difficulty: config.perCountry[c.id] || config.difficulty, active: active.has(c.id), memory: {} }
    };
    const w = {};
    for (const pid of HOME[c.id]) w[pid] = PROVINCES[pid].tags.includes('capital') ? 3 : NEIGHBORS[pid].some(n => PROVINCES[n.id].origin !== c.id) ? 2 : 0.7;
    const share = apportion(c.troops, w);
    for (const pid in share) s.provinces[pid].troops = share[pid];
  }
  for (const a of COUNTRY_IDS) for (const b of COUNTRY_IDS) if (a < b) {
    const rival = COUNTRIES[a].rivals.includes(b) || COUNTRIES[b].rivals.includes(a);
    const friend = COUNTRIES[a].friends.includes(b) || COUNTRIES[b].friends.includes(a);
    const base = B.trust.start + (rival ? B.trust.rival : 0) + (friend ? B.trust.friend : 0);
    s.relations[relKey(a, b)] = { trust: base, base, treaty: null, since: 0, trade: false, war: null, truceUntil: 0, favor: 0, asked: {}, sanc: {}, threat: {}, past: [] };
  }
  /* A conquistarlo todo se juega desde el primer turno como en una partida sin meta */
  if (config.rules.victory === 'conquista') s.endless = { since: 0, how: 'conquista', winner: null };
  return s;
}

/* Lo que añadió la diplomacia avanzada: coaliciones, ultimátums rechazados, préstamos, reparaciones, acuerdos secretos, cumbre y feria de aranceles */
export const FRESH = () => ({ blocs: [], threats: [], loans: [], tributes: [], plots: [], summit: null, fair: 0 });
/* Partidas guardadas con versiones anteriores */
export function upgrade(s) {
  if (s.v === 4) { s.v = 5; for (const p in s.provinces) s.provinces[p].works ??= []; }      // de antes de las obras
  if (s.v === 5) { Object.assign(s, { ...FRESH(), ...s }); for (const k in s.relations) { const r = s.relations[k]; r.sanc ??= {}; r.threat ??= {}; r.past ??= []; } for (const c in s.countries) { s.countries[c].bluffs ??= 0; s.countries[c].mediated ??= 0; } s.v = 6; }
  if (s.v === 6) { for (const c in s.countries) s.countries[c].mercs ??= []; s.v = 7; }                              // de antes de los mercenarios
  /* Las pasivas de los mercenarios cambiaron: guardan las provincias que protegen en una lista y lo que llevan aportado */
  if (s.v === 7) { for (const c in s.countries) for (const m of s.countries[c].mercs) Object.assign(m, { at: m.at ? [m.at].flat() : [], still: 0, struck: false, sum: {} }); s.v = 8; }
  if (s.config) s.config.rules ??= {}; if (s.endless && s.endless.how !== 'conquista') s.endless.winner ??= s.config.humans[0];      // antes solo seguía quien había ganado
  return s;
}

export const clone = s => structuredClone(s);

/* Huella del estado: dos copias idénticas dan la misma. Sirve para detectar desincronizaciones. */
export function stateHash(s) {
  const text = JSON.stringify(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const round1 = v => Math.round(v * 10) / 10;

/* Elección fija a partir de un texto: reparte variedad sin azar. La misma clave da siempre lo mismo. */
export const keyed = text => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };

/* Historial entre dos países: las últimas cosas que pasaron, y quién las hizo */
export const PAST = 8;
export function remember(s, a, b, k, by) { const r = rel(s, a, b); r.past.push({ turn: s.turn, k, by }); if (r.past.length > PAST) r.past.shift(); }

/* Registro de acontecimientos. El texto lo redacta datos/textos.js a partir de kind y data. */
export function emit(s, kind, cat, imp, data = {}, to = null) {
  const ev = { id: s.nextId++, turn: s.turn, kind, cat, imp, to, ...data };
  s.log.push(ev);
  return ev;
}
