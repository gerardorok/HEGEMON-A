/* Fase 4: partidas a medida. Cada regla del editor tiene que cambiar algo de verdad en el motor, y nada que llegue de fuera puede romperlo. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/motor/index.js';
import { B, DIFFICULTIES } from '../src/datos/balance.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { NATIONS } from '../src/datos/naciones.js';
import { BRANCH_IDS, DEFAULTS, GOALS, GROUPS, MODES, NO_LIMIT, RULES, RULE_IDS, clean, full, hintOf, maxPoints, nameOf, optionsOf, rule, shown, toConfig, warnings } from '../src/datos/reglas.js';
import { drop, fromCode, keep, readList, toCode } from '../src/partida/ajustes.js';
import { Host } from '../src/partida/anfitrion.js';
import { changes, editorView, modeNote, modePicker, valueText } from '../src/ui/editor.js';
import { headline } from '../src/datos/textos.js';

const game = (setup = {}, cfg = {}) => { const s = M.newGame({ humans: ['COL'], difficulty: 'normal', ...toConfig(setup), ...cfg }); s.turn = 10; for (const c of COUNTRY_IDS) Object.assign(s.countries[c], { money: 300, res: 100, influence: 50 }); return s; };
const turn = (s, orders = {}) => M.resolveTurn(s, orders).state;
const give = (s, c, list) => { for (const p of list) Object.assign(s.provinces[p], { owner: c, occupier: null, troops: 9 }); M.invalidateHoldings(s); return s; };

/* ───────── Tratados por turno ───────── */
test('tratados: el cupo es por turno y no hay tope por partida', () => {
  let s = game(); const ask = (x, kind) => M.treatyCheck(s, 'COL', x, kind);
  M.sign(s, 'COL', 'PER', 'alianza'); assert.match(ask('ECU', 'alianza'), /Colombia ya firmó las alianzas/); assert.match(M.treatyCheck(s, 'PER', 'BOL', 'alianza'), /Perú ya firmó/); assert.equal(ask('ECU', 'pacto'), null, 'cada clase lleva su cuenta');
  M.sign(s, 'COL', 'PAN', 'comercio'); assert.equal(ask('MEX', 'comercio'), null); M.sign(s, 'COL', 'MEX', 'comercio'); assert.match(ask('CHL', 'comercio'), /tratados comerciales que le caben/);
  s = turn(s); assert.equal(M.signedNow(s, 'COL', 'alianza'), 0); assert.equal(ask('ECU', 'alianza'), null, 'al turno siguiente se puede otra vez');
  for (const x of ['ECU', 'PAN', 'CRI', 'MEX', 'CHL', 'ARG']) { assert.equal(ask(x, 'alianza'), null, x); M.sign(s, 'COL', x, 'alianza'); M.sign(s, 'COL', x === 'PAN' || x === 'MEX' ? 'URY' : x, 'comercio'); s = turn(s); }
  assert.ok(M.allies(s, 'COL').length >= 6, 'seis alianzas a la vez'); assert.ok(M.tradePartners(s, 'COL').length > M.tradeSlots(s, 'COL'), 'más tratados que los que rinden enteros');
});
test('tratados: rinden enteros los mejores y una parte los demás; lo que se anuncia al firmar es lo que suma', () => {
  const s = game(), list = ['BRA', 'MEX', 'ARG', 'CHL', 'PER']; for (const x of COUNTRY_IDS) if (x !== 'COL') M.rel(s, 'COL', x).trust = 50;
  for (const x of list) { const say = M.tradeValue(s, 'COL', x), was = M.tradeIncome(s, 'COL'); M.sign(s, 'COL', x, 'comercio'); M.rel(s, 'COL', x).trust = 50; assert.ok(Math.abs(M.tradeIncome(s, 'COL') - was - say) < 1e-9, x); }
  const each = list.map(x => M.tradeValue(s, 'COL', x)), slots = M.tradeSlots(s, 'COL'); assert.ok(slots < list.length); assert.ok(Math.abs(each.reduce((a, b) => a + b, 0) - M.tradeIncome(s, 'COL')) < 1e-9);
  const before = M.tradeIncome(s, 'COL'); s.countries.COL.dev.dip++; assert.ok(M.tradeIncome(s, 'COL') > before, 'Diplomacia sube los que rinden enteros'); assert.equal(M.weigh(5, 3), 3 + 2 * B.slots.rest);
});
test('tratados: demasiados aliados enfrían a todos', () => {
  const s = game(), list = ['PER', 'ECU', 'PAN', 'CHL', 'ARG']; for (const x of list) Object.assign(M.rel(s, 'COL', x), { treaty: 'alianza', since: 5 });
  const why = M.trustGoal(s, 'COL', 'PER').parts.find(p => p[0] === 'Aliados de más'); assert.equal(why[1], -B.slots.dilute * (list.length - M.allianceFit(s, 'COL')));
  M.rel(s, 'COL', 'ARG').treaty = M.rel(s, 'COL', 'CHL').treaty = null; assert.ok(!M.trustGoal(s, 'COL', 'PER').parts.some(p => p[0] === 'Aliados de más'));
});
test('tratados: la partida puede cambiar el cupo, quitarlo o prohibirlos', () => {
  const s = game({ alliances: 0, trades: NO_LIMIT, pacts: 1 }); assert.match(M.treatyCheck(s, 'COL', 'PER', 'alianza'), /no hay alianzas/); M.sign(s, 'COL', 'PER', 'pacto'); assert.match(M.treatyCheck(s, 'COL', 'ECU', 'pacto'), /los pactos/);
  for (const x of ['PAN', 'MEX', 'CHL', 'ARG', 'BRA']) { assert.equal(M.treatyCheck(s, 'COL', x, 'comercio'), null); M.sign(s, 'COL', x, 'comercio'); }
});

/* ───────── Condiciones de victoria ───────── */
test('victoria por tierra: los puntos son la parte del continente, y hay que sostenerla', () => {
  let s = game({ victory: 'dominio', share: 0.2, hold: 2 }); assert.ok(M.byLand(s)); assert.equal(M.goalOf(s, 'COL'), 20); assert.equal(M.marginOf(s), Math.round(DIFFICULTIES.normal.margin * 0.2 / 4)); assert.equal(M.goalOf(s, 'PER'), 20 + M.marginOf(s));
  assert.equal(M.scoreOf(s, 'COL').total, Math.round(100 * M.mapShare(s, 'COL'))); assert.deepEqual(M.scoreOf(s, 'COL').parts.map(p => p.k), ['tierra']); assert.equal(M.goalOf({ ...s, turn: 200 }, 'COL'), 20, 'no baja');
  give(s, 'COL', [...M.HOME.BRA, ...M.HOME.VEN]); assert.ok(M.mapShare(s, 'COL') >= 0.2); s = turn(s); assert.ok(!s.over, 'no gana en el acto'); assert.equal(M.claimants(s)[0].left, 2); assert.match(headline(s.log.find(e => e.kind === 'aspirante'), 'COL').title, /% del continente/);
  s = turn(s); assert.ok(!s.over); s = turn(s); assert.deepEqual([s.over?.winner, s.over?.how], ['COL', 'hegemonia']);
});
test('victoria por conquista: se juega sin meta desde el principio y acaba cuando queda uno', () => {
  const h = Host.create({ humans: ['COL'], difficulty: 'normal', ...toConfig({ victory: 'conquista' }) }); assert.deepEqual(h.state.endless, { since: 0, how: 'conquista', winner: null }); assert.equal(M.closeness(h.state, 'BRA'), 0);
  for (let i = 0; i < 3; i++) { h.finish('COL'); h.resolve(); } assert.equal(h.state.over, null); for (const c of COUNTRY_IDS) if (c !== 'COL') give(h.state, 'COL', M.HOME[c]); h.finish('COL'); h.resolve(); assert.deepEqual([h.state.over.winner, h.state.over.how], ['COL', 'ultimo']);
  const g = Host.load(Host.create({ humans: ['COL'], ...toConfig({ victory: 'conquista' }) }).save()); assert.equal(g.state.endless.winner, null);
});
test('límite de turnos: gana quien esté más cerca de su meta, y se puede seguir sin que vuelva a cerrarse', () => {
  const h = Host.create({ humans: ['COL'], difficulty: 'normal', ...toConfig({ limit: 15 }) }); h.state.turn = 15; const t = h.state; h.finish('COL'); h.resolve(); assert.equal(h.state.over.how, 'tiempo'); assert.equal(h.state.over.turn, 15);
  const near = c => M.lead(h.state, c, h.state.scores[15][c]), best = Math.max(...M.aliveIds(h.state).map(near)); assert.equal(near(h.state.over.winner), best); assert.ok(h.goOn('COL')); h.finish('COL'); h.resolve(); assert.equal(h.state.over, null); assert.ok(t.turn < h.state.turn);
  const s = game({ victory: 'conquista', limit: 15 }); s.turn = 15; const e = turn(s); assert.deepEqual([e.over.winner, e.over.how], [M.ranking(e)[0].c, 'tiempo']); const g = M.goOn(e); assert.equal(g.endless.how, 'tiempo'); assert.equal(turn(g).over, null);
});
test('victoria por puntos: sostener, dominio del mapa y bajada de la meta se pueden cambiar', () => {
  let s = game({ goal: 40, hold: 4, share: 0, fall: 0 }); s.config.goal = 1; for (let i = 0; i < 4; i++) { s = turn(s); assert.ok(!s.over, 'vuelta ' + i); } assert.equal(turn(s).over.how, 'hegemonia');
  s = game({ share: 0 }); give(s, 'COL', [...M.HOME.BRA, ...M.HOME.ARG, ...M.HOME.MEX, ...M.HOME.VEN, ...M.HOME.PER]); assert.ok(M.mapShare(s, 'COL') > B.domination); assert.equal(M.domination(s), null); assert.notEqual(turn(s).over?.how, 'dominacion');
  s = game({ share: 0.3 }); give(s, 'COL', [...M.HOME.BRA, ...M.HOME.ARG, ...M.HOME.VEN, ...M.HOME.CHL]); assert.ok(M.mapShare(s, 'COL') >= 0.3 && M.mapShare(s, 'COL') < B.domination); assert.equal(turn(s).over.how, 'dominacion');
  const at = (setup, t) => M.goalOf({ ...game(setup), turn: t }, 'COL'); assert.equal(at({ fall: 0 }, 300), B.goal); assert.equal(at({ fall: 15 }, 20), B.goal - 5); assert.equal(at({}, B.fall.from + 3), B.goal - 3); assert.equal(at({ goal: 100 }, 5), 100);
});

/* ───────── Objetivos ───────── */
test('objetivos: solo puntúa lo que la partida dice', () => {
  const keys = s => M.scoreOf(s, 'COL').parts.map(p => p.k), s = game({ goals: ['vanguardia'], firsts: false }); s.countries.COL.influence = 900; assert.deepEqual(keys(s), ['vanguardia']);
  s.countries.COL.secret.done = 3; assert.ok(keys(s).includes('secreto')); const q = game({ secrets: false }); assert.ok(COUNTRY_IDS.every(c => q.countries[c].secret.done)); assert.ok(!keys(q).includes('secreto')); assert.ok(!turn(q).log.some(e => e.kind === 'secreto'));
  const r = game(); r.countries.COL.influence = 900; assert.ok(keys(r).includes('lider_influencia')); assert.deepEqual(keys(r).slice(0, GOALS.length), GOALS);
});

/* ───────── Guerra, diplomacia, avances y carácter ───────── */
test('guerra: se puede prohibir, y calma, tope, ventaja y anexión se pueden cambiar', () => {
  const peace = game({ war: false }); assert.match(M.warCheck(peace, 'BRA', 'COL'), /nadie puede declarar/); assert.match(M.warCheck(peace, 'COL', 'VEN'), /nadie puede declarar/); assert.ok(M.demandCheck(peace, 'BRA', 'COL', { want: 'tributo' }));
  const calm = game({ calm: 10 }); assert.match(M.warCheck(calm, 'VEN', 'COL'), /calma/); calm.turn = 11; assert.equal(M.warCheck(calm, 'VEN', 'COL'), null); const now = game({ calm: 0 }); now.turn = 1; assert.equal(M.warCheck(now, 'VEN', 'COL'), null);
  const one = game({ foes: 1 }); M.declareWar(one, 'VEN', 'COL'); assert.match(M.warCheck(one, 'ECU', 'COL'), /bastantes/); const any = game({ foes: 0 }); for (const x of ['VEN', 'PER', 'ECU', 'PAN']) M.declareWar(any, x, 'COL'); assert.equal(M.warCheck(any, 'BRA', 'COL'), null);
  const odds = edge => { const s = game({ edge }); M.rel(s, 'COL', 'VEN').war = { since: 9, by: 'COL', first: false }; return M.odds(s, 'COL', 'ven-zulia', [{ from: 'col-guajira', n: 4 }]); }, [d, n, a] = [-1, 0, 1].map(odds);
  assert.ok(Math.abs(a.attack.power / n.attack.power - 1 - B.edge) < 1e-9); assert.ok(d.defense.power > n.defense.power && d.odds <= n.odds && n.odds <= a.odds);
  for (const annex of [1, 4]) { const s = game({ annex }); Object.assign(s.provinces['ven-zulia'], { occupier: 'COL', troops: 20, since: s.turn - annex + 1 }); M.invalidateHoldings(s); M.rel(s, 'COL', 'VEN').war = null; assert.match(M.annexCheck(s, 'COL', 'ven-zulia'), /Falta 1 turno/); s.turn++; assert.ok(!/Falta/.test(M.annexCheck(s, 'COL', 'ven-zulia') ?? '')); }
});
test('guerra: dos máquinas no pueden saltarse a la vez el tope de guerras contra una persona', () => {
  const s = game({ foes: 1, calm: 0 }), r = M.resolveTurn(s, { VEN: [{ t: 'guerra', target: 'COL' }], ECU: [{ t: 'guerra', target: 'COL' }] }).state; assert.equal(M.enemies(r, 'COL').length, 1);
});
test('diplomacia y avances: lo que se apaga deja de poder hacerse', () => {
  const q = game({ press: false, spies: false, powers: false, techs: ['eco', 'dip'], summit: false });
  for (const e of [M.sanctionCheck(q, 'COL', 'VEN'), M.foundCheck(q, 'COL', 'BRA'), M.demandCheck(q, 'COL', 'VEN', { want: 'tributo' })]) assert.match(e, /no hay sanciones/); assert.match(M.opCheck(q, 'COL', 'informe', 'VEN'), /no hay espionaje/); assert.match(M.powerCheck(q, 'COL'), /no hay habilidades/);
  q.countries.COL.dev = Object.fromEntries(B.areas.map(a => [a, 3])); assert.equal(M.studyCheck(q, 'COL', 'eco0'), null); assert.match(M.studyCheck(q, 'COL', 'tie0'), /no se investiga/);
  let s = game({ summit: false }); for (let i = 0; i < 9; i++) { s = turn(s); assert.equal(s.summit, null); }
  const has = pride => { const s = game({ pride }); s.config.boon = null; return Object.keys(M.mods(s, 'COL')).sort(); }, g = Object.keys(NATIONS.COL.good.mods), b = Object.keys(NATIONS.COL.bad.mods); assert.deepEqual(has('todo'), [...new Set([...g, ...b])].sort()); assert.deepEqual(has('ventajas'), [...g].sort()); assert.deepEqual(has('desventajas'), [...b].sort()); assert.deepEqual(has('nada'), []);
});
test('rivales: dificultad, temperamento y papel propios de cada país', () => {
  const s = game({ countries: { BRA: { difficulty: 'extremo', personality: 'comercial' }, PER: { role: 'neutral' } }, margin: 40 }), ai = c => s.countries[c].ai;
  assert.deepEqual([ai('BRA').difficulty, ai('BRA').personality, ai('BRA').active], ['extremo', 'comercial', true]); assert.equal(ai('PER').active, false); assert.equal(ai('ARG').difficulty, 'normal'); assert.equal(M.goalOf(s, 'BRA'), B.goal + 40); assert.equal(M.goalOf(s, 'COL'), B.goal);
  const h = Host.create({ humans: ['COL'], difficulty: 'experto', ...toConfig({ countries: Object.fromEntries(COUNTRY_IDS.map(c => [c, { role: 'neutral' }])) }) }); for (let i = 0; i < 12; i++) { h.finish('COL'); h.resolve(); } assert.ok(!h.state.log.some(e => e.kind === 'guerra' || e.kind === 'traicion'), 'un mundo neutral no empieza guerras');
  assert.equal(game({ start: 'lluvia' }, {}).config.start, 'lluvia'); assert.equal(M.newGame(toConfig({ start: 'lluvia' })).countries.BRA.money, Math.round(M.newGame().countries.BRA.money * B.startFactor.lluvia));
});

/* ───────── Ajustes guardados ───────── */
test('ajustes: solo se guarda lo que cambia, y lo que llega de fuera se limpia', () => {
  assert.deepEqual(clean({}), {}); assert.deepEqual(clean(DEFAULTS()), {}); assert.deepEqual(clean({ goal: 999, hold: '2', war: 1, victory: 'x', goals: 'todos', techs: ['eco', 'nada'], __proto__: { a: 1 }, countries: { XXX: { role: 'neutral' }, BRA: { difficulty: 'toString', personality: 'constructor', role: 'rey' } } }), { techs: ['eco'] });
  for (const x of [null, undefined, 7, 'hola', [], { countries: null }, { countries: { BRA: null } }]) assert.deepEqual(clean(x), {}); assert.equal(clean({ victory: 'dominio', share: 0 }).share, undefined, 'sin parte del continente no se puede ganar por tierra'); assert.equal(clean({ victory: 'conquista', war: false }).war, undefined, 'conquistar exige poder declarar la guerra');
  for (const id of RULE_IDS) { const cfg = full({}), R = RULES[id]; assert.ok(GROUPS.some(g => g[0] === R.group), id); assert.ok(nameOf(id, cfg).length > 2); assert.equal(typeof hintOf(id, cfg), 'string'); if (R.type === 'opcion') assert.ok(optionsOf(id, cfg).some(o => o[0] === R.def()), id + ': el valor normal es una de las opciones'); }
  for (const id of RULE_IDS) for (const [v] of RULES[id].type === 'opcion' ? optionsOf(id, full({})) : []) assert.deepEqual(clean(clean({ [id]: v })), clean({ [id]: v }), id);
});
test('ajustes: el código va y vuelve, y uno estropeado se rechaza', () => {
  const setup = { goal: 55, goals: ['llaves'], war: true, countries: { BRA: { personality: 'militarista' } } }, code = toCode('Ñandú & <b>', setup); assert.match(code, /^HG1\.[\w-]+$/); assert.deepEqual(fromCode(`  Mira: ${code.slice(0, 20)}\n${code.slice(20)} `), { name: 'Ñandú b', setup: clean(setup) });
  for (const x of ['', 'HG1.', 'HG1.%%%', 'hola', code.slice(0, 15), 'HG1.' + btoa('[]'), 'HG1.' + btoa('null'), null]) assert.equal(fromCode(x), null, String(x));
  let l = keep([], 'Uno', { goal: 55 }); l = keep(l, 'Dos', {}); l = keep(l, 'Uno', { goal: 85 }); assert.deepEqual(l.map(x => x.name), ['Uno', 'Dos']); assert.equal(l[0].setup.goal, 85); assert.deepEqual(drop(l, 'Uno').map(x => x.name), ['Dos']); assert.deepEqual(readList([null, { name: 'A', setup: { goal: 3 } }, { setup: {} }]), [{ name: 'A', setup: {} }]); assert.deepEqual(readList('x'), []);
});
test('partidas listas: todas son válidas, caben en su meta y el editor las cuenta', () => {
  for (const m of MODES) { assert.deepEqual(clean(m.setup), m.setup, m.id); const cfg = full(m.setup); if (cfg.victory === 'puntos') assert.ok(maxPoints(cfg) >= cfg.goal, m.id); assert.deepEqual(warnings(cfg), [], m.id); assert.equal(changes(m.setup).length, Object.keys(m.setup).filter(k => shown(k, cfg)).length, m.id); assert.equal(Object.keys(m.setup).filter(k => !shown(k, cfg)).length, 0, m.id + ': no cambia reglas que no se ven'); }
  assert.match(warnings(full({ goals: ['coalicion'], firsts: false }))[0], /25 puntos como mucho/); assert.match(warnings(full({ war: false }))[0], /conquista/);
  const holes = /undefined|NaN|\[object |function/, ed = { open: new Set([...GROUPS.map(g => g[0]), 'paises']), setup: {}, name: '', code: 'HG1.x', saved: [{ name: 'Una', setup: { goal: 55 } }], me: 'COL' };
  for (const m of MODES) { ed.setup = m.setup; const t = editorView(ed) + modePicker({ mode: m.id, setup: m.setup }, ed.saved) + modeNote({ mode: m.id, setup: m.setup }); assert.doesNotMatch(t, holes, m.id); for (const id of RULE_IDS) assert.equal(t.includes(`data-id="${id}"`), shown(id, full(m.setup)), `${m.id}: ${id}`); assert.ok(!t.includes('data-nation="COL"')); }
  for (const id of RULE_IDS) assert.doesNotMatch(valueText(id, full({})), holes, id); assert.equal(valueText('techs', full({ techs: BRANCH_IDS.slice(0, 2) })).includes(' y '), true);
});
test('partidas listas: se juegan enteras, sin órdenes rechazadas, y siempre se puede guardar a medias', () => {
  for (const m of MODES) {
    const h = Host.create({ humans: ['URY'], difficulty: 'normal', ...toConfig(m.setup) }); for (let i = 0; i < 14 && !h.state.over; i++) { h.finish('URY'); const r = h.resolve(); assert.deepEqual(r.rejected, {}, `${m.id}, turno ${i + 1}`); }
    const s = h.state, g = Host.load(h.save()); assert.deepEqual(g.state.config, s.config); g.finish('URY'); g.resolve(); h.finish('URY'); h.resolve(); assert.equal(M.stateHash(g.state), M.stateHash(h.state), m.id);
    const wars = s.log.filter(e => e.kind === 'guerra' || e.kind === 'traicion').length; if (m.id === 'fria') assert.equal(wars, 0); if (m.id === 'sola') assert.ok(!s.log.some(e => ['cumbre', 'sancion', 'coalicion', 'ultimatum'].includes(e.kind) || (e.kind === 'tratado' && e.treaty !== 'comercio'))); assert.equal(rule(s, 'victory'), m.setup.victory ?? 'puntos');
  }
});
test('regla «los aliados ganan juntos»: cuentan los aliados de siempre, no los del último turno', () => {
  const win = setup => { const s = give(game({ share: 0.3, ...setup }), 'COL', ['BRA', 'MEX', 'ARG'].flatMap(c => M.HOME[c])); s.turn = 20; for (const [c, since] of [['ECU', 5], ['PER', 18]]) Object.assign(M.rel(s, 'COL', c), { treaty: 'alianza', since }); M.checkVictory(s); return s; };
  const s = win({ shared: true }), t = win({}); assert.deepEqual([s.over.winner, s.over.with], ['COL', ['ECU']]); assert.equal(t.over.with, undefined); assert.deepEqual(s.log.at(-1).who, ['COL', 'ECU']); assert.match(headline(s.log.at(-1), 'BRA').title, /Colombia y Ecuador ganan la partida juntos/); assert.equal(clean({ shared: true }).shared, true);
});
