/* Mercenarios: cada pasiva y cada desventaja hacen lo que dicen, los pronósticos ya las cuentan y el contrato dura lo que la guerra. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/motor/index.js';
import { B } from '../src/datos/balance.js';
import { MERCS, MERC_IDS } from '../src/datos/mercenarios.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { PROVINCES } from '../src/datos/provincias.js';
import { toConfig } from '../src/datos/reglas.js';
import { headline } from '../src/datos/textos.js';
import { evaluate } from '../src/ia/diplomatico.js';
import { decide } from '../src/ia/estratega.js';
import { Host } from '../src/partida/anfitrion.js';
import { session } from '../src/ui/sesion.js';
import { defenseView } from '../src/ui/defensa.js';
import { countryView } from '../src/ui/cancilleria.js';
import { cabinetView } from '../src/ui/gabinete.js';
import { provinceView } from '../src/ui/provincia.js';

const game = (foes = ['VEN'], setup = {}) => {
  const s = M.newGame({ humans: ['COL'], difficulty: 'normal', ...toConfig(setup) }); s.turn = 10; s.nextId = 500;
  for (const c of COUNTRY_IDS) Object.assign(s.countries[c], { money: 400, res: 200, air: 0, navy: 0 }); for (const x of foes) fight(s, x); return s;
};
const fight = (s, x, c = 'COL') => { Object.assign(M.rel(s, c, x), { war: { since: s.turn, by: c }, treaty: null, trade: false }); };
const turn = (s, orders = [], more = {}) => M.resolveTurn(s, { COL: orders, ...more });
const hire = (id, target = 'VEN') => ({ t: 'contratar', id, target });
const on = (s, id, foe = 'VEN') => { M.hire(s, 'COL', id, foe); return M.contract(s, 'COL', foe); };
const hold = (s, c, pid, troops = 6) => { const own = PROVINCES[pid].origin === c; Object.assign(s.provinces[pid], { owner: own ? c : s.provinces[pid].owner, occupier: own ? null : c, troops, since: 1, battleTurn: -9 }); M.invalidateHoldings(s); };
/* Frontera terrestre de Colombia con un país: [provincia propia, provincia ajena] */
const edge = (s, foe, ok = () => true) => M.controlled(s, 'COL').flatMap(p => M.NEIGHBORS[p].filter(n => !n.sea && M.controller(s, n.id) === foe).map(n => [p, n.id])).find(([a, b]) => ok(a, b));
/* La más comprometida frente a un enemigo: menos probabilidad de conservarla y, si empatan, más desventaja */
const riskiest = (s, foe) => M.menaces(s, 'COL').filter(m => m.foe === foe).sort((a, b) => a.hold - b.hold || b.ratio - a.ratio)[0] ?? null;
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, `${why}: ${a} y ${b}`);

/* ───────── La lista ───────── */
test('mercenarios: dieciséis, con textos completos y precios moderados', () => {
  assert.deepEqual(MERC_IDS, ['chapulin', 'villa', 'pola', 'zapata', 'che', 'morgan', 'sanmartin', 'tupac', 'rambo', 'juana', 'bolivar', 'escobar', 'toretto', 'suntzu', 'napoleon', 'terminator']);
  for (const id of MERC_IDS) { const d = MERCS[id]; assert.ok(d.price >= 30 && d.price <= 90, id); for (const t of [d.name, d.skill, d.does(d), d.but(d), d.hire]) assert.ok(t.length > 3 && !/undefined|NaN/.test(t), `${id}: ${t}`); }
  assert.equal(new Set(MERC_IDS.map(id => MERCS[id].skill)).size, 16); assert.equal(MERCS.toretto.does(MERCS.toretto), '+8\u00a0% de fuerza por cada aliado tuyo, hasta +24\u00a0%.');
});
test('mercenarios: el precio sigue el tamaño del país y solo se paga dinero', () => {
  assert.equal(M.hirePrice('COL', 'rambo'), 60); assert.ok(M.hirePrice('BRA', 'rambo') > 60 && M.hirePrice('SLV', 'rambo') < 30);
  const s = game(), k = M.orderCost(s, 'COL', hire('rambo')); assert.deepEqual(k, { money: 60, res: 0, cap: 0 });
  const a = turn(s).state.countries.COL, b = turn(s, [hire('rambo')]).state.countries.COL; near(a.money - b.money, 60, 'se cobra una vez'); assert.equal(a.res, b.res);
  s.countries.COL.money = 59; assert.match(M.checkOrder(s, 'COL', hire('rambo')), /No alcanza el dinero/);
});

/* ───────── Contratar ───────── */
test('mercenarios: uno por guerra, solo en guerra, y nunca para la máquina', () => {
  const s = game(), ask = (o, l = []) => M.checkOrder(s, 'COL', o, l);
  assert.match(ask(hire('rambo', 'PER')), /Solo se contratan en guerra/); assert.equal(ask(hire('rambo', 'PER'), [{ t: 'guerra', target: 'PER' }]), null, 'vale para la guerra que declaras este turno');
  assert.equal(ask(hire('rambo')), null); assert.match(ask(hire('juana'), [hire('rambo')]), /Uno por guerra/); assert.match(ask(hire('rambo'), [hire('rambo')]), /Ya pelea para ti/);
  fight(s, 'PER'); assert.match(ask(hire('rambo', 'PER'), [hire('rambo')]), /Ya pelea para ti/, 'nadie pelea en dos guerras a la vez'); assert.equal(ask(hire('juana', 'PER'), [hire('rambo')]), null, 'cada guerra, el suyo');
  assert.match(M.checkOrder(s, 'VEN', hire('rambo', 'COL')), /Solo trabajan para personas/); assert.match(ask(hire('nadie')), /desconocido/);
  const r = turn(s, [hire('rambo'), hire('juana')], { VEN: [hire('suntzu', 'COL')] }); assert.equal(r.rejected.COL.length, 1); assert.equal(r.rejected.VEN.length, 1); assert.equal(r.state.countries.VEN.mercs.length, 0);
  for (const c of COUNTRY_IDS) if (c !== 'COL') assert.ok(!decide(M.clone(s), c).orders.some(o => o.t === 'contratar'), c);
});
test('mercenarios: cada uno pone sus condiciones', () => {
  const s = game(['VEN', 'URY', 'BOL', 'PER']), ask = (id, x, l = []) => M.checkOrder(s, 'COL', hire(id, x), l);
  assert.match(ask('che', 'URY'), /no tiene selva ni montaña/); assert.match(ask('che', 'BOL'), /En Bolivia no vuelve/); assert.equal(ask('che', 'VEN'), null); assert.match(ask('escobar', 'URY'), /No tienes frontera/); assert.match(ask('morgan', 'BOL'), /no tiene costa/);
  assert.match(ask('sanmartin', 'PER', [hire('bolivar')]), /No trabaja junto a Bolívar/); assert.match(ask('bolivar', 'PER', [hire('sanmartin')]), /No trabaja junto a San Martín/);
  assert.match(ask('toretto', 'VEN'), /Sin aliados no arranca/); M.rel(s, 'COL', 'PAN').treaty = 'alianza'; assert.equal(ask('toretto', 'VEN'), null); assert.match(ask('toretto', 'VEN', [{ t: 'romper', target: 'PAN', kind: 'alianza' }]), /traiciona/);
  const off = game(['VEN'], { mercs: false }); assert.match(M.checkOrder(off, 'COL', hire('rambo')), /no hay mercenarios/);
});

/* ───────── Combate ───────── */
const pair = (s, id, to, parts, foe = 'VEN') => { const t = M.clone(s); if (id) on(t, id, foe); return M.forecast(t, 'COL', to, parts); };
test('mercenarios: Rambo, Zapata, Napoleón, Sun Tzu, Morgan y San Martín al atacar', () => {
  const s = game(['VEN', 'ECU', 'PAN']), [a, b] = edge(s, 'VEN'); s.provinces[a].troops = 20;
  const ratio = (id, to, parts, foe) => pair(s, id, to, parts, foe).attack.power / pair(s, null, to, parts, foe).attack.power;
  near(ratio('rambo', b, [{ from: a, n: 3 }]), 1.4, 'Rambo con 3'); near(ratio('rambo', b, [{ from: a, n: 4 }]), 1, 'Rambo con 4'); near(ratio('suntzu', b, [{ from: a, n: 5 }]), 0.9, 'Sun Tzu');
  near(ratio('zapata', b, [{ from: a, n: 5 }]), 1, 'Zapata fuera de casa'); near(ratio('rambo', edge(s, 'ECU')[1], [{ from: edge(s, 'ECU')[0], n: 2 }], 'VEN'), 1, 'solo cuenta en su guerra');
  /* Recuperar lo propio sí es cosa de Zapata */
  const t = M.clone(s), [mine] = edge(s, 'VEN'), from = M.NEIGHBORS[mine].find(n => !n.sea && M.controller(s, n.id) === 'COL').id; hold(t, 'VEN', mine, 4); const plain = M.forecast(t, 'COL', mine, [{ from, n: 5 }]).attack.power; on(t, 'zapata'); near(M.forecast(t, 'COL', mine, [{ from, n: 5 }]).attack.power / plain, 1.2, 'Zapata recupera');
  /* Napoleón: con dos provincias de salida */
  const two = Object.keys(s.provinces).filter(p => M.controller(s, p) !== 'COL').map(p => [p, M.NEIGHBORS[p].filter(n => M.controller(s, n.id) === 'COL').map(n => n.id)]).find(([, l]) => l.length > 1), foe = M.controller(s, two[0]); if (!M.atWar(s, 'COL', foe)) fight(s, foe);
  const parts = two[1].slice(0, 2).map(from => ({ from, n: 2 })); near(ratio('napoleon', two[0], parts, foe), 1.25, 'Napoleón desde dos'); near(ratio('napoleon', two[0], parts.slice(0, 1), foe), 1, 'Napoleón desde una');
  /* Morgan: por mar */
  const sea = M.controlled(s, 'COL').flatMap(p => M.NEIGHBORS[p].filter(n => n.sea && M.controller(s, n.id) !== 'COL').map(n => [p, n.id]))[0], x = M.controller(s, sea[1]); if (!M.atWar(s, 'COL', x)) fight(s, x);
  near(ratio('morgan', sea[1], [{ from: sea[0], n: 4 }], x), 1.4, 'Morgan desembarca'); near(ratio('morgan', b, [{ from: a, n: 4 }]), 1, 'Morgan tierra adentro');
  /* San Martín: la montaña deja de contar para el enemigo, y las tropas llegan más lejos */
  const hill = Object.keys(PROVINCES).find(p => PROVINCES[p].terrain === 'montana' && M.controller(s, p) === 'PER' ), g = M.clone(s); fight(g, 'PER'); const was = M.defensePower(g, hill, { against: 'COL' }), range = M.moveRange(g, 'COL'); on(g, 'sanmartin', 'PER'); const now = M.defensePower(g, hill, { against: 'COL' });
  assert.ok(now.power < was.power / 1.29); assert.equal(now.factors.terreno, 1); assert.equal(M.defensePower(g, hill, { against: 'ECU' }).factors.terreno, B.terrain.montana, 'solo frente a quien lo contrató'); assert.equal(M.moveRange(g, 'COL'), range + 1);
});
test('mercenarios: el Chapulín protege la provincia más amenazada y Zapata la tierra propia', () => {
  const s = game(), [a, b] = edge(s, 'VEN'); s.provinces[b].troops = 40; const worst = riskiest(s, 'VEN'), m = on(s, 'chapulin'); assert.equal(m.at, worst.pid); assert.ok(M.menace(s, 'COL', worst.pid).hold >= worst.hold); near(M.defensePower(s, worst.pid, { against: 'VEN' }).power / M.defensePower(s, worst.pid).power, 1.25, 'Chapulín');
  const t = game(); on(t, 'zapata'); near(M.defensePower(t, a, { against: 'VEN' }).power / M.defensePower(t, a).power, 1.2, 'Zapata defiende'); near(M.defensePower(t, a, { against: 'PER' }).power / M.defensePower(t, a).power, 1, 'solo en su guerra');
  /* Cambia de provincia si cambia el peligro */
  const k = turn(s).state, bare = M.clone(k); bare.countries.COL.mercs = []; assert.equal(M.contract(k, 'COL', 'VEN').at, riskiest(bare, 'VEN')?.pid ?? null);
});
test('mercenarios: lo que se pronostica con la orden puesta es lo que pasa en el combate', () => {
  for (const id of MERC_IDS) {
    const s = game(); M.rel(s, 'COL', 'PAN').treaty = M.rel(s, 'COL', 'ECU').treaty = 'alianza'; const [a, b] = edge(s, 'VEN'); s.provinces[a].troops = 9; const before = JSON.stringify(s);
    const orders = [hire(id), { t: 'atacar', from: a, to: b, n: 3 }], v = M.preview(s, 'COL', orders), f = M.forecast(v, 'COL', b, [{ from: a, n: 3 }]); assert.equal(JSON.stringify(s), before, 'mirar no cambia nada');
    const r = turn(s, orders), e = r.events.find(e => e.kind === 'batalla' && e.prov === b); assert.ok(!r.rejected.COL, id); near(e.A, M.round1(f.attack.power), id + ' ataque'); near(e.D, M.round1(f.defense.power), id + ' defensa'); assert.equal(e.win, f.win, id);
    if (id === 'toretto') near(f.attack.power / M.forecast(s, 'COL', b, [{ from: a, n: 3 }]).attack.power, 1.16, 'dos aliados');
  }
});
test('mercenarios: Juana crece con cada victoria y vuelve a cero con la derrota', () => {
  let s = game(); const m = on(s, 'juana'); for (const [won, n] of [[true, 1], [true, 2], [false, 0], [true, 1]]) { M.logBattle(s, 'COL', 'VEN', { won, attacking: false }); M.mercsAct(s); assert.equal(m.streak, n); near(M.growth(s, 'COL', m), 0.05 * n, 'racha'); }
  for (let i = 0; i < 9; i++) { M.logBattle(s, 'COL', 'VEN', { won: true, attacking: true }); M.mercsAct(s); } near(M.growth(s, 'COL', m), 0.25, 'tope');
  const [a] = edge(s, 'VEN'); near(M.defensePower(s, a, { against: 'VEN' }).power / M.defensePower(s, a).power, 1.25, 'también al defender');
});
test('mercenarios: Napoleón se va si pierde un asalto, y el hueco queda libre', () => {
  const s = game(), [a, b] = edge(s, 'VEN'); on(s, 'napoleon'); s.provinces[a].troops = 5; s.provinces[b].troops = 60; const r = turn(s, [{ t: 'atacar', from: a, to: b, n: 2 }]); assert.equal(M.contract(r.state, 'COL', 'VEN'), null); assert.equal(r.events.find(e => e.kind === 'despedida').why, 'waterloo');
  assert.match(M.checkOrder(r.state, 'COL', hire('napoleon')), /Ya se fue de esta guerra/); assert.equal(M.checkOrder(r.state, 'COL', hire('rambo')), null);
  const t = game(); on(t, 'napoleon'); t.provinces[a].troops = 40; t.provinces[b].troops = 1; assert.ok(M.contract(turn(t, [{ t: 'atacar', from: a, to: b, n: 30 }]).state, 'COL', 'VEN'), 'si gana, se queda');
});
test('mercenarios: Terminator devuelve la mitad de las bajas y no deja firmar la paz', () => {
  const s = game(), [a, b] = edge(s, 'VEN'); s.provinces[a].troops = 12; s.provinces[b].troops = 30; const o = [{ t: 'atacar', from: a, to: b, n: 10 }], plain = turn(s, o), r = turn(s, [hire('terminator'), ...o]), e = r.events.find(e => e.kind === 'batalla' && e.prov === b), lost = e.sent - e.attackersLeft; assert.ok(lost > 1);
  assert.equal(M.armyOf(r.state, 'COL') - M.armyOf(plain.state, 'COL'), Math.ceil(lost / 2)); assert.equal(r.events.find(e => e.kind === 'hazana').n, Math.ceil(lost / 2));
  const t = game(); on(t, 'terminator'); const peace = { t: 'proponer', to: 'VEN', kind: 'paz', terms: { winner: null } }; for (let k = 0; k < 4; k++) { assert.match(M.checkCommand(t, 'COL', peace), /no deja firmar la paz hasta el turno 14/); assert.ok(M.checkCommand(t, 'VEN', { ...peace, to: 'COL' })); t.turn++; } assert.equal(M.checkCommand(t, 'COL', peace), null);
});
test('mercenarios: Villa dobla el botín y Morgan cobra en los puertos', () => {
  const take = (id, pick) => { const s = game(COUNTRY_IDS.filter(c => c !== 'COL')), foeOf = p => M.controller(s, p), [a, b] = M.controlled(s, 'COL').flatMap(p => M.NEIGHBORS[p].filter(n => M.controller(s, n.id) !== 'COL').map(n => [p, n.id])).find(([, t]) => pick(t)); s.provinces[a].troops = 60; s.provinces[b].troops = 1; const r = turn(s, [...(id ? [hire(id, foeOf(b))] : []), { t: 'atacar', from: a, to: b, n: 50 }]); return r.events.find(e => e.kind === 'batalla' && e.prov === b); };
  const dry = p => !M.coastal(p), port = p => M.coastal(p); near(take('villa', dry).loot, M.round1(2 * B.loot * PROVINCES[take('villa', dry).prov].eco), 'Villa'); near(take(null, dry).loot, M.round1(B.loot * PROVINCES[take(null, dry).prov].eco), 'sin nadie');
  assert.equal(take('morgan', port).port, 8); assert.equal(take('morgan', dry).port, undefined);
  const poor = game(), [a, b] = edge(poor, 'VEN'); poor.countries.VEN.money = 0; poor.provinces[a].troops = 60; poor.provinces[b].troops = 1; assert.ok(!turn(poor, [hire('villa'), { t: 'atacar', from: a, to: b, n: 50 }]).events.find(e => e.kind === 'batalla').loot, 'a un enemigo quebrado no hay qué quitarle');
});

/* ───────── Lo que hacen por su cuenta ───────── */
test('mercenarios: el Che, Escobar y Túpac Amaru desgastan donde dicen', () => {
  const s = game(), army = (x, t) => M.armyOf(t, x), base = army('VEN', turn(s).state);
  const che = turn(s, [hire('che')]), h = che.events.find(e => e.kind === 'hazana'); assert.equal(base - army('VEN', che.state), 1); assert.ok(['selva', 'montana'].includes(PROVINCES[h.prov].terrain));
  const pablo = turn(s, [hire('escobar')]), k = pablo.events.find(e => e.kind === 'hazana'); assert.equal(base - army('VEN', pablo.state), 2); assert.ok(M.NEIGHBORS[k.prov].some(n => M.controller(s, n.id) === 'COL')); assert.equal(M.prey(pablo.state, 'COL', M.contract(pablo.state, 'COL', 'VEN')) !== null, true);
  const rep = t => t.countries.COL.reputation; near(rep(s) - rep(pablo.state), 12, 'contratarlo cuesta 12'); near(rep(pablo.state) - rep(turn(pablo.state).state), 2, 'y 2 más por turno');
  const t = game(), [a] = edge(t, 'VEN'); hold(t, 'VEN', a, 9); t.provinces[a].since = t.turn - 1; const free = turn(t).state.provinces[a].troops, r = turn(t, [hire('tupac')]); assert.equal(free - r.state.provinces[a].troops, 2); assert.deepEqual(r.events.find(e => e.kind === 'hazana').provs, [a]);
});
test('mercenarios: Bolívar anexiona en un turno y sin guarnición', () => {
  const set = id => { const s = game(), [, b] = edge(s, 'VEN'); hold(s, 'COL', b, 0); Object.assign(s.provinces[b], { since: s.turn - 1, battleTurn: s.turn - 1 }); if (id) on(s, id); return [s, b]; };
  const [s, b] = set('bolivar'), o = { t: 'anexionar', prov: b }; assert.equal(M.garrisonFor(s, b), 0); assert.equal(M.checkOrder(s, 'COL', o), null); const r = turn(s, [o]).state; assert.equal(r.provinces[b].owner, 'COL'); assert.ok(M.orderCost(s, 'COL', o).money > 0, 'se paga igual');
  const [t] = set(null); assert.ok(M.checkOrder(t, 'COL', o)); assert.equal(M.garrisonFor(t, b), M.garrisonNeed(b)); let x = t, y = s; for (let i = 0; i < 2; i++) { x = turn(x).state; y = turn(y).state; } assert.equal(x.provinces[b].occupier, null, 'sin él, se subleva'); assert.equal(y.provinces[b].occupier, 'COL');
});
test('mercenarios: La Pola escucha desde el turno siguiente, y solo en su guerra', () => {
  const s = turn(game(), [hire('pola')]).state; assert.ok(M.knows(s, 'COL', 'VEN')); assert.ok(!M.knows(s, 'COL', 'PER')); const t = game(); on(t, 'pola'); assert.ok(!M.knows(t, 'COL', 'VEN'), 'el mismo turno no: bastaría con contratarla, mirar y arrepentirse');
});
test('mercenarios: Sun Tzu cansa el doble y acerca la paz', () => {
  const s = game(), a = turn(s).state.countries.VEN.warTurns, t = M.clone(s); on(t, 'suntzu'); assert.equal(turn(t).state.countries.VEN.warTurns, a + 1);
  const offer = { from: 'COL', to: 'VEN', kind: 'paz', terms: { winner: null } }; near(evaluate(t, 'VEN', offer).score - evaluate(s, 'VEN', offer).score, 8, 'paz');
});
test('mercenarios: Toretto vive de la familia y se va si la traicionas', () => {
  const s = game(), m = on(s, 'toretto'); near(M.growth(s, 'COL', m), 0, 'sin aliados'); for (const [x, v] of [['PAN', 0.08], ['ECU', 0.16], ['PER', 0.24], ['CRI', 0.24]]) { M.rel(s, 'COL', x).treaty = 'alianza'; near(M.growth(s, 'COL', m), v, x); }
  const a = turn(s, [{ t: 'romper', target: 'PAN', kind: 'alianza' }]); assert.equal(M.contract(a.state, 'COL', 'VEN'), null); assert.equal(a.events.find(e => e.kind === 'despedida').why, 'traicion'); assert.equal(M.contract(turn(s, [{ t: 'guerra', target: 'ECU' }]).state, 'COL', 'VEN'), null, 'atacar a un aliado también es traición');
  const t = M.clone(s); t.calls.push({ by: 'PER', to: 'COL', against: 'CHL', until: t.turn }); fight(t, 'CHL', 'PER'); assert.equal(M.contract(turn(t).state, 'COL', 'VEN'), null, 'y dejarlo solo'); assert.ok(M.contract(turn(s).state, 'COL', 'VEN'));
});

/* ───────── El contrato ───────── */
test('mercenarios: el contrato acaba con la guerra y no se devuelve el dinero', () => {
  const s = turn(game(), [hire('rambo')]).state; assert.equal(M.hires(s, 'COL').length, 1); const money = s.countries.COL.money; M.sign(s, 'COL', 'VEN', 'paz', { winner: null }); assert.deepEqual(s.countries.COL.mercs, []); assert.equal(s.countries.COL.money, money); assert.equal(s.log.at(-2).why ?? s.log.at(-1).why, 'fin');
  const t = game(); on(t, 'rambo'); for (const p of M.HOME.VEN) Object.assign(t.provinces[p], { owner: 'COL', occupier: null, troops: 5 }); M.invalidateHoldings(t); assert.deepEqual(turn(t).state.countries.COL.mercs, [], 'también si el enemigo desaparece');
});
test('mercenarios: se guardan con la partida, y las partidas viejas siguen valiendo', () => {
  const h = new Host(game()); h.orders = { COL: [] }; assert.ok(h.addOrder('COL', hire('chapulin')).ok); const g = Host.load(h.save()); assert.deepEqual(g.orders.COL, [hire('chapulin')]); g.resolve(); const k = Host.load(g.save()); assert.deepEqual(k.state.countries.COL.mercs, g.state.countries.COL.mercs); assert.equal(k.state.countries.COL.mercs[0].id, 'chapulin');
  const old = game(); old.v = 6; for (const c in old.countries) delete old.countries[c].mercs; const u = Host.load(JSON.stringify({ state: old, orders: { COL: [] } })); assert.ok(u); assert.deepEqual(u.state.countries.PER.mercs, []); u.resolve();
  const p = new Host(game()); p.orders = { COL: [] }; p.addOrder('COL', hire('rambo')); M.sign(p.state, 'COL', 'VEN', 'paz', { winner: null }); assert.equal(p.prune().length, 1, 'con la paz firmada, la orden se cae sola');
});

/* ───────── Interfaz ───────── */
const clean = (t, where) => { const k = t.search(/undefined|NaN|\[object |Infinity|function ?\(|=>/); assert.ok(t.length && k < 0, `${where}: …${t.slice(Math.max(0, k - 90), k + 60)}…`); return t; };
const table = s => { const u = session(); Object.assign(u, { s, me: 'COL', orders: [], dangers: M.dangers(s, 'COL') }); return u; };
test('mercenarios: los paneles cuentan quién pelea y qué hace, sin huecos', () => {
  const calm = table(game([])); calm.seg.defensa = 'mercenarios'; const list = clean(defenseView(calm), 'en paz'); for (const id of MERC_IDS) assert.ok(list.includes(MERCS[id].name), id); assert.ok(!list.includes('data-act="order"'), 'en paz no hay botones muertos');
  for (const id of MERC_IDS) {
    const s = game(['VEN', 'PER']); for (const x of ['PAN', 'ECU']) M.rel(s, 'COL', x).treaty = 'alianza'; const u = table(s); u.against = 'VEN'; u.seg.defensa = 'mercenarios';
    assert.match(clean(defenseView(u), 'mercado'), new RegExp(`Contratar por ${M.hirePrice('COL', id)}`)); assert.match(clean(cabinetView(u), 'aviso'), /Mercenarios para la guerra con Venezuela/); u.orders = [hire(id)]; u.memo = {}; assert.match(clean(defenseView(u), id + ' pedido'), /desde este turno/); u.seg.gabinete = 'ordenes'; assert.match(clean(cabinetView(u), 'órdenes'), /Contratar a /);
    const r = turn(s, [hire(id)]), v = table(r.state); v.against = 'VEN'; v.seg.defensa = 'mercenarios'; assert.match(clean(defenseView(v), id), /Pelea contra Venezuela desde el turno 10/); v.tab = 'pais'; v.country = 'VEN'; assert.match(clean(countryView(v), id + ' trato'), /Mercenario para esta guerra/); v.seg.pais = 'espionaje'; assert.equal(/La Pola te lo cuenta/.test(clean(countryView(v), id + ' espías')), id === 'pola');
    for (const p of new Set(edge(r.state, 'VEN'))) { v.sel = p; v.resetDraft(); clean(provinceView(v), `${id} ${p}`); } for (const e of r.events.filter(e => e.merc)) { const h = headline(e, 'COL'); clean(h.title + h.body, id); assert.ok(h.body.length > 10); }
  }
  for (const why of ['fin', 'waterloo', 'traicion']) clean(headline({ kind: 'despedida', who: ['COL', 'VEN'], merc: 'toretto', why }, 'COL').body, why);
});
test('mercenarios: con la regla apagada desaparecen de la interfaz', () => { const u = table(game(['VEN'], { mercs: false })); u.country = 'VEN'; for (const t of [defenseView(u), countryView(u), cabinetView(u)]) assert.ok(!/ercenario/.test(t)); });
