/* Obras de provincia, ventajas por dificultad y gabinete asesor. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { B, DIFFICULTIES } from '../src/datos/balance.js';
import { PROVINCES, PROVINCE_LIST } from '../src/datos/provincias.js';
import { PRODUCT } from '../src/datos/productos.js';
import { WORK } from '../src/datos/textos.js';
import * as M from '../src/motor/index.js';
import { advise, pending } from '../src/ia/asesor.js';
import { Host } from '../src/partida/anfitrion.js';
import { levelText } from '../src/ui/inicio.js';

const game = (cfg = {}) => M.newGame({ humans: ['COL'], ...cfg });
const rich = s => { Object.assign(s.countries.COL, { money: 500, res: 200 }); return s; };
const turn = (s, orders) => M.resolveTurn(s, { COL: orders }).state ?? s;

test('obras: la explotación, la fábrica y el polígono dan lo que prometen', () => {
  for (const [w, field] of [['ext', 'res'], ['fab', 'gross'], ['pol', 'cap']]) {
    const a = rich(game()), b = M.clone(a), at = 'col-antioquia'; b.provinces[at].works = [w];
    const read = s => (field === 'cap' ? M.capacity(s, 'COL') : M.economyReport(s, 'COL')[field]), base = M.workBase(at, w);
    if (w === 'pol') { b.provinces[at].works = ['pol', 'pol']; assert.ok(read(b) >= read(a) + Math.floor(2 * base)); } else assert.ok(read(b) - read(a) > base * 0.7, w);
  }
});
test('obras: cuestan dinero e industria, cada una encarece la siguiente y se levantan al terminar el turno', () => {
  const s = rich(game()), k = M.workCost(s, 'COL', 'ext'), o = { t: 'construir', prov: 'col-llanos', work: 'ext' };
  assert.equal(M.checkOrder(s, 'COL', o, []), null); assert.deepEqual(M.orderCost(s, 'COL', o), k); assert.ok(k.money > 0 && k.cap > 0);
  const h = Host.create({ humans: ['COL'] }); Object.assign(h.state.countries.COL, { money: 100, res: 50 }); assert.ok(h.addOrder('COL', o).ok); h.finish('COL'); h.resolve();
  assert.deepEqual(h.state.provinces['col-llanos'].works, ['ext']); assert.ok(M.workCost(h.state, 'COL', 'ext').money > k.money);
});
test('obras: huecos limitados, una por provincia y turno, y nunca en tierra ocupada', () => {
  const s = rich(game()), o = { t: 'construir', prov: 'col-llanos', work: 'fab' };
  assert.match(M.checkOrder(s, 'COL', o, [o]), /Una obra/); assert.equal(M.slotsOf('col-bogota'), M.slotsOf('col-llanos') + 1);
  s.provinces['col-llanos'].works = ['ext', 'ext']; assert.match(M.checkOrder(s, 'COL', o, []), /huecos/);
  s.provinces['ven-zulia'].occupier = 'COL'; M.invalidateHoldings(s); assert.match(M.checkOrder(s, 'COL', { ...o, prov: 'ven-zulia' }, []), /anexionarla/);
  assert.match(M.checkOrder(s, 'COL', { ...o, prov: 'per-loreto' }, []), /No controlas/); assert.ok(M.checkOrder(s, 'COL', { ...o, work: 'casino' }, []));
});
test('obras: una fábrica sin materia prima se para, y especializar la provincia rinde más', () => {
  const s = game(); for (const p of M.HOME.COL) s.provinces[p].works = ['fab', 'fab']; s.countries.COL.res = 0;
  const r = M.economyReport(s, 'COL'); assert.ok(r.run < 1 && r.made > 0); assert.ok(r.res >= -0.05, 'nunca consume lo que no hay');
  const one = M.worksOf(game(), 'col-llanos', ['ext']).ext; assert.ok(M.worksOf(game(), 'col-llanos', ['ext', 'ext']).ext > one * 2.1); assert.ok(Math.abs(M.worksOf(game(), 'col-llanos', ['ext', 'fab']).ext - one) < 1e-9);
});
test('obras: el asalto se lleva la última y el resto pasa a quien conquista', () => {
  const s = game(); s.provinces['ven-zulia'].works = ['ext', 'fab']; M.declareWar(s, 'COL', 'VEN'); M.conquer(s, 'ven-zulia', 'COL');
  assert.deepEqual(s.provinces['ven-zulia'].works, ['ext']); assert.ok(M.nationWorks(s, 'COL').ext > 0); assert.equal(M.nationWorks(s, 'VEN').ext, 0);
});
test('productos: las provincias tienen un producto y su obra tiene nombre', () => {
  for (const p of PROVINCE_LIST) { assert.ok(PRODUCT[p.id]?.name, p.id); assert.ok(WORK.ext.of(p.id)); } assert.equal(PRODUCT['col-antioquia'].name, 'café'); assert.equal(Object.keys(PRODUCT).length, Object.keys(PROVINCES).length);
});

test('dificultad: los rivales necesitan más puntos que la persona, sin tocar lo que reciben', () => {
  /* La ayuda es solo para personas, está a la vista y baja de nivel en nivel */
  for (const k of ['income', 'defense']) { const l = Object.values(DIFFICULTIES).map(d => d.boon[k]); assert.deepEqual([...l].sort((a, b) => b - a), l, k); } for (const d in DIFFICULTIES) { const g = game({ difficulty: d }), m = (s, c) => M.mods(s, c), bare = M.clone(g); bare.config.boon = null; assert.ok(Math.abs(m(g, 'COL').income - (m(bare, 'COL').income ?? 0) - DIFFICULTIES[d].boon.income) < 1e-9); assert.deepEqual(m(g, 'PER'), m(bare, 'PER'), 'la máquina no recibe nada'); assert.ok(levelText(d).includes(`ingresas un ${Math.round(100 * DIFFICULTIES[d].boon.income)} % más`) && levelText(d).includes(`defienden un ${Math.round(100 * DIFFICULTIES[d].boon.defense)} % mejor`)); }
  const margins = Object.values(DIFFICULTIES).map(d => d.margin); assert.deepEqual([...margins].sort((a, b) => b - a), margins); assert.ok(margins.at(-1) > 0);
  const s = game({ difficulty: 'principiante' }), e = game({ difficulty: 'extremo' }); assert.equal(M.goalOf(s, 'COL'), B.goal); assert.equal(M.goalOf(s, 'PER'), B.goal + DIFFICULTIES.principiante.margin); assert.equal(M.goalOf(e, 'PER'), B.goal + DIFFICULTIES.extremo.margin);
  for (const c in s.countries) for (const k of ['money', 'res', 'dev', 'air', 'navy']) assert.deepEqual(s.countries[c][k], e.countries[c][k]);
  assert.equal(M.goalOf(M.newGame({ humans: [], difficulty: 'principiante' }), 'PER'), B.goal, 'entre máquinas no hay ventaja');
});
test('dificultad: en los turnos de calma ningún rival declara la guerra a la persona', () => {
  for (const c of ['SLV', 'BOL', 'URY']) { const h = Host.create({ humans: [c], difficulty: 'principiante' }), calm = h.state.config.calm; assert.ok(calm > 0); while (h.state.turn <= calm && !h.state.over) { h.finish(c); h.resolve(); } assert.ok(!h.state.log.some(e => (e.kind === 'guerra' || e.kind === 'traicion') && e.who[1] === c)); }
});
test('dificultad: con el cupo de guerras lleno nadie abre otra contra la persona, y al aliado que no pudo acudir no se le culpa', () => {
  for (const c of ['BRA', 'BOL']) { const h = Host.create({ humans: [c], difficulty: 'principiante' }); assert.equal(h.state.config.foes, 1); for (let i = 0; i < 22 && !h.state.over; i++) { h.finish(c); h.resolve(); const s = h.state; assert.ok(M.enemies(s, c).filter(x => M.rel(s, c, x).war.by === x).length <= 1, `${c}, turno ${s.turn}`); } }
  const s = game({ difficulty: 'principiante' }); s.turn = 10; M.sign(s, 'PER', 'ECU', 'alianza'); M.declareWar(s, 'COL', 'VEN'); s.calls = []; assert.match(M.warCheck(s, 'ECU', 'COL'), /guerras abiertas/); assert.equal(M.warCheck(s, 'COL', 'ECU'), null, 'la persona sí puede declararlas');
  M.declareWar(s, 'COL', 'PER'); assert.ok(!s.calls.some(k => k.to === 'ECU'), 'no se le pide lo imposible');
  s.calls.push({ by: 'PER', to: 'ECU', against: 'COL', until: s.turn }); M.diplomacyTick(s); assert.equal(M.rel(s, 'PER', 'ECU').treaty, 'alianza');
});
test('gabinete: todo lo que aconseja es legal, no cambia la partida y nunca es empezar una guerra', () => {
  const h = Host.create({ humans: ['COL'], difficulty: 'normal' });
  for (let i = 0; i < 6; i++) {
    const s = h.state, was = M.stateHash(s), tips = advise(s, 'COL'); assert.equal(M.stateHash(s), was); assert.ok(tips.length, 'algo habrá que hacer');
    assert.ok(tips.every(t => t.orders.every(o => !['guerra', 'romper', 'espiar'].includes(o.t))));
    for (const t of pending(s, 'COL', tips, [])) if (pending(s, 'COL', [t], h.orders.COL).length) for (const o of t.orders) h.addOrder('COL', o);
    assert.ok(h.orders.COL.length); assert.equal(pending(s, 'COL', tips, h.orders.COL).filter(t => t.orders.every(o => h.orders.COL.some(x => JSON.stringify(x) === JSON.stringify(o)))).length, 0); h.finish('COL'); h.resolve();
  }
});
test('guardado: una partida de antes de las obras se puede continuar', () => {
  const h = Host.create({ humans: ['COL'] }), old = JSON.parse(h.save()); old.state.v = 4; delete old.state.config.margin; for (const p in old.state.provinces) delete old.state.provinces[p].works;
  const g = Host.load(JSON.stringify(old)); assert.equal(g.state.v, M.VERSION); g.finish('COL'); g.resolve(); assert.equal(g.state.turn, 2); assert.ok(Number.isFinite(M.goalOf(g.state, 'PER')));
});
