/* Reglas que se pueden cambiar en el editor de partidas. El editor se dibuja solo a partir de esta lista y el motor lee cada regla con rule(s, id).
   type: opcion (una de options) · si (encendido o apagado) · varios (conjunto de options) · when(cfg) = false esconde la regla porque en esa partida no pinta nada
   cfg: se guarda en la raíz de la configuración y no en config.rules · auto: null significa «lo que diga la dificultad» */
import { B, DIFFICULTIES, PERSONALITIES } from './balance.js';
import { COUNTRY_IDS } from './paises.js';
import { BRANCHES as TREE } from './tecnologias.js';

export const NO_LIMIT = 99;
export const GOALS = ['crecimiento', 'vanguardia', 'expansion', 'llaves', 'influencia', 'coalicion'];
export const BRANCH_IDS = Object.keys(TREE);
export const GROUPS = [
  ['ritmo', 'Ritmo y recursos', 'reloj'], ['victoria', 'Cómo se gana', 'meta'], ['objetivos', 'Qué da puntos', 'estrella'], ['guerra', 'Guerra', 'ataque'],
  ['diplomacia', 'Diplomacia', 'tratado'], ['desarrollo', 'Avances y carácter', 'ciencia'], ['rivales', 'Rivales', 'mundo']
];
const turns = n => (n === 1 ? '1 turno' : `${n} turnos`), perTurn = [[0, 'Ninguno'], [1, '1'], [2, '2'], [3, '3'], [NO_LIMIT, 'Sin límite']];
const points = c => c.victory === 'puntos', race = c => c.victory !== 'conquista', fights = c => c.war;

export const RULES = {
  seconds: { group: 'ritmo', cfg: true, type: 'opcion', name: 'Tiempo por turno', def: () => B.seconds, options: [[60, '1 min'], [90, '1 min 30 s'], [120, '2 min'], [180, '3 min'], [300, '5 min'], [0, 'Sin reloj']] },
  start: { group: 'ritmo', cfg: true, type: 'opcion', name: 'Dinero y recursos al empezar', def: () => 'normales', options: [['escasos', 'Escasos'], ['normales', 'Normales'], ['abundantes', 'Abundantes'], ['lluvia', 'De sobra']], hint: 'Igual para todos los países, a escala de su tamaño.' },

  victory: { group: 'victoria', type: 'opcion', name: 'Gana quien', def: () => 'puntos', options: [['puntos', 'Llegue a la meta de puntos'], ['dominio', 'Controle parte del continente'], ['conquista', 'Se quede con todo']],
    hints: { puntos: 'Puntos por crecer, innovar, influir y conquistar.', dominio: 'Solo cuenta la riqueza de las provincias que controlas.', conquista: 'Sin meta: la partida acaba cuando queda un solo país, cuando pierdes el tuyo o cuando la cierras.' } },
  goal: { group: 'victoria', cfg: true, type: 'opcion', name: 'Meta de puntos', def: () => B.goal, when: points, options: [[40, '40'], [55, '55'], [70, '70'], [85, '85'], [100, '100']] },
  share: { group: 'victoria', type: 'opcion', name: c => (c.victory === 'puntos' ? 'También se gana controlando' : 'Parte del continente'), def: () => B.domination, when: race, options: c => [...(c.victory === 'puntos' ? [[0, 'No cuenta']] : [[0.2, '20 %']]), [0.3, '30 %'], [0.4, '40 %'], [0.5, '50 %'], [0.6, '60 %']] },
  hold: { group: 'victoria', type: 'opcion', name: 'Turnos que hay que sostenerlo', def: () => B.hold, when: race, options: [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']], hint: 'Son los turnos que tienen los demás para impedirlo.' },
  fall: { group: 'victoria', type: 'opcion', name: 'La meta empieza a bajar', def: () => B.fall.from, when: points, options: [[0, 'Nunca'], [15, 'Desde el turno 15'], [30, 'Desde el turno 30'], [45, 'Desde el turno 45']] },
  shared: { group: 'victoria', type: 'si', name: 'Los aliados ganan juntos', def: () => false, when: race, hint: () => `Quien gana comparte la victoria con los países que lleven ${B.shared} turnos o más aliados suyos.` },
  limit: { group: 'victoria', type: 'opcion', name: 'Límite de turnos', def: () => 0, options: [[0, 'Sin límite'], [15, '15'], [20, '20'], [30, '30'], [40, '40'], [60, '60']], hint: c => (c.victory === 'conquista' ? 'Al llegar, gana quien tenga más provincias.' : 'Al llegar, gana quien esté más cerca de su meta.') },

  goals: { group: 'objetivos', type: 'varios', name: 'Objetivos públicos', def: () => GOALS, when: points, options: GOALS.map(k => [k, k]) },
  firsts: { group: 'objetivos', type: 'si', name: 'Primeros puestos', def: () => true, when: points, hint: () => `${B.leaders.ingresos} puntos por ser primero en ingresos, ejército, saber o influencia.` },
  secrets: { group: 'objetivos', type: 'si', name: 'Objetivos secretos', def: () => true, when: points, hint: () => `Uno por país. Vale ${B.secret} puntos.` },

  war: { group: 'guerra', type: 'si', name: 'Se puede declarar la guerra', def: () => true, when: points },
  calm: { group: 'guerra', cfg: true, auto: true, type: 'opcion', name: 'Calma inicial', def: () => null, when: fights, options: [[null, 'Según la dificultad'], [0, 'Ninguna'], [3, '3 turnos'], [6, '6 turnos'], [10, '10 turnos']], hint: 'Turnos en los que la máquina no te declara la guerra.' },
  foes: { group: 'guerra', cfg: true, auto: true, type: 'opcion', name: 'Guerras a la vez contra ti', def: () => null, when: fights, options: [[null, 'Según la dificultad'], [1, '1'], [2, '2'], [3, '3'], [0, 'Sin tope']], hint: 'Ninguna máquina empieza otra si ya tienes esas.' },
  edge: { group: 'guerra', type: 'opcion', name: 'En el combate pesa más', def: () => 0, when: fights, options: [[-1, 'Defender'], [0, 'Equilibrado'], [1, 'Atacar']], hint: () => `Atacar o defender con un ${Math.round(B.edge * 100)} % más de fuerza.` },
  annex: { group: 'guerra', type: 'opcion', name: 'Ocupación antes de anexionar', def: () => B.annex.turns, when: fights, options: [[1, turns(1)], [2, turns(2)], [4, turns(4)], [6, turns(6)]] },
  mercs: { group: 'guerra', type: 'si', name: 'Mercenarios históricos', def: () => true, when: fights, hint: 'Solo los contratan las personas: la máquina no puede. Uno por guerra, y cobran nada más que dinero.' },

  alliances: { group: 'diplomacia', type: 'opcion', name: 'Alianzas por turno', def: () => B.slots.alianza, options: perTurn.map(([v, t]) => [v, v ? t : 'Ninguna']), hint: 'Las que puede firmar cada país en un mismo turno. No hay tope por partida.' },
  pacts: { group: 'diplomacia', type: 'opcion', name: 'Pactos por turno', def: () => B.slots.pacto, options: perTurn },
  trades: { group: 'diplomacia', type: 'opcion', name: 'Tratados comerciales por turno', def: () => B.slots.comercio, options: perTurn },
  press: { group: 'diplomacia', type: 'si', name: 'Sanciones, coaliciones y ultimátums', def: () => true },
  summit: { group: 'diplomacia', type: 'si', name: 'Cumbre continental', def: () => true, hint: () => `Cada ${B.summit.every} turnos se vota una propuesta.` },

  techs: { group: 'desarrollo', type: 'varios', name: 'Avances que se pueden investigar', def: () => BRANCH_IDS, options: BRANCH_IDS.map(k => [k, TREE[k].name]) },
  spies: { group: 'desarrollo', type: 'si', name: 'Espionaje', def: () => true },
  pride: { group: 'desarrollo', type: 'opcion', name: 'Carácter de cada país', def: () => 'todo', options: [['todo', 'Ventaja y desventaja'], ['ventajas', 'Solo ventajas'], ['desventajas', 'Solo desventajas'], ['nada', 'Sin carácter']] },
  powers: { group: 'desarrollo', type: 'si', name: 'Habilidades nacionales', def: () => true },

  activeRivals: { group: 'rivales', cfg: true, type: 'opcion', name: 'Países con ambición', def: () => COUNTRY_IDS.length, options: [[5, 'Los 5 más cercanos'], [10, 'Los 10 más cercanos'], [COUNTRY_IDS.length, 'Todos']], hint: 'El resto es neutral: solo se defiende.' },
  margin: { group: 'rivales', cfg: true, auto: true, type: 'opcion', name: 'Puntos de más que necesitan para ganar', def: () => null, when: points, options: [[null, 'Según la dificultad'], [0, 'Ninguno'], [10, '10'], [20, '20'], [30, '30'], [40, '40']] },
  variant: { group: 'rivales', cfg: true, type: 'opcion', name: 'Reparto de temperamentos', def: () => 0, options: Array.from({ length: 9 }, (_, i) => [i, String(i + 1)]), hint: 'Cambia qué gobierno es belicoso, comerciante o diplomático. El mismo número da siempre el mismo reparto.' }
};
export const RULE_IDS = Object.keys(RULES);

/* Valor de una regla en una partida */
export const rule = (s, id) => s.config.rules?.[id] ?? RULES[id].def();
/* Los objetivos secretos solo tienen sentido si se gana por puntos */
export const secretsOn = s => rule(s, 'secrets') && rule(s, 'victory') === 'puntos';
const val = (f, x, cfg) => (typeof x === 'function' ? x(cfg) : x);
export const optionsOf = (id, cfg) => val(RULES[id], RULES[id].options, cfg) ?? [];
export const nameOf = (id, cfg) => val(RULES[id], RULES[id].name, cfg);
export const hintOf = (id, cfg) => RULES[id].hints?.[cfg[id]] ?? val(RULES[id], RULES[id].hint, cfg) ?? '';
export const shown = (id, cfg) => RULES[id].when?.(cfg) ?? true;
export const DEFAULTS = () => Object.fromEntries(RULE_IDS.map(id => [id, RULES[id].def()]));
const same = (a, b) => (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every(x => b.includes(x)) : a === b);

/* ───────── Ajustes de partida ───────── {regla: valor, countries: {PAÍS: {role, difficulty, personality}}}: solo lo que cambia respecto a la partida clásica.
   clean limpia cualquier cosa que llegue de fuera (un código pegado, un guardado viejo): lo que no exista o no encaje se queda en su valor normal */
export function clean(raw = {}) {
  const out = {}, full = DEFAULTS();
  for (const id of RULE_IDS) {
    if (raw?.[id] === undefined) continue; const R = RULES[id], v = raw[id];
    if (R.type === 'si') { if (typeof v === 'boolean') full[id] = v; } else if (R.type === 'varios') { if (Array.isArray(v)) full[id] = optionsOf(id, full).map(o => o[0]).filter(k => v.includes(k)); } else if (optionsOf(id, full).some(o => o[0] === v)) full[id] = v;
  }
  if (!shown('war', full)) full.war = true;
  if (full.victory === 'dominio' && !full.share) full.share = B.domination;
  for (const id of RULE_IDS) if (!same(full[id], RULES[id].def())) out[id] = full[id];
  const nations = {};
  for (const c of COUNTRY_IDS) {
    const x = raw?.countries?.[c]; if (!x || typeof x !== 'object') continue; const k = {};
    if (x.role === 'neutral') k.role = 'neutral'; if (Object.hasOwn(DIFFICULTIES, x.difficulty)) k.difficulty = x.difficulty; if (Object.hasOwn(PERSONALITIES, x.personality)) k.personality = x.personality;
    if (Object.keys(k).length) nations[c] = k;
  }
  if (Object.keys(nations).length) out.countries = nations;
  return out;
}
/* Configuración que entiende el motor */
export function toConfig(setup) {
  const x = clean(setup), cfg = { rules: {}, setup: x };
  for (const id of RULE_IDS) if (id in x) (RULES[id].cfg ? cfg : cfg.rules)[id] = x[id];
  if (x.countries) { cfg.perCountry = {}; cfg.characters = {}; cfg.neutral = []; for (const c in x.countries) { const k = x.countries[c]; if (k.difficulty) cfg.perCountry[c] = k.difficulty; if (k.personality) cfg.characters[c] = k.personality; if (k.role) cfg.neutral.push(c); } }
  return cfg;
}
/* Ajustes con todos sus valores, también los que no cambian */
export const full = setup => ({ ...DEFAULTS(), ...setup, countries: setup.countries ?? {} });
/* Lo que conviene saber antes de jugar con unas reglas raras. Sin guerra no hay tierra ajena, así que esos objetivos no suman */
const LAND = ['expansion', 'llaves'];
export function warnings(cfg) {
  const out = []; if (!points(cfg)) return out; const top = maxPoints(cfg);
  if (!cfg.war && cfg.goals.some(k => LAND.includes(k))) out.push('Sin guerra, los objetivos de conquista no los cumplirá nadie.');
  if (top < cfg.goal) out.push(`Con estos objetivos se juntan ${top} puntos como mucho: nadie llegará a ${cfg.goal}${cfg.fall ? ' hasta que la meta baje' : ''}.`);
  return out;
}
/* Todos los puntos que se pueden juntar a la vez */
export const maxPoints = cfg => cfg.goals.filter(k => cfg.war || !LAND.includes(k)).reduce((a, k) => a + B.objectives[k].pts.at(-1), 0) + (cfg.firsts ? Object.values(B.leaders).reduce((a, b) => a + b, 0) : 0) + (cfg.secrets ? B.secret : 0);

/* ───────── Partidas listas para jugar ───────── */
export const MODES = [
  { id: 'clasica', name: 'Clásica', does: 'Puntos por todo: economía, ciencia, influencia y guerra.', setup: {} },
  { id: 'rapida', name: 'Rápida', does: 'Turnos de 1 minuto, más dinero al empezar y una meta corta que baja pronto.', setup: { seconds: 60, goal: 55, fall: 15, start: 'abundantes' } },
  { id: 'conquista', name: 'Guerra total', does: 'Sin puntos ni calma: gana quien se quede con todo el continente.', setup: { victory: 'conquista', calm: 0, edge: 1, annex: 1, start: 'abundantes' } },
  { id: 'dominio', name: 'Reparto del mapa', does: 'Solo cuenta la tierra: gana quien controle el 30 % de la riqueza.', setup: { victory: 'dominio', share: 0.3, hold: 3 } },
  { id: 'fria', name: 'Guerra fría', does: 'Nadie puede declarar la guerra. Se pelea con dinero, ciencia, espías y votos.', setup: { war: false, goals: ['crecimiento', 'vanguardia', 'influencia', 'coalicion'], goal: 55 } },
  { id: 'sola', name: 'Cada uno por su cuenta', does: 'Sin alianzas, pactos ni cumbres. Solo el comercio y lo que aguante tu frontera.', setup: { alliances: 0, pacts: 0, press: false, summit: false, goals: ['crecimiento', 'vanguardia', 'expansion', 'llaves', 'influencia'] } }
];
