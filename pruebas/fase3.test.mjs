/* Diplomacia avanzada: sanciones, coaliciones, ultimátums, préstamos, reparaciones, acuerdos secretos, mediación, cumbre, rebeldes y posturas de la IA. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/motor/index.js';
import { B, DIFFICULTIES, LEVELS } from '../src/datos/balance.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { TEMPERS, blocName, regionOf, temperOf } from '../src/datos/temperamentos.js';
import { MOTION, STANCE, headline } from '../src/datos/textos.js';
import { Host } from '../src/partida/anfitrion.js';
import { ballots, evaluate, recruits } from '../src/ia/diplomatico.js';
import { STANCES, covet, reveals } from '../src/ia/postura.js';

const game = (cfg = {}) => { const s = M.newGame({ humans: ['COL'], ...cfg }); s.turn = 10; for (const c of COUNTRY_IDS) Object.assign(s.countries[c], { money: 300, res: 100, influence: 50 }); return s; };
const turn = (s, orders = {}) => { const r = M.resolveTurn(s, orders); assert.deepEqual(r.rejected, {}, 'órdenes válidas'); return r.state; };
const trust = (s, a, b, v) => { Object.assign(M.rel(s, a, b), { trust: v, base: v }); };
const say = (s, c, cmd) => { const r = M.applyCommand(s, c, cmd); assert.ok(r.ok, r.error); return r; };
const offer = (s, a, b, kind, terms = {}) => say(s, a, { t: 'proponer', to: b, kind, terms }).proposal;
const answer = (s, p, accept) => say(s, p.to, { t: 'responder', id: p.id, accept });
const last = (s, kind) => s.log.findLast(e => e.kind === kind);

/* ── Sanciones ── */
test('sanciones: quitan ingresos a los dos, más al sancionado, cortan el comercio y se pueden levantar', () => {
  const s = game(); M.sign(s, 'COL', 'PER', 'comercio'); const before = M.economyReport(s, 'PER'), mine = M.economyReport(s, 'COL'), r = turn(s, { COL: [{ t: 'sancionar', target: 'PER' }] });
  assert.ok(M.sanctions(r, 'COL', 'PER')); assert.ok(!M.rel(r, 'COL', 'PER').trade); const after = M.economyReport(r, 'PER'), cost = M.economyReport(r, 'COL');
  assert.equal(after.suffer, Math.round(M.sanctionHit(r, 'COL', 'PER') * 10) / 10); assert.ok(cost.impose > 0 && cost.impose < after.suffer); assert.ok(after.gross < before.gross && cost.gross < mine.gross);
  assert.match(M.checkOrder(r, 'COL', { t: 'levantar', target: 'PER' }, []), /levantar en/); let z = r; while (M.checkOrder(z, 'COL', { t: 'levantar', target: 'PER' }, [])) z = turn(z); z = turn(z, { COL: [{ t: 'levantar', target: 'PER' }] }); assert.ok(!M.sanctions(z, 'COL', 'PER')); assert.equal(M.economyReport(z, 'PER').suffer, 0);
});
test('sanciones: sin motivo cuestan reputación, con motivo no, y nunca pasan del tope', () => {
  const s = game(), rep = s.countries.COL.reputation; assert.equal(M.grievance(s, 'COL', 'PER'), null); assert.ok(turn(s, { COL: [{ t: 'sancionar', target: 'PER' }] }).countries.COL.reputation < rep);
  s.countries.PER.reputation = 20; assert.equal(M.grievance(s, 'COL', 'PER'), 'reputacion'); assert.ok(turn(s, { COL: [{ t: 'sancionar', target: 'PER' }] }).countries.COL.reputation >= rep);
  for (const c of M.others('PER')) M.rel(s, c, 'PER').sanc[c] = 10; const e = M.economyReport(s, 'PER'); assert.ok(e.suffer <= (e.gross + e.suffer) * B.sanction.cap + 0.11);
  const l = ['ECU', 'PER', 'BOL', 'BRA']; assert.match(M.checkOrder(s, 'COL', { t: 'sancionar', target: 'BRA' }, l.slice(0, 3).map(target => ({ t: 'sancionar', target }))), /Máximo/); M.sign(s, 'COL', 'ECU', 'pacto'); assert.match(M.checkOrder(s, 'COL', { t: 'sancionar', target: 'ECU' }, []), /tratado/);
});

/* ── Coaliciones ── */
test('coalición: reúne países contra uno, sanciona, impide la guerra entre miembros y se disuelve cuando sobra', () => {
  const s = game(), { bloc } = say(s, 'COL', { t: 'coalicion', target: 'BRA' }); M.enter(s, 'PER', bloc); M.enter(s, 'ECU', bloc);
  const b = M.blocOf(s, 'COL'); assert.deepEqual([...b.members].sort(), ['COL', 'ECU', 'PER']); assert.equal(b.name, blocName('COL')); assert.ok(M.joined(s, 'PER', 'BRA') && M.sanctions(s, 'PER', 'BRA')); assert.match(M.warCheck(s, 'COL', 'PER'), /misma coalición/);
  assert.match(M.checkCommand(s, 'PER', { t: 'coalicion', target: 'ARG' }), /Ya formas parte/); assert.match(headline(last(s, 'coalicion'), 'COL').title, /Pacto del Tinto/);
  const rep = s.countries.PER.reputation, out = turn(s, { PER: [{ t: 'salir' }] }); assert.ok(!M.blocOf(out, 'PER')); assert.ok(out.countries.PER.reputation < rep);
  let z = out; for (let i = 0; i < B.bloc.turns + 1; i++) z = turn(z); assert.equal(z.blocs.length, 0); assert.equal(last(z, 'disuelta').why, 'calma');
});
test('coalición: la previsión dice quién se sumaría, y se suman exactamente esos', () => {
  const h = Host.create({ humans: ['COL'], difficulty: 'normal' }), s = h.state; s.turn = 12; s.countries.COL.influence = 40; s.blocs = []; s.countries.BRA.reputation = 15; for (const c of ['PER', 'ARG', 'BOL', 'URY']) { const r = M.rel(s, c, 'BRA'); Object.assign(r, { trust: 5, treaty: null, trade: false }); M.rel(s, c, 'COL').trust = 70; } Object.assign(M.rel(s, 'COL', 'BRA'), { treaty: null });
  const list = M.reading(s, () => recruits(s, 'COL', 'BRA')); assert.ok(list.length, 'alguien se suma'); const r = h.command('COL', { t: 'coalicion', target: 'BRA' }); assert.ok(r.ok, r.error); assert.deepEqual(r.joined, list); assert.deepEqual([...M.blocOf(h.state, 'COL').members].sort(), ['COL', ...list].sort());
});
test('coalición: si él ataca a un miembro, los demás reciben la llamada', () => {
  const s = game({ humans: [] }), { bloc } = say(s, 'PER', { t: 'coalicion', target: 'BRA' }); for (const c of ['BOL', 'COL']) M.enter(s, c, bloc);
  M.declareWar(s, 'BRA', 'PER'); assert.deepEqual(s.calls.map(k => k.to).sort(), ['BOL', 'COL']);
});

/* ── Ultimátum ── */
test('ultimátum: quien cede paga lo anunciado; quien se niega abre un plazo, y no cumplir sale caro', () => {
  const s = game(); s.countries.ECU.money = 40; const sum = M.demandSum(s, 'COL', 'ECU'), own = s.countries.COL.money, inf = s.countries.COL.influence; let p = offer(s, 'COL', 'ECU', 'ultimatum', { want: 'tributo' });
  assert.equal(s.countries.COL.influence, inf - B.ultimatum.influence); answer(s, p, true); assert.equal(s.countries.COL.money, own + sum); assert.ok(last(s, 'ultimatum').ok);
  assert.match(M.checkCommand(s, 'COL', { t: 'proponer', to: 'ECU', kind: 'ultimatum', terms: { want: 'tributo' } }), /Otro ultimátum/);
  const z = game(); p = offer(z, 'COL', 'ECU', 'ultimatum', { want: 'tributo' }); answer(z, p, false); assert.equal(z.threats.length, 1); const rep = z.countries.COL.reputation; let r = turn(z); assert.equal(r.threats.length, 1); r = turn(r);
  assert.ok(last(r, 'farol')); assert.ok(r.countries.COL.reputation < rep); assert.ok(M.credit(r, 'COL') < 1); assert.equal(r.threats.length, 0);
  const w = game(); answer(w, offer(w, 'COL', 'ECU', 'ultimatum', { want: 'tributo' }), false); const plain = turn(game(), { COL: [{ t: 'guerra', target: 'ECU' }] }), kept = turn(w, { COL: [{ t: 'guerra', target: 'ECU' }] }); assert.ok(kept.countries.COL.reputation > plain.countries.COL.reputation, 'avisar mancha menos'); assert.ok(!turn(kept).log.some(e => e.kind === 'farol'));
});
test('ultimátum: puede exigir la paz con un tercero o que rompa un tratado, y no contestar es negarse', () => {
  const s = game(); M.declareWar(s, 'ECU', 'PER'); s.calls = []; answer(s, offer(s, 'COL', 'ECU', 'ultimatum', { want: 'paz', against: 'PER' }), true); assert.ok(!M.atWar(s, 'ECU', 'PER'));
  const z = game(); M.sign(z, 'ECU', 'PER', 'alianza'); answer(z, offer(z, 'COL', 'ECU', 'ultimatum', { want: 'ruptura', against: 'PER' }), true); assert.equal(M.rel(z, 'ECU', 'PER').treaty, null);
  const w = game({ humans: ['COL', 'ECU'] }); offer(w, 'ECU', 'COL', 'ultimatum', { want: 'tributo' }); let r = turn(w); if (!r.threats.length) r = turn(r); assert.equal(r.threats.length, 1); assert.equal(last(r, 'ultimatum').ok, false);
});

/* ── Dinero con fecha ── */
test('préstamo: se recibe hoy, se devuelve con interés en la fecha, y quien no paga pierde crédito', () => {
  const s = game(); trust(s, 'COL', 'PER', 70); const t = M.loanTerms(s, 'PER', 'COL'), own = s.countries.COL.money; answer(s, offer(s, 'COL', 'PER', 'prestamo'), true); assert.equal(s.countries.COL.money, own + t.n); assert.ok(t.pay > t.n); assert.equal(M.debtsOf(s, 'COL')[0].pay, t.pay);
  assert.match(M.checkCommand(s, 'COL', { t: 'proponer', to: 'PER', kind: 'prestamo', terms: {} }), /Ya hay un préstamo/);
  let r = s; while (r.loans.length) r = turn(r); assert.ok(last(r, 'vence').ok); assert.equal(r.turn, s.turn + t.turns + 1);
  const z = game(); trust(z, 'COL', 'PER', 70); answer(z, offer(z, 'PER', 'COL', 'credito'), true); z.loans[0].due = z.turn; z.countries.COL.money = 0; for (const p of M.HOME.COL) z.provinces[p].troops = 30; const rep = z.countries.COL.reputation, y = turn(z); assert.equal(last(y, 'vence').ok, false); assert.ok(y.countries.COL.reputation < rep);
  trust(s, 'COL', 'BRA', 5); assert.match(M.treatyCheck(s, 'COL', 'BRA', 'prestamo'), /no soporta/); assert.ok([0, 30, 50, 65, 90].map(v => { trust(s, 'COL', 'ARG', v); return M.loanRate(s, 'COL', 'ARG') ?? 9; }).every((v, i, l) => !i || v < l[i - 1]), 'más confianza, menos interés');
});
test('paz con reparaciones: el vencido recupera su tierra y paga una parte de sus ingresos durante unos turnos', () => {
  const s = game(); M.declareWar(s, 'COL', 'ECU'); s.calls = []; const pid = M.HOME.ECU[0]; s.provinces[pid].occupier = 'COL'; const p = offer(s, 'COL', 'ECU', 'paz', { winner: 'COL', mode: 'tributo' }); answer(s, p, true);
  assert.equal(M.controller(s, pid), 'ECU'); assert.equal(s.tributes.length, 1); assert.ok(M.tributeFlow(s, 'COL') > 0 && M.tributeFlow(s, 'ECU') < 0); let r = s, n = 0; while (r.tributes.length) { r = turn(r); n++; } assert.ok(n >= B.tribute.turns && n <= B.tribute.turns + 1); assert.match(headline(last(s, 'paz'), 'COL').body, /reparaciones/);
  const z = game(); M.declareWar(z, 'COL', 'ECU'); z.calls = []; z.provinces[pid].occupier = 'COL'; answer(z, offer(z, 'COL', 'ECU', 'paz', { winner: 'COL', mode: 'todo' }), true); assert.equal(M.controller(z, pid), 'COL'); assert.equal(z.tributes.length, 1);
});
test('ayuda: también se regalan recursos y, a un aliado, tropas', () => {
  const s = game(), res = s.countries.PER.res; say(s, 'COL', { t: 'ayuda', to: 'PER', what: 'recursos' }); assert.ok(s.countries.PER.res > res); assert.match(M.checkCommand(s, 'COL', { t: 'ayuda', to: 'PER', what: 'tropas' }), /aliado/);
  M.sign(s, 'COL', 'PER', 'alianza'); const a = M.armyOf(s, 'PER'), b = M.armyOf(s, 'COL'); say(s, 'COL', { t: 'ayuda', to: 'PER', what: 'tropas' }); const n = M.armyOf(s, 'PER') - a; assert.ok(n > 0); assert.equal(M.armyOf(s, 'COL'), b - n);
});

/* ── Acuerdos secretos, mediación y cumbre ── */
test('acuerdo secreto: solo lo ven los dos; cumplirlo une, dejar plantado separa, y un espía de la víctima lo destapa', () => {
  const make = () => { const s = game(); trust(s, 'COL', 'PER', 70); answer(s, offer(s, 'COL', 'PER', 'secreto', { against: 'ECU' }), true); return s; };
  const s = make(); assert.deepEqual(last(s, 'complot').to, ['COL', 'PER']); const both = turn(s, { COL: [{ t: 'guerra', target: 'ECU' }], PER: [{ t: 'guerra', target: 'ECU' }] }); assert.ok(last(both, 'cumplido')); assert.equal(both.plots.length, 0);
  let alone = turn(make(), { COL: [{ t: 'guerra', target: 'ECU' }] }); while (alone.plots.length) alone = turn(alone); assert.deepEqual(last(alone, 'plantado').who, ['PER', 'COL', 'ECU']); assert.ok(M.rel(alone, 'COL', 'PER').trust < M.rel(both, 'COL', 'PER').trust - 20);
  const spied = make(); spied.countries.ECU.dev.int = 5; const r = turn(spied, { ECU: [{ t: 'espiar', op: 'informe', target: 'COL' }] }); assert.ok(last(r, 'filtracion')); assert.equal(last(r, 'filtracion').to, null, 'se entera todo el mundo'); assert.equal(r.plots.length, 0);
});
test('mediación: exige ser neutral y de confianza; si firman, el mediador gana influencia y amigos', () => {
  const h = Host.create({ humans: ['COL'], difficulty: 'normal' }), s = h.state; s.turn = 12; M.declareWar(s, 'ECU', 'PER'); s.calls = []; s.countries.COL.influence = 20; trust(s, 'COL', 'ECU', 20); trust(s, 'COL', 'PER', 80); assert.match(M.checkCommand(s, 'COL', { t: 'mediar', a: 'ECU', b: 'PER' }), /no se fía/);
  trust(s, 'COL', 'ECU', 80); M.rel(s, 'ECU', 'PER').war.since = 1; for (const c of ['ECU', 'PER']) s.countries[c].warTurns = 12; const r = h.command('COL', { t: 'mediar', a: 'ECU', b: 'PER' }); assert.ok(r.ok, r.error);
  if (r.accepted) { assert.ok(!M.atWar(h.state, 'ECU', 'PER')); assert.equal(h.state.countries.COL.influence, 20 + B.mediate.pay); } else { assert.ok(r.no); assert.equal(h.state.countries.COL.influence, 20 - B.mediate.influence); }
  const z = game(); M.declareWar(z, 'ECU', 'PER'); const inf = z.countries.COL.influence; M.sign(z, 'ECU', 'PER', 'paz', { winner: null, by: 'COL' }); assert.ok(z.countries.COL.influence > inf); assert.equal(last(z, 'mediacion').who[0], 'COL');
});
test('cumbre: se convoca cada tantos turnos, gana el lado con más peso y cada propuesta hace lo que dice', () => {
  let s = game(); while (!s.summit) s = turn(s); assert.equal(s.turn % B.summit.every, 0); assert.ok(MOTION[s.summit.motion]);
  const vote = (motion, target, votes) => { const z = M.clone(s); z.summit = { motion, target: target ?? null }; return turn(z, Object.fromEntries(Object.entries(votes).map(([c, v]) => [c, [{ t: 'votar', v, push: false }]]))); };
  const peace = vote('tregua', null, { COL: 1, PER: 1, ARG: -1 }); assert.ok(last(peace, 'cumbre').ok); assert.match(M.warCheck(peace, 'COL', 'ECU'), /tregua/i); assert.ok(!last(vote('tregua', null, { COL: 1, PER: -1, ARG: -1 }), 'cumbre').ok);
  const hit = vote('sancion', 'BRA', { COL: 1 }); assert.ok(hit.countries.BRA.curses.some(c => c.name === 'cumbre')); assert.ok(M.economyReport(hit, 'BRA').gross < M.economyReport(vote('sancion', 'BRA', { COL: -1 }), 'BRA').gross);
  const fund = vote('fondo', null, { COL: 1 }); assert.ok(last(fund, 'cumbre').n > 0); const fair = vote('comercio', null, { COL: 1 }); assert.ok(fair.fair > fair.turn); M.sign(fair, 'COL', 'PER', 'comercio'); const now = M.tradeValue(fair, 'COL', 'PER'); fair.fair = 0; assert.ok(now > M.tradeValue(fair, 'COL', 'PER'));
  assert.ok(M.voteWeight(s, 'COL', true) > M.voteWeight(s, 'COL')); assert.match(M.checkOrder({ ...s, summit: null }, 'COL', { t: 'votar', v: 1 }, []), /no hay cumbre/);
});
test('cumbre: lo que la interfaz prevé es lo que la IA vota', () => {
  const h = Host.create({ humans: ['COL'], difficulty: 'normal' }); while (!h.state.summit) { h.finish('COL'); h.resolve(); } const said = M.reading(h.state, () => ballots(h.state)); h.finish('COL'); h.resolve(); const e = last(h.state, 'cumbre'), did = e.votes, all = new Set([...Object.keys(said), ...Object.keys(did)]);
  const same = [...all].filter(c => said[c]?.v === did[c]).length; assert.ok(same >= all.size * 0.85, `${same} de ${all.size}`);
});
test('espías: armar rebeldes destruye tropas del ocupante y solo sirve donde hay tierra ajena', () => {
  const s = game(); assert.match(M.opCheck(s, 'COL', 'rebeldes', 'PER'), /tierra ajena/); const pid = M.HOME.ECU[0]; s.provinces[pid].occupier = 'PER'; s.provinces[pid].troops = 9; s.countries.COL.dev.int = 5; const r = turn(s, { COL: [{ t: 'espiar', op: 'rebeldes', target: 'PER' }] });
  assert.equal(r.provinces[pid].troops, 9 - B.ops.rebeldes.kill); for (const [k, me] of [['operacion', 'COL'], ['misterio', 'PER']]) assert.ok(headline(last(r, k), me).title);
});

/* ── Memoria, temperamento y posturas ── */
test('memoria: cada agravio queda escrito con su turno y su autor, y pesa al negociar', () => {
  const s = game(); M.declareWar(s, 'COL', 'PER'); assert.deepEqual(M.rel(s, 'COL', 'PER').past.at(-1), { turn: 10, k: 'guerra', by: 'COL' }); M.sign(s, 'COL', 'PER', 'paz', { winner: null }); assert.equal(M.rel(s, 'COL', 'PER').past.at(-1).k, 'paz');
  const z = game(); trust(z, 'COL', 'GTM', 50); const fresh = evaluate(z, 'GTM', { from: 'COL', to: 'GTM', kind: 'pacto' }).score; M.remember(z, 'COL', 'GTM', 'traicion', 'COL'); assert.ok(evaluate(z, 'GTM', { from: 'COL', to: 'GTM', kind: 'pacto' }).score < fresh);
  for (let i = 0; i < 20; i++) M.remember(z, 'COL', 'GTM', 'sancion', 'COL'); assert.ok(M.rel(z, 'COL', 'GTM').past.length <= 8);
});
test('temperamento y postura: cada país tiene el suyo, y solo se ve la postura de quien te la cuenta', () => {
  for (const c of COUNTRY_IDS) { assert.ok(Object.values(TEMPERS).includes(temperOf(c)), c); assert.ok(regionOf(c) && blocName(c)); assert.ok(covet(c) === null || M.controller(game(), covet(c)) !== c); } assert.equal(new Set(COUNTRY_IDS.map(blocName)).size, 25);
  assert.deepEqual(Object.keys(STANCE).sort(), Object.keys(STANCES).sort());
  const h = Host.create({ humans: ['COL'], difficulty: 'experto' }), seen = new Set(); for (let i = 0; i < 14; i++) { h.finish('COL'); h.resolve(); for (const c of COUNTRY_IDS) { const t = h.state.countries[c].ai?.memory.stance; if (t) { seen.add(t.id); assert.ok(STANCE[t.id].does(t.x)); } } } assert.ok(seen.size >= 4, 'cambian de prioridades: ' + [...seen]);
  const s = game(); trust(s, 'COL', 'PER', 30); s.countries.PER.ai.active = true; assert.ok(!reveals(s, 'COL', 'PER')); trust(s, 'COL', 'PER', 85); assert.ok(reveals(s, 'COL', 'PER'));
});

/* ── Dificultad ── */
test('dificultad: cada nivel sube un peldaño en todo, sin saltos ni regalos', () => {
  const L = Object.values(DIFFICULTIES), up = k => L.every((d, i) => !i || d[k] >= L[i - 1][k]), down = k => L.every((d, i) => !i || d[k] <= L[i - 1][k]);
  for (const k of ['spend', 'score', 'maxAttacks', 'contain', 'warDesire', 'guile', 'adapt', 'projects', 'foes', 'stand']) assert.ok(up(k), k); for (const k of ['margin', 'calm', 'ratio', 'reserve', 'wary', 'bloc', 'cabinet']) assert.ok(down(k), k);
  for (const k of ['spend', 'score', 'wary', 'contain']) { const span = Math.abs(L[3][k] - L[0][k]); for (let i = 1; i < 4; i++) assert.ok(Math.abs(L[i][k] - L[i - 1][k]) <= span * 0.55, `${k}: un solo peldaño no puede ser media escalera`); }
  assert.ok(LEVELS.gabinete && !('gabinete' in DIFFICULTIES), 'el asesor no es un nivel');
});
test('guardado: una partida de la versión anterior se abre y sigue', () => {
  const h = Host.create({ humans: ['COL'] }), old = JSON.parse(h.save()); old.state.v = 5; for (const k of ['blocs', 'threats', 'loans', 'tributes', 'plots', 'summit', 'fair']) delete old.state[k]; for (const r of Object.values(old.state.relations)) { delete r.sanc; delete r.threat; delete r.past; } for (const c of Object.values(old.state.countries)) { delete c.bluffs; delete c.mediated; }
  const back = Host.load(JSON.stringify(old)); assert.ok(back); assert.equal(back.state.v, M.VERSION); for (let i = 0; i < 9; i++) { back.finish('COL'); back.resolve(); } assert.ok(back.state.turn === 10);
});
