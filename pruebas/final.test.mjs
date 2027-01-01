/* El final de la partida: quién intenta impedir una victoria y qué pasa cuando la persona sigue jugando después, gane quien gane. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/motor/index.js';
import { B, DIFFICULTIES } from '../src/datos/balance.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { headline } from '../src/datos/textos.js';
import { Host } from '../src/partida/anfitrion.js';
import { resents, volunteers } from '../src/ia/coalicion.js';

const LEVELS = Object.keys(DIFFICULTIES);
/* Colombia con la parte de la meta que se pida, en el turno 12, y con la misma confianza de todos */
function near(difficulty, part, trust = 10) {
  const h = Host.create({ humans: ['COL'], difficulty }), s = h.state; s.turn = 12;
  s.scores[11] = Object.fromEntries(COUNTRY_IDS.map(c => [c, c === 'COL' ? Math.round(M.goalOf(s, 'COL') * part) : 15]));
  if (part >= 1) s.claims.COL = 11;
  for (const c of COUNTRY_IDS) if (c !== 'COL') Object.assign(M.rel(s, c, 'COL'), { trust, base: trust });
  h.openTurn(); return h;
}
const declared = h => { const { events } = h.resolve(); return events.filter(e => e.kind === 'guerra' && e.who[1] === 'COL').map(e => e.who[0]); };

test('coalición: en todos los niveles alguien intenta impedir la victoria, y cada nivel lo modera', () => {
  const size = LEVELS.map(d => volunteers(near(d, 1).state, 'COL').length);
  assert.ok(size.every(n => n >= 1), 'siempre hay quien se mueva: ' + size); assert.ok(size.every((n, i) => !i || n >= size[i - 1]), 'cuanto más difícil, más se suman: ' + size); assert.ok(size.at(-1) > size[0]);
  for (const d of LEVELS) { const { max } = DIFFICULTIES[d].rally, foes = DIFFICULTIES[d].foes, h = near(d, 1), l = volunteers(h.state, 'COL'), went = declared(h); assert.ok(went.length >= 1, d + ' declara de verdad'); assert.ok(went.every(c => l.includes(c)), `${d}: ${went} estaba avisado en ${l}`); if (foes) assert.ok(M.enemies(h.state, 'COL').length <= foes + max, d); }
});
test('coalición: los niveles suaves esperan a que se llegue a la meta y los duros se adelantan', () => {
  const early = d => volunteers(near(d, 0.92).state, 'COL').length;
  assert.equal(early('principiante'), 0); assert.equal(early('normal'), 0); assert.equal(early('experto'), 0); assert.ok(early('extremo') > 0);
  assert.equal(volunteers(near('principiante', 0.97).state, 'COL').length, 0); assert.ok(volunteers(near('normal', 0.97).state, 'COL').length > 0);
  for (const d of LEVELS) assert.equal(volunteers(near(d, 0.6).state, 'COL').length, 0, d + ': lejos de la meta nadie se junta');
});
test('coalición: quien confía en el que va a ganar se queda en casa, y un aliado también', () => {
  for (const d of LEVELS) {
    const h = near(d, 1), s = h.state; assert.ok(resents(s, 'VEN', 'COL')); M.rel(s, 'VEN', 'COL').trust = 90; assert.ok(!resents(s, 'VEN', 'COL'), d);
    M.rel(s, 'ECU', 'COL').treaty = 'alianza'; assert.ok(!resents(s, 'ECU', 'COL'), d + ': un aliado no');
    assert.equal(volunteers(near(d, 1, 95).state, 'COL').length, 0, d + ': si todos confían, nadie ataca');
  }
});
test('coalición: también van contra una máquina que está por ganar', () => {
  const h = near('experto', 0.2), s = h.state; delete s.claims.COL; s.claims.BRA = 11; s.scores[11].BRA = M.goalOf(s, 'BRA');
  for (const c of COUNTRY_IDS) if (c !== 'BRA') Object.assign(M.rel(s, c, 'BRA'), { trust: 10, base: 10, treaty: null });
  const l = volunteers(s, 'BRA'); assert.ok(l.length >= 1 && !l.includes('COL')); h.openTurn();
  const { events } = h.resolve(); assert.ok(events.some(e => e.kind === 'guerra' && e.who[1] === 'BRA' && e.stop), 'le declaran la guerra para frenarlo');
});

/* ───────── Seguir jugando ───────── */
const won = (cfg = {}, how = 'hegemonia') => { const h = Host.create({ humans: ['COL'], difficulty: 'normal', ...cfg }); h.finish('COL'); h.resolve(); h.state.over = { winner: 'COL', how, turn: h.state.turn - 1 }; return h; };
test('seguir: también si gana otro, mientras conserves tu país', () => {
  const h = won(); h.state.over = { ...h.state.over, winner: 'BRA' }; assert.ok(M.canGoOn(h.state, 'COL')); const g = Host.load(h.save()); assert.ok(g.goOn('COL')); assert.deepEqual([g.state.over, g.state.endless.winner], [null, 'BRA']);
  for (let i = 0; i < 4; i++) { g.finish('COL'); g.resolve(); assert.equal(g.state.over, null); } assert.match(headline(g.state.log.find(e => e.kind === 'sigue'), 'COL').title, /Brasil ganó/); assert.ok(g.retire('COL')); assert.equal(g.state.over.winner, 'COL'); assert.ok(g.goOn('COL')); assert.equal(g.state.endless.winner, 'BRA');
  const gone = won(); gone.state.over.winner = 'BRA'; gone.state.countries.COL.alive = false; assert.ok(!gone.goOn('COL'), 'sin país no hay con qué seguir');
});
test('seguir: la partida continúa donde estaba', () => {
  const h = won(), t = h.state.turn, land = JSON.stringify(h.state.provinces);
  assert.ok(h.goOn('COL')); assert.ok(!h.goOn('COL'), 'ya está en marcha');
  assert.equal(h.state.turn, t); assert.equal(h.state.over, null); assert.equal(JSON.stringify(h.state.provinces), land); assert.ok(h.addOrder('COL', { t: 'reclutar', prov: M.CAPITAL.COL, n: 1 }).ok);
  assert.equal(won({}, 'derrota').goOn('COL'), false); assert.equal(won({}, 'ultimo').goOn('COL'), false, 'sin nadie más no hay con quién seguir');
});
test('seguir: ni los puntos ni el dominio del mapa vuelven a cerrar la partida', () => {
  const h = won({ goal: 1 }); h.goOn('COL'); for (const c of ['VEN', 'ECU', 'PER', 'BRA', 'ARG', 'MEX']) for (const p of M.HOME[c]) Object.assign(h.state.provinces[p], { owner: 'COL', occupier: null, troops: 9 }); M.invalidateHoldings(h.state);
  assert.ok(M.mapShare(h.state, 'COL') > B.domination); const goal = M.goalOf(h.state);
  for (let i = 0; i < 6; i++) { h.finish('COL'); h.resolve(); assert.equal(h.state.over, null); assert.deepEqual(h.state.claims, {}); }
  assert.equal(M.goalOf({ ...h.state, turn: 400 }), goal, 'la meta deja de bajar'); assert.ok(COUNTRY_IDS.every(c => M.closeness(h.state, c) === 0), 'nadie está por ganar'); assert.equal(M.front(h.state).c, 'COL', 'el recelo va hacia el más grande');
});
test('seguir: se acaba al conquistar todos los países, al perder el tuyo o cuando se cierra', () => {
  const all = won(); all.goOn('COL'); for (const c of COUNTRY_IDS) if (c !== 'COL') for (const p of M.HOME[c]) Object.assign(all.state.provinces[p], { owner: 'COL', occupier: null, troops: 40 }); M.invalidateHoldings(all.state);
  all.finish('COL'); all.resolve(); assert.deepEqual([all.state.over?.winner, all.state.over?.how], ['COL', 'ultimo']); assert.ok(!M.canGoOn(all.state, 'COL'));
  const lost = won(); lost.goOn('COL'); for (const p of M.HOME.COL) Object.assign(lost.state.provinces[p], { owner: 'BRA', occupier: null, troops: 40 }); M.invalidateHoldings(lost.state);
  lost.finish('COL'); lost.resolve(); assert.equal(lost.state.over.how, 'derrota'); assert.ok(!M.canGoOn(lost.state, 'COL'));
  const h = won(); assert.ok(!h.retire('COL'), 'terminada, no hay nada que cerrar'); h.goOn('COL'); const t = h.state.turn, since = h.state.endless.since;
  assert.ok(h.retire('COL')); assert.deepEqual(h.state.over, { winner: 'COL', how: 'retiro', turn: t - 1 }); assert.ok(h.goOn('COL'), 'y se puede retomar'); assert.equal(h.state.turn, t); assert.equal(h.state.endless.since, since);
  assert.equal(h.state.log.filter(e => e.kind === 'sigue').length, 1);
});
test('seguir: un país sin capital y sin media tierra se rinde y entrega todo; antes de ganar, no, y una persona nunca', () => {
  const rig = (h, c, x, n) => { const s = h.state; [M.CAPITAL[c], ...M.HOME[c].filter(p => p !== M.CAPITAL[c])].slice(0, n).forEach(p => Object.assign(s.provinces[p], { owner: x, occupier: null, troops: 30, since: s.turn - 5 })); M.invalidateHoldings(s); return s; };
  const half = Math.floor(M.HOME.VEN.length / 2) + 1, h = won(); h.goOn('COL');
  assert.equal(M.surrenderTo(rig(h, 'VEN', 'COL', 1), 'VEN'), null, 'solo sin capital aguanta'); const s = rig(h, 'VEN', 'COL', half); assert.equal(M.surrenderTo(s, 'VEN'), 'COL');
  const extra = M.HOME.GUY[0]; Object.assign(s.provinces[extra], { occupier: 'VEN', troops: 5 }); M.invalidateHoldings(s); M.surrender(s);
  assert.deepEqual(M.controlled(s, 'VEN'), []); assert.ok(M.HOME.VEN.every(p => s.provinces[p].owner === 'COL' && !s.provinces[p].occupier)); assert.equal(M.controller(s, extra), 'GUY', 'lo ocupado a un tercero vuelve a su dueño');
  M.census(s); assert.equal(s.countries.VEN.alive, false); assert.ok(s.log.some(e => e.kind === 'rendicion' && e.who.join() === 'VEN,COL' && e.n === M.HOME.VEN.length - half));
  assert.equal(M.surrenderTo(rig(won(), 'VEN', 'COL', half), 'VEN'), null, 'en la partida normal no hay rendición');
  const me = won(); me.goOn('COL'); assert.equal(M.surrenderTo(rig(me, 'COL', 'VEN', 5), 'COL'), null);
});
test('seguir: se guarda y se carga, y el registro no crece sin fin', () => {
  const h = won(), g = Host.load(h.save()); assert.ok(M.canGoOn(g.state, 'COL')); assert.ok(g.goOn('COL')); g.finish('COL'); g.resolve();
  const k = Host.load(g.save()); assert.equal(M.stateHash(k.state), M.stateHash(g.state)); k.finish('COL'); g.finish('COL'); k.resolve(); g.resolve(); assert.equal(M.stateHash(k.state), M.stateHash(g.state), 'sigue igual después de cargar');
  const s = M.clone(g.state), base = { cat: 'militar', to: null, who: ['PER', 'BOL'] }; s.log = Array.from({ length: B.archive * 2 }, (_, i) => ({ ...base, id: i, turn: 1, kind: i % 100 ? 'tregua' : 'batalla', imp: 1 }));
  const { state } = M.resolveTurn(s, {}); assert.ok(state.log.length < B.archive * 1.1); assert.equal(state.log.filter(e => e.kind === 'batalla' && e.turn === 1).length, B.archive * 2 / 100, 'las batallas se conservan todas');
});
