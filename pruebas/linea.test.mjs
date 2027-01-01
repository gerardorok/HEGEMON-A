/* Fase 5: salas en línea. La sala se prueba con un reloj de mentira; el servidor, con peticiones de verdad. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import * as M from '../src/motor/index.js';
import { Host } from '../src/partida/anfitrion.js';
import { ORDER_KINDS, readCommand, readOrders, tidyText } from '../src/partida/entrada.js';
import { Room, SEATS, TIMES } from '../src/partida/sala.js';
import { plansFor, viewFor } from '../src/partida/vista.js';
import { decide } from '../src/ia/estratega.js';
import { serve } from '../servidor.mjs';

let serial = 0; const key = () => { serial++; return Array.from({ length: 5 }, (_, i) => M.keyed(`${serial}/${i}`).toString(16).padStart(8, '0')).join('').slice(0, 36); };
const room = (cfg = {}) => new Room({ code: 'PRUEB', key, now: 0, ...cfg }), ok = r => { assert.equal(r.status, 200, r.body.error); return r.body; }, bad = (r, re, status) => { assert.equal(r.body.ok, false); assert.match(r.body.error, re); if (status) assert.equal(r.status, status); };
const sit = (r, name, c) => { const x = r.seat(ok(r.join(name, c, 0)).token); r.online(x, true, 0); return x; };
const table = (cs = ['COL', 'VEN', 'BRA'], cfg) => { const r = room(cfg), l = cs.map((c, i) => sit(r, 'P' + i, c)); ok(r.act(l[0], 'empezar', {}, 0)); return [r, ...l]; };
const end = (r, x, done = true) => r.act(x, 'terminar', { turn: r.host.state.turn, done }, 0), give = (r, x, list) => r.act(x, 'ordenes', { turn: r.host.state.turn, list }, 0);

test('sala: se entra, se elige país y solo quien la creó cambia las reglas y empieza', () => {
  const r = room(), a = sit(r, 'Ana', 'COL'), b = sit(r, 'ana', 'COL'); assert.ok(a.boss && !b.boss); assert.equal(b.name, 'ana 2', 'dos personas no se llaman igual'); assert.equal(b.c, null, 'el país ya estaba tomado');
  bad(r.act(b, 'pais', { c: 'COL' }, 0), /ya lo eligió/, 409); bad(r.act(b, 'pais', { c: '__proto__' }, 0), /ya lo eligió/); bad(r.act(b, 'reglas', { difficulty: 'extremo' }, 0), /quien creó/, 403); bad(r.act(b, 'empezar', {}, 0), /quien creó/); bad(r.act(a, 'empezar', {}, 0), /no ha elegido país/);
  ok(r.act(b, 'pais', { c: 'VEN' }, 0)); ok(r.act(a, 'reglas', { difficulty: 'experto', setup: { goal: 55, seconds: 0, inventada: 1 }, open: true }, 0)); assert.equal(r.difficulty, 'experto'); assert.deepEqual(r.setup, { goal: 55, seconds: 300 }, 'en línea siempre hay reloj'); assert.equal(room().setup.seconds, 180);
  ok(r.act(a, 'empezar', {}, 0)); const s = r.host.state; assert.deepEqual(s.config.humans, ['COL', 'VEN']); assert.equal(s.config.goal, 55); assert.ok(s.countries.COL.human && s.countries.VEN.human && !s.countries.VEN.ai); bad(r.join('Tarde', 'PER', 0), /ya empezó/, 409);
  const full = room(); for (let i = 0; i < SEATS; i++) sit(full, 'P', COUNTRY_IDS[i]); bad(full.join('Trece', 'URY', 0), /llena/); ok(full.act(full.seats[0], 'empezar', {}, 0)); assert.equal(full.host.state.config.humans.length, 12);
});
test('sala: quien la creó puede sacar a alguien, y si se va manda otra persona', () => {
  const r = room(), a = sit(r, 'Ana', 'COL'), b = sit(r, 'Beto', 'VEN'), c = sit(r, 'Ceci', 'PER'); bad(r.act(b, 'sacar', { id: c.id }, 0), /No puedes/); ok(r.act(a, 'sacar', { id: b.id }, 0)); assert.equal(r.seat(b.token), null); assert.equal(r.seats.length, 2);
  r.online(a, false, 0); assert.ok(!r.tick(TIMES.grace - 1)); assert.ok(r.tick(TIMES.grace + 1)); assert.ok(c.boss && !a.boss, 'hereda la sala quien sigue conectado'); assert.ok(r.tick(TIMES.seat + 1)); assert.equal(r.seats.length, 1, 'y el sitio vacío se libera'); ok(r.act(c, 'salir', {}, 0)); assert.ok(r.stale(0));
});
test('sala: el turno se cierra cuando terminan todos o cuando se acaba el tiempo', () => {
  const [r, a, b, c] = table(); assert.equal(r.deadline, 180e3); ok(end(r, a)); ok(end(r, b)); assert.ok(!r.tick(1000), 'falta uno'); ok(end(r, b, false)); ok(end(r, c)); assert.ok(!r.tick(1000), 'se arrepintió'); ok(end(r, b)); assert.ok(r.tick(2000)); assert.equal(r.host.state.turn, 2); assert.equal(r.deadline, 182e3); assert.equal(r.host.ready.size, 0);
  ok(give(r, a, [{ t: 'reclutar', prov: M.CAPITAL.COL, n: 1 }])); assert.ok(!r.tick(181e3)); assert.ok(r.tick(182e3)); assert.equal(r.host.state.turn, 3); assert.equal(r.host.lastPlan.COL.length, 1, 'valen las órdenes que había'); bad(r.act(a, 'ordenes', { turn: 2, list: [] }, 0), /ya se cerró/, 409);
});
test('desconexión: unos segundos no cuentan, después gobierna un regente, y al volver el país sigue siendo suyo', () => {
  const [r, a, b] = table(['COL', 'VEN']); r.online(b, false, 1000); ok(end(r, a)); assert.ok(!r.tick(1000 + TIMES.grace - 1), 'se le espera'); assert.ok(r.view(a, 2000).people[1].on); assert.ok(r.tick(1000 + TIMES.grace)); assert.equal(r.host.state.turn, 2); assert.ok(!r.view(a, 60e3).people[1].on);
  assert.ok(r.host.lastPlan.VEN.length, 'el regente gobierna'); for (const o of r.host.lastPlan.VEN) assert.ok(!['guerra', 'sancionar', 'espiar', 'contratar'].includes(o.t)); assert.ok(r.host.state.countries.VEN.human && !r.host.state.countries.VEN.ai);
  r.online(b, true, 90e3); const mine = [{ t: 'invertir', area: 'eco' }]; r.host.state.countries.VEN.money = 200; ok(give(r, b, mine)); r.online(b, false, 91e3); ok(end(r, a)); assert.ok(r.tick(91e3 + TIMES.grace)); assert.deepEqual(r.host.lastPlan.VEN, mine, 'si dejó órdenes, se cumplen las suyas');
  r.online(a, false, 200e3); const t = r.host.state.turn, left = r.deadline - (200e3 + TIMES.grace); assert.ok(r.tick(200e3 + TIMES.grace)); assert.equal(r.deadline, null, 'sin nadie, el reloj se para'); assert.ok(!r.tick(9e6)); assert.equal(r.host.state.turn, t); r.online(b, true, 9e6); assert.ok(r.tick(9e6)); assert.ok(r.deadline >= 9e6 + Math.min(30e3, left)); assert.ok(!r.stale(9e6)); r.online(b, false, 9e6); assert.ok(r.stale(9e6 + TIMES.game + 1));
});
test('abandonar: el país pasa a la máquina y la partida sigue', () => {
  const [r, a, b, c] = table(); ok(r.act(b, 'salir', {}, 0)); const s = r.host.state; assert.deepEqual(s.config.humans, ['COL', 'BRA']); assert.ok(s.countries.VEN.ai.active && !s.countries.VEN.human); ok(end(r, a)); ok(end(r, c)); assert.ok(r.tick(10)); assert.ok(r.host.lastPlan.VEN); assert.match(r.chat.at(-1).text, /P1 dejó la partida/);
  ok(r.act(a, 'salir', {}, 0)); assert.ok(c.boss);
});
test('mensajes: a todos o a una sola persona, cortos, limpios y sin inundar', () => {
  const [r, a, b, c] = table(); ok(r.act(a, 'mensaje', { text: '  Hola\u202e\n\u0007 <b>a todos</b> ' }, 0)); ok(r.act(a, 'mensaje', { text: 'Vamos contra Brasil', to: b.id }, 1)); const seen = x => r.view(x, 0).chat.map(m => m.text);
  assert.deepEqual(seen(b), ['Hola <b>a todos</b>', 'Vamos contra Brasil']); assert.deepEqual(seen(c), ['Hola <b>a todos</b>'], 'lo privado no sale de los dos'); assert.equal(seen(a).length, 2); bad(r.act(a, 'mensaje', { text: ' \n ' }, 2), /Escribe/); bad(r.act(a, 'mensaje', { text: 'x', to: 99 }, 2), /ya no está/);
  ok(r.act(a, 'mensaje', { text: 'x'.repeat(999) }, 2)); assert.equal(r.chat.at(-1).text.length, 240); for (let i = 0; i < 3; i++) ok(r.act(a, 'mensaje', { text: 'hey' }, 3)); bad(r.act(a, 'mensaje', { text: 'hey' }, 4), /Más despacio/, 429); ok(r.act(a, 'mensaje', { text: 'hey' }, 20e3)); assert.equal(tidyText('a\ud83d', 9), 'a');
});

/* ── Trampas ── */
test('trampas: nadie recibe lo que no le toca saber', () => {
  const [r, a, b, c] = table(['COL', 'VEN', 'BRA']), s = r.host.state; for (let i = 0; i < 4; i++) { for (const x of [a, b, c]) ok(end(r, x)); r.tick(10 * (i + 1)); } const t = r.host.state; t.countries.VEN.money = 1234.5; t.countries.VEN.study = { id: 'eco0', left: 2 }; ok(give(r, b, [{ t: 'reclutar', prov: M.CAPITAL.VEN, n: 1 }]));
  const g = r.game(a), text = JSON.stringify(g); assert.ok(!('sealed' in g.state.config)); assert.ok(t.config.sealed && !text.includes(String(t.config.sealed))); assert.ok(!text.includes('1234.5')); const v = g.state.countries.VEN; assert.equal(v.study, null); if (!t.countries.VEN.secret.done) assert.deepEqual(v.secret, { id: 'reservado', done: null }); assert.deepEqual([v.intel, v.deals, v.stats], [{}, [], {}]); assert.deepEqual(g.plans, {}); for (const x of r.seats) assert.ok(!text.includes(x.token) && !JSON.stringify(r.view(a, 0)).includes(x.token));
  assert.deepEqual(g.state.countries.COL.secret, t.countries.COL.secret, 'lo propio sí'); for (const e of g.state.log) assert.ok(!e.to || e.to.includes('COL')); assert.ok(t.log.some(e => e.to && !e.to.includes('COL')));
  for (const k of COUNTRY_IDS) { const m = g.state.countries[k].ai?.memory; if (m) { assert.ok(!m.asked); if (m.plan) assert.ok([null, 'COL'].includes(m.plan.target)); } assert.equal(M.economyReport(g.state, k).gross, M.economyReport(t, k).gross, 'los ingresos son públicos y salen igual: ' + k); } assert.deepEqual(M.ranking(g.state), M.ranking(t), 'todos ven la misma clasificación');
  for (const p of Object.keys(t.provinces)) assert.deepEqual(g.state.provinces[p], t.provinces[p], 'y el mismo mapa');
  /* Con un informe vigente, se abre justo lo que promete el juego */
  t.countries.COL.intel.VEN = t.turn + 2; const k = r.game(a); assert.equal(k.state.countries.VEN.money, 1234.5); assert.ok(k.state.countries.VEN.secret.id !== 'reservado'); assert.deepEqual(k.plans.VEN, r.host.orders.VEN); const peek = a.peek; ok(give(r, b, [])); assert.ok(a.peek > peek, 'y se entera si cambia de planes'); assert.deepEqual(r.game(a).plans.VEN, []); assert.deepEqual(r.game(c).plans, {}); assert.ok(s);
  t.countries.COL.intel.PER = t.turn + 2; assert.deepEqual(plansFor(t, 'COL', r.host.orders).PER, decide(t, 'PER').orders);
});
test('trampas: lo que se ve sirve para decidir igual que el servidor', () => {
  const [r, a] = table(['COL', 'VEN']), t = r.host.state; for (let i = 0; i < 6; i++) { r.deadline = 0; r.tick(i + 1); } const s = r.host.state, v = viewFor(s, 'COL'); assert.ok(t);
  const list = decide(M.reading(s, () => { const k = M.clone(s); k.countries.COL.ai = { personality: 'comercial', difficulty: 'extremo', active: true, memory: {} }; return k; }), 'COL').orders; assert.ok(list.length); const x = M.sanitize(s, 'COL', list), y = M.sanitize(v, 'COL', list); assert.deepEqual(y.ok, x.ok);
  const at = Object.keys(s.provinces).filter(p => M.controller(s, p) !== 'COL' && M.NEIGHBORS[p].some(n => M.controller(s, n.id) === 'COL')); for (const to of at) { const from = M.NEIGHBORS[to].find(n => M.controller(s, n.id) === 'COL').id, parts = [{ from, n: Math.max(1, s.provinces[from].troops) }]; assert.equal(M.odds(v, 'COL', to, parts).odds, M.odds(s, 'COL', to, parts).odds, to); } assert.ok(a);
});
test('trampas: órdenes y mandos con forma rara no pasan, y los legales sí', () => {
  const junk = [null, 7, 'x', [], {}, { t: 'constructor' }, { t: '__proto__' }, { t: 'mover', from: 'col-caribe', to: 'toString', n: 1 }, { t: 'reclutar', prov: M.CAPITAL.COL, n: -5 }, { t: 'reclutar', prov: M.CAPITAL.COL, n: 1.5 }, { t: 'reclutar', prov: M.CAPITAL.COL, n: 1e9 }, { t: 'reclutar', prov: M.CAPITAL.COL, n: '3' }, { t: 'vender', n: NaN }, { t: 'investigar', id: 'constructor' }, { t: 'contratar', id: 'hitler', target: 'VEN' }, { t: 'votar', v: 50 }, { t: 'equipar', arm: 'length', n: 1 }];
  assert.deepEqual(readOrders(junk), []); assert.deepEqual(readOrders({ length: 3 }), []); assert.equal(readOrders(Array(9999).fill({ t: 'salir' })).length, 250); assert.deepEqual(readOrders([{ t: 'guerra', target: 'VEN', extra: { a: 1 }, __proto__: null }]), [{ t: 'guerra', target: 'VEN' }]);
  for (const c of [null, { t: 'goOn' }, { t: 'proponer', to: 'VEN', kind: 'regalo' }, { t: 'proponer', to: 'VEN', kind: 'paz', terms: { winner: 'XXX' } }, { t: 'responder', id: 'x', accept: 1 }, { t: 'ayuda', to: 'VEN', what: 'misiles' }]) assert.equal(readCommand(c), null);
  assert.deepEqual(readCommand({ t: 'ayuda', to: 'VEN', reserved: -999, reservedRes: -999 }), { t: 'ayuda', to: 'VEN' }, 'el servidor calcula lo reservado'); assert.deepEqual(readCommand({ t: 'proponer', to: 'VEN', kind: 'paz', terms: { by: 'BRA' } }), { t: 'proponer', to: 'VEN', kind: 'paz', terms: { winner: null } }, 'nadie se hace pasar por mediador');
  /* Todas las órdenes que la IA da en una partida entera pasan la aduana sin perder nada */
  const h = Host.create({ humans: [], difficulty: 'extremo', variant: 2 }), seen = new Set(); while (!h.state.over && h.state.turn < 30) { h.resolve(); for (const c in h.lastPlan) { assert.deepEqual(readOrders(h.lastPlan[c]), h.lastPlan[c].slice(0, 250)); for (const o of h.lastPlan[c]) { seen.add(o.t); assert.ok(ORDER_KINDS.includes(o.t), o.t); } } } assert.ok(seen.size > 14, [...seen].join());
  const [r, , b] = table(); bad(r.act(b, 'ordenes', { turn: 1, list: [{ t: 'reclutar', prov: M.CAPITAL.COL, n: 1 }] }, 0).body.lost ? { status: 400, body: { ok: false, error: 'perdida' } } : { body: { ok: true } }, /perdida/); assert.deepEqual(r.host.orders.VEN, [], 'no se dan órdenes en país ajeno');
});

/* ── Entre personas ── */
test('diplomacia: las propuestas entre personas llegan, se contestan y valen para los dos', () => {
  const [r, a, b, c] = table(), say = (x, cmd) => r.act(x, 'mando', { turn: r.host.state.turn, cmd }, 0); M.rel(r.host.state, 'COL', 'VEN').trust = 70; const k = ok(say(a, { t: 'proponer', to: 'VEN', kind: 'pacto' })).result; assert.ok(k.asked && k.accepted === undefined, 'lo decide una persona');
  const p = r.game(b).state.proposals.find(x => x.from === 'COL'); assert.equal(r.game(c).state.proposals.filter(x => x.from === 'COL').length, 0); bad(say(c, { t: 'responder', id: p.id, accept: true }), /ya no está disponible/); ok(say(b, { t: 'responder', id: p.id, accept: true })); for (const x of [a, b, c]) assert.equal(M.rel(r.game(x).state, 'COL', 'VEN').treaty, 'pacto');
  bad(say(a, { t: 'proponer', to: 'VEN', kind: 'nada' }), /no válido/); const t = ok(say(a, { t: 'proponer', to: 'PER', kind: 'comercio' })).result; assert.equal(typeof t.accepted, 'boolean', 'la máquina contesta en el acto');
});
test('guerra entre personas: los dos contratan mercenarios y el combate es el mismo para todos', () => {
  const [r, a, b] = table(['COL', 'VEN']), s = r.host.state; M.declareWar(s, 'COL', 'VEN'); s.calls = []; for (const c of ['COL', 'VEN']) s.countries[c].money = 400; const from = M.controlled(s, 'COL').find(p => M.NEIGHBORS[p].some(n => !n.sea && M.controller(s, n.id) === 'VEN')), to = M.NEIGHBORS[from].find(n => !n.sea && M.controller(s, n.id) === 'VEN').id; s.provinces[from].troops = 30;
  assert.equal(ok(give(r, a, [{ t: 'contratar', id: 'juana', target: 'VEN' }, { t: 'atacar', from, to, n: 20 }])).lost, 0); assert.equal(ok(give(r, b, [{ t: 'contratar', id: 'terminator', target: 'COL' }])).lost, 0); assert.ok(!JSON.stringify(r.game(b).state).includes('juana'), 'contratar es secreto hasta que termina el turno'); ok(end(r, a)); ok(end(r, b)); assert.ok(r.tick(5)); const t = r.host.state; assert.equal(M.contract(t, 'COL', 'VEN').id, 'juana'); assert.equal(M.contract(t, 'VEN', 'COL').id, 'terminator');
  const e = x => r.game(x).state.log.filter(e => e.kind === 'batalla'); assert.ok(e(a).length); assert.deepEqual(e(a), e(b));
});
test('final: todos ven quién ganó; quien creó la sala decide si se sigue, se cierra o se juega otra', () => {
  const [r, a, b] = table(['COL', 'VEN']); r.host.state.over = { winner: 'BRA', how: 'hegemonia', turn: r.host.state.turn }; assert.ok(!r.tick(99e9) || r.over); bad(end(r, a), /terminado/); bad(r.act(b, 'seguir', {}, 0), /no se puede/); ok(r.act(a, 'seguir', {}, 0)); assert.ok(r.host.state.endless); ok(end(r, a)); ok(end(r, b)); assert.ok(r.tick(1)); bad(r.act(b, 'cerrar', {}, 1), /Solo quien/); ok(r.act(a, 'cerrar', {}, 1)); assert.equal(r.host.state.over.how, 'retiro'); bad(r.act(b, 'otra', {}, 1), /Solo quien/); ok(r.act(a, 'otra', {}, 1)); assert.ok(!r.playing); assert.equal(a.c, 'COL'); ok(r.act(a, 'empezar', {}, 1)); assert.equal(r.host.state.turn, 1);
});
test('guardado: la sala entera vuelve tras un reinicio, con sus turnos, sus órdenes y sus llaves', () => {
  const [r, a] = table(['COL', 'VEN']); ok(give(r, a, [{ t: 'comprar', n: 2 }])); ok(r.act(a, 'mensaje', { text: 'hola' }, 0)); const q = Room.load(r.save(), key, 5000), x = q.seat(a.token); assert.equal(x.name, 'P0'); assert.equal(M.stateHash(q.host.state), M.stateHash(r.host.state)); assert.deepEqual(q.host.orders.COL, [{ t: 'comprar', n: 2 }]); assert.ok(!x.on); assert.equal(q.chat.length, 1); q.online(x, true, 5000); q.deadline = 5000; q.tick(5000); assert.equal(q.host.state.turn, 2);
  const w = room(); sit(w, 'Solo', 'PER'); assert.equal(Room.load(w.save(), key, 0).seats[0].c, 'PER');
});

/* ── Servidor de verdad ── */
test('servidor: crear, entrar, jugar un turno, reconectar y sobrevivir a un reinicio', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'salas-')); let app = await serve({ port: 0, host: '127.0.0.1', dir }), base = `http://127.0.0.1:${app.port}`;
  const call = async (p, body, token, more = {}) => { const r = await fetch(base + '/api/salas' + p, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body), ...more }); return { status: r.status, ...(await r.json()) }; };
  const listen = async (code, token) => { const at = new AbortController(), r = await fetch(`${base}/api/salas/${code}/eventos?t=${token}`, { signal: at.signal }), got = []; assert.equal(r.status, 200); (async () => { let text = ''; const d = new TextDecoder(); try { for await (const x of r.body) { text += d.decode(x, { stream: true }); let i; while ((i = text.indexOf('\n\n')) >= 0) { const m = /event: (\w+)\ndata: (.*)/.exec(text.slice(0, i)); text = text.slice(i + 2); if (m) got.push([m[1], JSON.parse(m[2])]); } } } catch { /* cortada */ } got.push(['fin']); })(); return { got, stop: () => at.abort(), until: async f => { for (let i = 0; i < 200; i++) { const x = got.findLast(f); if (x) return x[1]; await new Promise(ok => setTimeout(ok, 25)); } assert.fail('no llegó: ' + got.map(x => x[0])); } }; };
  try {
    const page = await fetch(base + '/'); assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/); assert.match(await page.text(), /Hegemonía/); assert.equal((await fetch(base + '/src/partida/sala.js')).status, 404, 'no sirve nada más'); assert.equal((await fetch(base + '/%2e%2e/etc/passwd')).status, 404);
    const a = await call('', { name: 'Ana', c: 'COL', open: true, difficulty: 'principiante', setup: {} }); assert.ok(a.ok && /^[A-Z0-9]{5}$/.test(a.code) && a.token.length === 36); const la = await listen(a.code, a.token); await la.until(x => x[0] === 'sala'); const list = await call(''); assert.equal(list.juego, 'hegemonia'); assert.deepEqual(list.salas.map(x => [x.code, x.name, x.people]), [[a.code, 'Ana', 1]]); assert.ok(!JSON.stringify(list).includes(a.token));
    const b = await call(`/${a.code.toLowerCase()}/entrar`, { name: 'Beto', c: 'VEN' }); assert.ok(b.ok); const lb = await listen(a.code, b.token); await la.until(x => x[0] === 'sala' && x[1].people.length === 2 && x[1].people[1].on); assert.equal((await call(`/${a.code}/empezar`, {}, b.token)).status, 403); assert.equal((await call(`/${a.code}/empezar`, {}, 'x'.repeat(36))).status, 401); assert.ok((await call(`/${a.code}/empezar`, {}, a.token)).ok);
    const v = await lb.until(x => x[0] === 'sala' && x[1].playing); assert.ok(v.deadline - v.now > 170e3); const g = await call(`/${a.code}/partida`, null, b.token); assert.equal(g.state.config.humans.length, 2); assert.deepEqual(g.orders, []); assert.equal((await call('')).salas.length, 0, 'empezada, ya no se ofrece');
    assert.equal((await call(`/${a.code}/ordenes`, { turn: 1, list: [{ t: 'comprar', n: 1 }] }, a.token)).lost, 0); for (const t of [a.token, b.token]) assert.ok((await call(`/${a.code}/terminar`, { turn: 1, done: true }, t)).ok); await la.until(x => x[0] === 'sala' && x[1].turn === 2);
    lb.stop(); const r = app.rooms.get(a.code); for (let i = 0; i < 100 && r.seats[1].on; i++) await new Promise(ok => setTimeout(ok, 20)); assert.ok(!r.seats[1].on); const again = await listen(a.code, b.token); assert.equal((await again.until(x => x[0] === 'sala')).turn, 2, 'vuelve a donde iba');
    assert.equal((await call('/NADAA')).status, 404); assert.equal((await fetch(base + '/api/salas', { method: 'POST', body: '{}' })).status, 415); assert.equal((await fetch(base + '/api/salas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '[1' })).status, 400); assert.equal((await call(`/${a.code}/mensaje`, { text: 'x'.repeat(70e3) }, a.token)).status, 413);
    await app.close(); assert.equal(fs.readdirSync(dir).filter(f => f.endsWith('.json')).length, 1); app = await serve({ port: 0, host: '127.0.0.1', dir }); base = `http://127.0.0.1:${app.port}`; assert.equal((await call(`/${a.code}/partida`, null, a.token)).state.turn, 2); assert.ok((await call(`/${a.code}/salir`, {}, b.token)).ok); assert.equal((await call(`/${a.code}/partida`, null, b.token)).status, 401); assert.ok(app.rooms.get(a.code).host.state.countries.VEN.ai);
    let n = 0; while ((await call('', { name: 'Robot' })).status !== 429 && n < 99) n++; assert.ok(n < 40, 'crear salas sin parar tiene freno');
  } finally { await app.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
