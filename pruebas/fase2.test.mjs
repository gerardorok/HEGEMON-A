import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/motor/index.js';
import { B } from '../src/datos/balance.js';
import { NATIONS } from '../src/datos/naciones.js';
import { TECH_LIST, TECHS, BRANCHES } from '../src/datos/tecnologias.js';
import { SECRETS } from '../src/datos/secretos.js';
import { MODS, headline, DEAL, OP } from '../src/datos/textos.js';
import { PROVINCES } from '../src/datos/provincias.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { Host } from '../src/partida/anfitrion.js';

const game = (cfg = {}) => M.newGame({ humans: ['COL'], ...cfg });
const troops = (s, pid, n) => { s.provinces[pid].troops = n; };
const turn = (s, orders = {}) => M.resolveTurn(s, orders).state;
const play = (s, orders) => { const r = M.resolveTurn(s, orders); assert.deepEqual(r.rejected, {}, 'órdenes válidas'); return r; };
const rich = (s, ...ids) => { for (const c of ids) Object.assign(s.countries[c], { money: 500, res: 200 }); return s; };
const atWar = (a = 'COL', b = 'VEN') => { const s = game({ humans: [a] }); s.turn = 3; M.declareWar(s, a, b); s.calls = []; return s; };
const befriend = (s, a, b, trust = 85) => { M.sign(s, a, b, 'alianza'); M.rel(s, a, b).trust = trust; return s; };

/* ── Carácter nacional ── */
test('naciones: cada país tiene especialidad, pasiva buena, pasiva mala y habilidad propia, y nada queda sin describir', () => {
  const names = new Set();
  for (const c of COUNTRY_IDS) {
    const n = NATIONS[c]; assert.ok(n.spec && n.good.name && n.bad.name && n.power.name, c); names.add(n.power.name);
    for (const m of [n.good.mods, n.bad.mods, n.power.mods || {}, n.power.curse || {}]) for (const k in m) assert.ok(MODS[k], `${c}: falta describir ${k}`);
    assert.ok(n.power.wait > n.power.turns, c + ': la habilidad no puede estar siempre activa');
    assert.ok(n.power.mods || n.power.now || n.power.curse || n.power.trust, c + ': la habilidad no hace nada');
  }
  assert.equal(names.size, COUNTRY_IDS.length);
  for (const t of TECH_LIST) for (const k in t.mods) assert.ok(MODS[k], `${t.id}: falta describir ${k}`);
});
test('pasivas: cuentan de verdad, crecen con los avances y se pierden con la capital', () => {
  const s = game(), r = M.economyReport(s, 'PRY'); assert.ok(r.extra > 0, 'Itaipú ya da dinero'); assert.equal(M.pride(s, 'PRY'), 1);
  s.countries.PRY.techs = ['tie0', 'air0', 'int0']; assert.equal(M.pride(s, 'PRY'), 2);
  const r2 = M.economyReport(s, 'PRY'); assert.ok(r2.extra > r.extra * 1.3); assert.ok(Math.abs(M.mod(s, 'PRY', 'trade')) < 0.15, 'la mala se corrige');
  Object.assign(s.provinces[M.CAPITAL.PRY], { occupier: 'ARG' }); M.invalidateHoldings(s); assert.equal(M.pride(s, 'PRY'), 0); assert.equal(M.mod(s, 'PRY', 'income'), 0);
  const g = game(); assert.ok(M.defensePower(g, 'gtm-altiplano').power > M.defensePower(g, 'per-cusco').power * 0.5); assert.ok(M.defensePower(g, 'gtm-altiplano').factors.caracter > 1.2);
  assert.equal(M.checkOrder(g, 'BOL', { t: 'equipar', arm: 'navy', n: 1 }), 'Sin costa propia no hay astilleros.');
});
test('habilidad: exige condición, dura lo que dice y hay que esperar para repetirla', () => {
  let s = rich(game(), 'COL'); const o = { t: 'habilidad' }; troops(s, 'col-guajira', 20); troops(s, 'ven-zulia', 9);
  const parts = [{ from: 'col-guajira', n: 19 }], before = M.forecast(s, 'COL', 'ven-zulia', parts).attack.power, after = M.forecast(M.preview(s, 'COL', [o]), 'COL', 'ven-zulia', parts).attack.power;
  assert.ok(after > before * 1.15);
  const r = play(s, { COL: [{ t: 'guerra', target: 'VEN' }, o, { t: 'atacar', from: 'col-guajira', to: 'ven-zulia', n: 19 }] }); s = r.state;
  assert.equal(r.events.find(e => e.kind === 'batalla').A, M.round1(after), 'la habilidad ya cuenta en el combate de ese turno');
  assert.ok(M.boosted(s, 'COL')); assert.match(M.checkOrder(s, 'COL', o), /Estará lista/); s = turn(s); assert.ok(!M.boosted(s, 'COL'));
  while (s.turn < 1 + NATIONS.COL.power.wait) s = turn(s); assert.equal(M.checkOrder(s, 'COL', o), null);
  assert.equal(M.checkOrder(game(), 'HTI', o), 'Solo se puede usar en guerra.'); assert.equal(M.checkOrder(game(), 'ARG', o), 'Elige sobre qué país.');
});
test('habilidad: Panamá deja sin comercio a quien elija', () => {
  const s = rich(game(), 'PAN'); M.sign(s, 'COL', 'ECU', 'comercio'); assert.ok(M.economyReport(s, 'COL').trade > 0);
  const n = play(s, { PAN: [{ t: 'habilidad', target: 'COL' }] }).state; assert.equal(M.economyReport(n, 'COL').trade, 0); assert.ok(M.economyReport(n, 'ECU').trade > 0);
  assert.ok(M.economyReport(turn(n), 'COL').trade > 0, 'solo dura dos turnos');
});

/* ── Tecnología ── */
test('tecnología: un proyecto a la vez, con requisitos, plazo y caminos que se excluyen', () => {
  let s = rich(game(), 'COL'); const go = id => ({ t: 'investigar', id });
  assert.equal(TECH_LIST.length, 24); for (const b in BRANCHES) assert.equal(TECH_LIST.filter(t => t.branch === b).length, 3);
  assert.match(M.checkOrder(s, 'COL', go('tieA')), /Antes hace falta/); assert.match(M.checkOrder(s, 'COL', go('dip0')), /Requiere Diplomacia de nivel 1/);
  const q = M.quality(s, 'COL'); s = play(s, { COL: [go('tie0')] }).state; assert.match(M.checkOrder(s, 'COL', go('air0')), /están con/);
  for (let i = 1; i < TECHS.tie0.time; i++) { assert.ok(!M.hasTech(s, 'COL', 'tie0')); s = turn(s); }
  assert.ok(M.hasTech(s, 'COL', 'tie0')); assert.ok(M.quality(s, 'COL') > q);
  s.countries.COL.money = 500; s = play(s, { COL: [go('tieA')] }).state; for (let i = 1; i < TECHS.tieA.time; i++) s = turn(s);
  assert.ok(M.hasTech(s, 'COL', 'tieA')); assert.match(M.checkOrder(s, 'COL', go('tieB')), /se excluyen/);
});

/* ── Aire y mar ── */
test('aire: apoya el ataque, la aviación ajena lo frena, y el pronóstico coincide con el combate', () => {
  const s = rich(atWar(), 'COL', 'VEN'); troops(s, 'col-guajira', 14); troops(s, 'ven-zulia', 8); s.countries.VEN.air = 0; s.countries.VEN.navy = 0;
  const parts = [{ from: 'col-guajira', n: 13 }], ground = M.forecast(s, 'COL', 'ven-zulia', parts), arms = { air: 4, navy: 0 }, air = M.forecast(s, 'COL', 'ven-zulia', parts, { arms });
  assert.ok(air.attack.power > ground.attack.power + 8);
  const orders = [{ t: 'atacar', from: 'col-guajira', to: 'ven-zulia', n: 13 }, { t: 'apoyo', arm: 'air', to: 'ven-zulia', n: 4 }];
  const b = play(s, { COL: orders }).events.find(e => e.kind === 'batalla'); assert.equal(b.A, M.round1(air.attack.power)); assert.equal(b.win, air.win); assert.equal(b.attackersLeft, air.attackersLeft);
  s.countries.VEN.air = 6; const met = M.forecast(s, 'COL', 'ven-zulia', parts, { arms }); assert.ok(met.attack.power < air.attack.power);
  const t = play(s, { COL: orders }); assert.ok(t.state.countries.COL.air < 4 && t.state.countries.VEN.air < 6, 'los dos pierden aviones'); assert.equal(t.events.find(e => e.kind === 'batalla').A, M.round1(met.attack.power));
  assert.match(M.checkOrder(s, 'COL', { t: 'apoyo', arm: 'air', to: 'ven-zulia', n: 1 }, [{ t: 'bombardeo', arm: 'air', to: 'ven-andes', n: 4 }]), /No quedan/);
  assert.match(M.checkOrder(rich(atWar('COL', 'ARG'), 'COL'), 'COL', { t: 'bombardeo', arm: 'air', to: M.CAPITAL.ARG, n: 1 }), /fuera del alcance/);
});
test('aire: la superioridad no garantiza la victoria y también defiende', () => {
  const s = rich(atWar(), 'COL', 'VEN'); troops(s, 'col-guajira', 3); troops(s, 'ven-zulia', 20); s.countries.VEN.air = 0; s.countries.COL.air = 6;
  assert.equal(M.forecast(s, 'COL', 'ven-zulia', [{ from: 'col-guajira', n: 2 }], { arms: { air: 6, navy: 0 } }).win, false);
  const hit = [{ t: 'atacar', from: 'ven-zulia', to: 'col-guajira', n: 14 }]; troops(s, 'col-guajira', 8); s.countries.COL.navy = s.countries.VEN.navy = 0;
  const cover = { t: 'apoyo', arm: 'air', to: 'col-guajira', n: 6 }, D = o => play(s, { VEN: hit, COL: o }).events.find(e => e.kind === 'batalla').D; assert.ok(D([cover]) > D([]) + 10);
  assert.ok(M.menace(s, 'COL', 'col-guajira', [cover]).hold >= M.menace(s, 'COL', 'col-guajira').hold);
});
test('aire: el bombardeo castiga después del combate; mar: el bloqueo corta el comercio', () => {
  const s = rich(atWar(), 'COL', 'VEN'); s.countries.VEN.air = 0; s.countries.COL.air = 5; troops(s, 'ven-zulia', 9);
  const say = M.bombardPower(s, 'COL', 'ven-zulia', 5), n = play(s, { COL: [{ t: 'bombardeo', arm: 'air', to: 'ven-zulia', n: 5 }] }).state; assert.ok(say.kill > 1); assert.equal(n.provinces['ven-zulia'].troops, 9 - say.kill); assert.ok(M.isDisputed(n, 'ven-zulia'));
  M.sign(s, 'VEN', 'BRA', 'comercio'); s.countries.VEN.navy = 1; s.countries.COL.navy = 5; assert.ok(M.blockadePower(s, 'COL', 'VEN', 5).works);
  const free = turn(s).countries.VEN.money, cut = play(s, { COL: [{ t: 'bloqueo', arm: 'navy', target: 'VEN', n: 5 }] }).state.countries.VEN.money; assert.ok(cut < free);
  assert.match(M.checkOrder(rich(atWar('CHL', 'BOL'), 'CHL'), 'CHL', { t: 'bloqueo', arm: 'navy', target: 'BOL', n: 1 }), /puertos/);
});

/* ── Inteligencia ── */
test('espionaje: el resultado se conoce antes, depende de los dos servicios y descubrirlo cuesta', () => {
  const s = rich(game(), 'COL', 'VEN'), op = o => ({ t: 'espiar', op: o, target: 'VEN' });
  s.countries.COL.dev.int = 0; assert.equal(M.opForecast(s, 'COL', 'robo', 'VEN').result, 'fallido');
  const bad = play(s, { COL: [op('robo')] }); assert.ok(bad.events.some(e => e.kind === 'escandalo' && !e.to)); assert.ok(M.rel(bad.state, 'COL', 'VEN').trust < M.rel(s, 'COL', 'VEN').trust - 10); assert.ok(bad.state.countries.COL.reputation < 60);
  s.countries.COL.dev.int = 5; const f = M.opForecast(s, 'COL', 'robo', 'VEN'); assert.equal(f.result, 'limpio');
  const good = play(s, { COL: [op('robo')] }); assert.ok(good.events.some(e => e.kind === 'misterio' && e.to[0] === 'VEN' && !e.who.includes('COL')), 'la víctima no sabe quién fue'); assert.ok(good.state.countries.VEN.money < turn(s).countries.VEN.money);
  assert.equal(M.spyGuard(good.state, 'VEN'), M.spyGuard(s, 'VEN') + B.ops.alert - 1, 'se pone en guardia unos turnos');
  const know = play(s, { COL: [op('informe')] }).state; assert.ok(M.informed(know, 'COL', 'VEN')); assert.ok(!M.informed(s, 'COL', 'VEN'));
  M.sign(s, 'VEN', 'CUB', 'alianza'); const split = play(s, { COL: [op('discordia')] }).state; assert.ok(M.rel(split, 'VEN', 'CUB').trust < M.rel(turn(s), 'VEN', 'CUB').trust - 10);
  s.countries.VEN.study = { id: 'eco0', left: 2 }; const sab = play(s, { COL: [op('sabotaje')] }).state; assert.equal(sab.countries.VEN.study.left, 3); assert.ok(M.capacity(sab, 'VEN') < M.capacity(s, 'VEN'));
});

/* ── Alianzas, favores y confianza ── */
test('confianza: sube mientras se cumple lo firmado y manda en lo que rinde cada acuerdo', () => {
  let s = game(); M.sign(s, 'COL', 'PAN', 'alianza'); M.sign(s, 'COL', 'PAN', 'comercio'); M.rel(s, 'COL', 'PAN').trust = 58; const t0 = M.rel(s, 'COL', 'PAN').trust, v0 = M.tradeValue(s, 'COL', 'PAN');
  const list = [t0]; for (let i = 0; i < 10; i++) { s = turn(s); list.push(M.rel(s, 'COL', 'PAN').trust); } for (let i = 1; i < list.length; i++) assert.ok(list[i] >= list[i - 1]);
  assert.equal(M.bond(s, 'COL', 'PAN'), 4, 'llega a hermandad'); assert.ok(M.tradeValue(s, 'COL', 'PAN') > v0);
  const why = M.trustGoal(s, 'COL', 'PAN'); assert.ok(why.parts.some(p => p[0] === 'Turnos cumpliendo lo firmado' && p[1] > 10));
  const w = atWar('COL', 'ECU'); M.sign(w, 'PER', 'ECU', 'alianza'); M.declareWar(w, 'PER', 'COL'); troops(w, 'per-loreto', 20); const help = t => { M.rel(w, 'PER', 'ECU').trust = t; return M.defensePower(w, 'ecu-oriente', { against: 'COL' }).factors.apoyo; };
  assert.equal(help(10), 0); assert.ok(help(90) > help(50) && help(50) > 0);
});
test('favores: se piden dinero, recursos y tropas, quedan apuntados y tienen límite', () => {
  const s = befriend(rich(game(), 'COL', 'PER'), 'COL', 'PER'), ask = (kind, terms = {}) => { const r = M.applyCommand(s, 'COL', { t: 'proponer', to: 'PER', kind, terms }); return r.ok ? M.applyCommand(s, 'PER', { t: 'responder', id: r.proposal.id, accept: true }) && null : r.error; };
  const m = s.countries.COL.money, army = M.armyOf(s, 'COL') + M.armyOf(s, 'PER'); assert.equal(ask('dinero'), null); assert.ok(s.countries.COL.money > m); assert.equal(m + 500, s.countries.COL.money + s.countries.PER.money); assert.equal(M.owes(s, 'COL', 'PER'), 1);
  assert.match(ask('tropas'), /volver a pedir/); s.turn += B.favor.wait; const was = s.provinces['col-guajira'].troops; assert.equal(ask('tropas', { prov: 'col-guajira' }), null); assert.ok(s.provinces['col-guajira'].troops > was, 'llegan donde se pidieron'); assert.equal(M.armyOf(s, 'COL') + M.armyOf(s, 'PER'), army);
  s.turn += B.favor.wait; assert.match(ask('recursos'), /Ya le deben/); M.applyCommand(s, 'COL', { t: 'ayuda', to: 'PER' }); assert.equal(M.owes(s, 'COL', 'PER'), 1, 'ayudar salda la deuda'); assert.equal(ask('recursos'), null);
  assert.match(M.treatyCheck(s, 'COL', 'VEN', 'tropas'), /aliado/); M.rel(s, 'COL', 'PER').trust = 45; s.turn += 9; assert.match(M.treatyCheck(s, 'COL', 'PER', 'tropas'), /confianza/);
});
test('favores: negarse a devolver uno se paga con confianza', () => {
  const s = befriend(rich(game(), 'COL', 'PER'), 'COL', 'PER'); M.applyCommand(s, 'PER', { t: 'ayuda', to: 'COL' }); assert.equal(M.owes(s, 'COL', 'PER'), 1);
  const r = M.applyCommand(s, 'PER', { t: 'proponer', to: 'COL', kind: 'dinero' }), before = M.rel(s, 'COL', 'PER').trust; M.applyCommand(s, 'COL', { t: 'responder', id: r.proposal.id, accept: false });
  assert.ok(M.rel(s, 'COL', 'PER').trust < before); assert.equal(M.owes(s, 'COL', 'PER'), 0); assert.ok(s.log.some(e => e.kind === 'negativa' && e.debt));
});
test('alianzas: se puede pedir apoyo en la propia guerra, y prometerlo sin cumplir rompe la alianza', () => {
  const s = atWar('COL', 'VEN'); befriend(s, 'COL', 'BRA'); const r = M.applyCommand(s, 'COL', { t: 'proponer', to: 'BRA', kind: 'guerra', terms: { against: 'VEN' } }); assert.ok(r.ok, r.error); M.applyCommand(s, 'BRA', { t: 'responder', id: r.proposal.id, accept: true });
  assert.ok(s.calls[0].pledged); const kept = turn(s, { BRA: [{ t: 'guerra', target: 'VEN' }] }); assert.ok(M.atWar(kept, 'BRA', 'VEN')); assert.ok(M.allied(kept, 'COL', 'BRA')); assert.equal(M.owes(kept, 'COL', 'BRA'), 1);
  let n = s; for (let i = 0; i < 3; i++) n = turn(n); assert.ok(!M.allied(n, 'COL', 'BRA')); assert.ok(n.countries.BRA.reputation < 60);
});
test('alianzas: una IA que promete entrar en la guerra, entra', () => {
  const h = Host.create({ humans: ['COL'], difficulty: 'normal' }), s = h.state; s.turn = 4; M.declareWar(s, 'COL', 'VEN'); s.calls = []; befriend(s, 'COL', 'BRA', 100); Object.assign(M.rel(s, 'BRA', 'VEN'), { trust: 10, treaty: null }); M.rel(s, 'COL', 'BRA').asked = {}; for (const x of M.enemies(s, 'BRA')) M.rel(s, 'BRA', x).war = null;
  s.countries.BRA.stats.aid = 0; M.rel(s, 'COL', 'BRA').favor = 2; assert.equal(M.owes(s, 'BRA', 'COL'), 2);
  const r = h.command('COL', { t: 'proponer', to: 'BRA', kind: 'guerra', terms: { against: 'VEN' } }); assert.ok(r.ok, r.error); assert.equal(r.accepted, true, JSON.stringify(r.verdict)); h.resolve(); assert.ok(M.atWar(h.state, 'BRA', 'VEN'));
});

/* ── Dinero ── */
test('negocios: tres ofertas por turno que cambian, con cobro condicionado', () => {
  let s = rich(game(), 'COL'); const a = M.dealOffers(s, 'COL').map(o => o.id), b = M.dealOffers({ ...s, turn: 2 }, 'COL').map(o => o.id); assert.equal(a.length, 3); assert.notDeepEqual(a, b); assert.deepEqual(M.dealOffers(M.clone(s), 'COL').map(o => o.id), a);
  assert.ok(M.checkOrder(s, 'COL', { t: 'negocio', id: 'nada' })); for (const id of M.DEAL_IDS) assert.ok(DEAL[id], id);
  const find = id => { for (let t = 1; t < 60; t++) { const o = M.dealOffers({ ...s, turn: t }, 'COL').find(o => o.id === id); if (o) { s.turn = t; return o; } } };
  const o = find('turismo'), base = turn(s), n = play(s, { COL: [{ t: 'negocio', id: 'turismo' }] }).state; assert.ok(Math.abs(base.countries.COL.money - n.countries.COL.money - o.money) < 0.11); assert.equal(n.countries.COL.deals.length, 1);
  let ok = n, no = M.clone(n); M.declareWar(no, 'VEN', 'COL'); for (let i = 0; i < o.turns; i++) { ok = turn(ok); no = turn(no); }
  assert.ok(ok.log.some(e => e.kind === 'cobro' && e.ok && e.n === o.pay)); assert.ok(no.log.some(e => e.kind === 'cobro' && !e.ok), 'con guerra no hay turistas'); assert.equal(ok.countries.COL.stats.deals, 1);
});
test('mercado: vender baja el precio, comprar lo sube, y ocupar una provincia deja botín', () => {
  const s = rich(game(), 'COL', 'BRA', 'MEX'), p = o => play(s, { COL: [o], BRA: [o], MEX: [o] }).state.market.price; assert.ok(p({ t: 'vender', n: 10 }) < p({ t: 'comprar', n: 10 }));
  const w = rich(atWar(), 'COL', 'VEN'); troops(w, 'col-guajira', 30); troops(w, 'ven-zulia', 1); const e = play(w, { COL: [{ t: 'atacar', from: 'col-guajira', to: 'ven-zulia', n: 25 }] }).events.find(e => e.kind === 'batalla'); assert.equal(e.loot, M.round1(PROVINCES['ven-zulia'].eco * B.loot));
});

/* ── Objetivos secretos y presión sobre el líder ── */
test('secretos: cada país tiene el suyo, se cumple solo una vez y queda ganado', () => {
  const s = game(); for (const c of COUNTRY_IDS) { const x = s.countries[c].secret; assert.ok(SECRETS[x.id]?.does({ ...x, t: 'X', p: 'Y' }), c); const [v, n] = M.secretProgress(s, c); assert.ok(v < n, `${c} ya lo tendría cumplido: ${x.id}`); }
  assert.notDeepEqual(COUNTRY_IDS.map(c => game({ seed: 1 }).countries[c].secret.id), COUNTRY_IDS.map(c => game({ seed: 2 }).countries[c].secret.id));
  s.countries.COL.secret = { id: 'colchon', n: 50, done: null }; s.countries.COL.money = 300; const before = M.scoreOf(s, 'COL').total, n = turn(s); assert.equal(n.countries.COL.secret.done, 1); assert.ok(M.scoreOf(n, 'COL').parts.some(p => p.k === 'secreto' && p.pts === B.secret)); assert.ok(before < 70);
  n.countries.COL.money = 0; const t = turn(n); assert.equal(t.countries.COL.secret.done, 1); assert.equal(t.log.filter(e => e.kind === 'secreto' && e.who[0] === 'COL').length, 1);
});
test('líder: quien va primero pierde la confianza de los que no son sus aliados y atacarlo no mancha', () => {
  const s = game(); s.config.margin = 0; s.turn = 6; s.scores[5] = Object.fromEntries(COUNTRY_IDS.map(c => [c, c === 'CHL' ? 66 : 10])); assert.equal(M.front(s).c, 'CHL'); assert.ok(M.pressure(s, 'CHL') > 0.8); assert.equal(M.pressure(s, 'COL'), 0);
  M.sign(s, 'CHL', 'ECU', 'alianza'); const goal = x => M.trustGoal(s, 'CHL', x).parts.find(p => p[0].startsWith('Recelo'))?.[1] ?? 0; assert.ok(goal('PER') < -15); assert.equal(goal('ECU'), 0, 'sus aliados no recelan');
  const a = M.clone(s), b = M.clone(s); M.declareWar(a, 'BOL', 'CHL'); M.declareWar(b, 'BOL', 'PER'); assert.ok(a.countries.BOL.reputation > b.countries.BOL.reputation + 3);
});
test('textos: todo lo que ocurre en una partida tiene titular, sin huecos', () => {
  const h = Host.create({ humans: [], difficulty: 'experto', variant: 5 }), kinds = new Set(); while (!h.state.over) h.resolve();
  for (const e of h.state.log) { kinds.add(e.kind); for (const me of [e.who?.[0], e.who?.[1], null]) { const t = headline(e, me); assert.ok(t.title && t.title !== e.kind, e.kind); assert.doesNotMatch(t.title + t.body, /undefined|null|NaN|\[object/, `${e.kind}: ${t.title} — ${t.body}`); } }
  for (const k of ['habilidad', 'avance', 'negocio', 'cobro', 'operacion', 'escandalo', 'favor', 'secreto']) assert.ok(kinds.has(k), 'no apareció: ' + k); assert.ok(OP.robo);
});
