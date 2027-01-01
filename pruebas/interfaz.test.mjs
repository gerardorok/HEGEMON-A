/* Los paneles, dibujados sin navegador durante partidas enteras: ninguno puede fallar ni enseñar un hueco. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../src/partida/anfitrion.js';
import * as M from '../src/motor/index.js';
import { advise, pending } from '../src/ia/asesor.js';
import { DIFFICULTIES } from '../src/datos/balance.js';
import { COUNTRIES, COUNTRY_IDS } from '../src/datos/paises.js';
import { PROVINCE_LIST } from '../src/datos/provincias.js';
import { MODES, toConfig } from '../src/datos/reglas.js';
import { session } from '../src/ui/sesion.js';
import { cabinetTitle, cabinetView, matters } from '../src/ui/gabinete.js';
import { productionView } from '../src/ui/produccion.js';
import { treasuryView } from '../src/ui/hacienda.js';
import { growthView } from '../src/ui/desarrollo.js';
import { defenseView } from '../src/ui/defensa.js';
import { countryTitle, countryView, foreignView } from '../src/ui/cancilleria.js';
import { hegemonyView, claimAlert, claimBanner } from '../src/ui/hegemonia.js';
import { nationView } from '../src/ui/nacion.js';
import { provinceTitle, provinceView, dangerAlert } from '../src/ui/provincia.js';
import { nextMatter, race, street, topBar } from '../src/ui/marcador.js';
import { roomTitle, roomView, waiting } from '../src/ui/linea.js';
import { Room } from '../src/partida/sala.js';
import { ending, flagGrid, levels, levelText, pickCard } from '../src/ui/inicio.js';

const PLAIN = { produccion: productionView, hacienda: treasuryView, desarrollo: growthView, defensa: defenseView, nacion: nationView };
function open(o) { const u = session(); u.host = Host.create(o); u.me = o.humans[0]; u.open = true; return sync(u); }
function sync(u) {
  u.s = u.host.state; u.orders = u.host.orders[u.me] ?? []; u.memo = {}; u.dangers = u.s.over ? [] : M.dangers(u.s, u.me, u.orders);
  u.tips = !u.s.over && u.s.countries[u.me].alive && DIFFICULTIES[u.s.config.difficulty].advice ? advise(u.s, u.me) : []; return u;
}
/* Un texto con huecos delata un dato que falta */
const clean = (html, where) => { const t = typeof html === 'string' ? html : JSON.stringify(html), k = t.search(/undefined|NaN|\[object |Infinity|function ?\(/); assert.ok(t.length && k < 0, `${where}: …${t.slice(Math.max(0, k - 90), k + 50)}…`); };
function cabinet(u, where) { u.tab = 'gabinete'; for (const k of ['asuntos', 'ordenes', 'titulares']) { u.seg.gabinete = k; clean(cabinetTitle(u), where); clean(cabinetView(u), `${where} gabinete/${k}`); } u.seg.gabinete = 'asuntos'; }
function everything(u, part) {
  const { s, me } = u, where = `${me} turno ${s.turn}`;
  cabinet(u, where); clean(topBar(u), where + ' barra'); clean(race(u, 380), where + ' carrera'); clean(street(u), where + ' calle'); clean(nextMatter(u), where + ' siguiente');
  for (const k in PLAIN) { u.tab = k; clean(PLAIN[k](u), `${where} ${k}`); }
  u.tab = 'cancilleria'; for (const k of ['vecinos', 'socios', 'todos', 'mundo']) { u.seg.cancilleria = k; clean(foreignView(u), `${where} cancillería/${k}`); }
  u.tab = 'hegemonia'; for (const k of ['tabla', 'puntos']) { u.seg.hegemonia = k; clean(hegemonyView(u), `${where} hegemonía/${k}`); }
  const b = claimBanner(u); if (b) clean(b.html, where + ' aspirante'); for (const k of M.claimants(s)) clean(claimAlert(u, k.c), where + ' alerta');
  for (const m of u.dangers) clean(dangerAlert(u, m.pid), `${where} peligro en ${m.pid}`);
  /* Cada turno, una parte de los países y de las provincias, y siempre las de la frontera */
  u.tab = 'pais'; u.sel = null; COUNTRY_IDS.forEach((c, i) => { if (i % 5 !== part && !M.atWar(s, me, c)) return; u.country = c; u.target = null; clean(countryTitle(u), where + ' título ' + c); for (const k of ['trato', 'presion', 'espionaje', 'ficha']) { u.seg.pais = k; clean(countryView(u), `${where} ${c}/${k}`); } });
  u.tab = 'provincia'; u.country = null; PROVINCE_LIST.forEach((p, i) => { if (i % 8 !== part && !(M.controller(s, p.id) === me && i % 2 === part % 2)) return; u.sel = p.id; u.build = p.id; u.resetDraft(); clean(provinceTitle(u), where + ' título ' + p.id); clean(provinceView(u), `${where} ${p.id}`); }); u.sel = u.build = null;
}
const game = (me, difficulty, turns, setup = {}) => {
  const u = open({ humans: [me], difficulty, ...toConfig(setup) }), h = u.host;
  for (let i = 0; i < turns && !u.s.over; i++) {
    everything(u, i % 5);
    for (const p of [...u.s.proposals]) if (p.to === me) {
      /* «Aceptar» solo se puede pulsar si el motor lo va a admitir */
      u.tab = 'gabinete'; u.folds.add('ofertas'); const tag = cabinetView(u).match(new RegExp(`<button[^>]*data-id="${p.id}" data-yes="1"[^>]*>`))?.[0]; assert.ok(tag, 'la propuesta se puede contestar');
      if (p.id % 3 === 0) h.command(me, { t: 'responder', id: p.id, accept: false }); else assert.equal(h.command(me, { t: 'responder', id: p.id, accept: true }).ok, !tag.includes('disabled'), tag); sync(u);
    }
    for (const t of pending(u.s, me, u.tips.length ? u.tips : advise(u.s, me), u.orders)) for (const o of t.orders) h.addOrder(me, o);
    sync(u); cabinet(u, `${me} turno ${u.s.turn}, con órdenes`); h.finish(me); h.resolve(); sync(u);
  }
  if (u.s.over) clean(ending(u.s, me), me + ' final');
};
test('interfaz: todos los paneles se dibujan sin huecos en una partida tranquila', () => game('PER', 'principiante', 14));
test('interfaz: también con guerras y sin asesor', () => game('VEN', 'extremo', 18));
test('interfaz: y en un país pequeño', () => game('SLV', 'normal', 14));
test('interfaz: y con las reglas de cada partida lista', () => { for (const [i, m] of MODES.entries()) if (Object.keys(m.setup).length) game(['BOL', 'CHL', 'COL', 'CUB', 'ECU', 'ARG'][i], ['normal', 'principiante', 'extremo'][i % 3], 6, m.setup); });
test('interfaz: y sin nada de lo que se puede quitar', () => game('PRY', 'normal', 6, { goals: [], firsts: false, secrets: false, press: false, summit: false, spies: false, powers: false, techs: [], pride: 'nada', alliances: 0, pacts: 0, trades: 0, limit: 15, share: 0, fall: 0, hold: 1 }));
test('interfaz: Gabinete enseña cualquier cosa que pida o proponga otro país', () => {
  const u = open({ humans: ['COL'], difficulty: 'normal' }), all = { comercio: {}, pacto: {}, alianza: {}, paz: { winner: null }, dinero: { n: 10 }, recursos: { n: 5 }, tropas: { n: 2, prov: 'col-guajira' }, guerra: { against: 'PER' } }; u.s.proposals = [];
  assert.ok(M.REQUESTS.every(k => k in all)); Object.entries(all).forEach(([kind, terms], i) => u.s.proposals.push({ id: 900 + i, from: ['VEN', 'ECU', 'PAN', 'BRA'][i % 4], to: 'COL', kind, terms, until: 9 }));
  u.memo = {}; cabinet(u, 'propuestas'); const html = cabinetView(u); for (let i = 0; i < 8; i++) assert.ok(html.includes(`data-id="${900 + i}"`), 'se puede contestar a ' + Object.keys(all)[i]);
});
test('interfaz: la pantalla de inicio presenta los 25 países y los cuatro niveles', () => {
  const s = M.newGame({ humans: ['COL'] }); for (const c of COUNTRY_IDS) { clean(pickCard(s, c), 'ficha ' + c); clean(flagGrid(c), 'banderas'); }
  for (const k in DIFFICULTIES) { clean(levels(k), k); clean(levelText(k), k); assert.ok(levelText(k).includes(`${DIFFICULTIES[k].margin} puntos más`), k); }
});
test('interfaz: seguir jugando sin meta, cerrar la partida y conquistarlo todo', () => {
  const me = 'COL', u = open({ humans: [me], difficulty: 'normal' }), h = u.host; h.finish(me); h.resolve();
  h.state.over = { winner: me, how: 'hegemonia', turn: h.state.turn - 1 }; assert.match(ending(h.state, me), /¿Seguir\?/); assert.ok(h.goOn(me)); sync(u);
  for (let i = 0; i < 4; i++) { everything(u, i); u.tab = 'hegemonia'; assert.match(hegemonyView(u), /de 138 provincias/); assert.doesNotMatch(race(u, 380) + hegemonyView(u), /de \d+ puntos/); h.finish(me); h.resolve(); sync(u); }
  assert.ok(h.retire(me)); clean(ending(h.state, me), 'retiro'); assert.match(ending(h.state, me), /baja el telón/);
  const w = M.clone(h.state); w.over = { winner: me, how: 'ultimo', turn: w.turn }; for (const c of COUNTRY_IDS) if (c !== me) w.countries[c].alive = false;
  const t = ending(w, me); clean(t, 'conquista'); assert.match(t, /conquista el continente/); assert.doesNotMatch(t, /¿Seguir\?/);
});
test('interfaz: a quien le falta poco se le dice quién vendrá por él', () => {
  const me = 'COL', u = open({ humans: [me], difficulty: 'extremo' }), s = u.host.state; s.turn = 12;
  for (const x of COUNTRY_IDS) if (x !== me) M.rel(s, me, x).trust = 10; M.rel(s, me, 'ECU').trust = 95;
  s.scores[11] = Object.fromEntries(COUNTRY_IDS.map(c => [c, c === me ? 64 : 20])); sync(u);
  const m = matters(u).find(m => m.title === 'Estás cerca de ganar'); assert.ok(m, 'hay un asunto en el gabinete'); clean(m, 'asunto'); assert.match(m.body, /Venezuela|Brasil|Perú/); assert.doesNotMatch(m.body, /Ecuador/);
  s.claims[me] = 11; sync(u); const a = claimAlert(u, me); clean(a, 'alerta propia'); assert.match(a, /Quién puede atacarte/); assert.match(a, /Confía en ti 10 de 100/); assert.ok(!matters(u).some(m => m.title === 'Estás cerca de ganar'));
  delete s.claims[me]; s.claims.BRA = 11; sync(u); clean(claimAlert(u, 'BRA'), 'alerta ajena');
});
test('interfaz: la pestaña Mundo se abre aunque a un país en guerra le quede una sola provincia', () => {
  const u = open({ humans: ['PRI'], difficulty: 'normal' }); for (const [a, b] of [['DOM', 'PRI'], ['VEN', 'GUY'], ['PER', 'ECU']]) M.declareWar(u.s, a, b); M.HOME.PRI.slice(1).forEach(p => { u.s.provinces[p].occupier = 'DOM'; }); M.invalidateHoldings(u.s); sync(u); u.tab = 'cancilleria'; u.seg.cancilleria = 'mundo';
  const html = foreignView(u); clean(html, 'mundo'); assert.match(html, /Guerras <em>3<\/em>/); assert.ok(html.indexOf('>Tú</button>') < html.indexOf('Guyana'), 'tu guerra va primero');
});
test('interfaz: en la pantalla final, el centro del podio es de quien ganó', () => {
  const s = Host.create({ humans: ['COL'], difficulty: 'normal' }).state, last = M.ranking(s).at(-1).c; s.over = { winner: last, how: 'hegemonia', turn: 20 };
  const html = ending(s, 'COL'); clean(html, 'final'); assert.match(html.replace(/<(?!div class="p\d)[^>]*>/g, ' '), new RegExp(`class="p1">\\s*${COUNTRIES[last].name}`)); assert.equal((html.match(/class="p[123]"/g) ?? []).length, 3);
});
/* En línea cada panel se dibuja con lo que manda el servidor, que calla lo que no toca saber. Doce personas, guerras entre ellas, mercenarios, y una que se queda sin país y sigue mirando */
test('interfaz: en línea, con doce personas y sin los datos ajenos', () => {
  let n = 0; const key = () => { n++; return Array.from({ length: 5 }, (_, i) => M.keyed(`${n}/${i}`).toString(16).padStart(8, '0')).join('').slice(0, 36); }, r = new Room({ code: 'PRUEB', key, difficulty: 'principiante', setup: { shared: true } }), ids = ['COL', 'VEN', 'BRA', 'PER', 'ECU', 'ARG', 'CHL', 'MEX', 'CUB', 'PAN', 'BOL', 'URY'];
  const seats = ids.map((c, i) => { const x = r.seat(r.join(`P&${i}`, c, 0).body.token); r.online(x, true, 0); return x; }); assert.ok(r.act(seats[0], 'empezar', {}, 0).body.ok);
  const see = x => { const g = r.game(x), u = session(); u.me = x.c; u.open = true; u.room = r.view(x, 0); u.host = { state: g.state, orders: { [x.c]: g.orders }, plans: g.plans }; return sync(u); };
  const lobbyRoom = { ...r.view(seats[1], 0), playing: false }; clean(waiting(lobbyRoom, session()), 'sala de espera'); assert.ok(r.act(seats[0], 'mensaje', { text: '<img src=x onerror="alert(1)">' }, 0).body.ok); assert.doesNotMatch(roomView({ room: r.view(seats[1], 0), say: '"><script>', to: '' }), /<img|<script/, 'lo que escribe otra persona sale como texto');
  for (let t = 0; t < 7; t++) {
    const s = r.host.state; if (t === 2) { M.declareWar(s, 'COL', 'VEN'); M.declareWar(s, 'PER', 'ECU'); for (const c of ['COL', 'VEN', 'PER', 'ECU']) s.countries[c].money = 300; }
    if (t === 4) { for (const p of M.controlled(s, 'URY')) s.provinces[p].owner = s.provinces[p].occupier = null, s.provinces[p].owner = 'ARG'; M.invalidateHoldings(s); s.countries.URY.alive = false; }
    for (const [i, x] of seats.entries()) {
      const u = see(x), where = `${x.c} turno ${s.turn}`; if (i % 4 === t % 4 || i === 11) everything(u, (i + t) % 5); clean(roomTitle(u), where); clean(roomView(u), where + ' sala'); if (!u.s.countries[x.c].alive) continue;
      const l = pending(u.s, x.c, advise(u.s, x.c), []).flatMap(t => t.orders), h = new Host(u.s); h.orders = { [x.c]: [] }; for (const o of l) h.addOrder(x.c, o); if (t === 2 && ['COL', 'VEN'].includes(x.c)) assert.ok(h.addOrder(x.c, { t: 'contratar', id: x.c === 'COL' ? 'morgan' : 'tupac', target: x.c === 'COL' ? 'VEN' : 'COL' }).ok);
      const a = r.act(x, 'ordenes', { turn: s.turn, list: h.orders[x.c] }, 0).body; assert.equal(a.lost, 0, `${where}: lo que aquí se puede ordenar, el servidor lo admite`); if (i < 11) assert.ok(r.act(x, 'terminar', { turn: s.turn, done: true }, 0).body.ok);
    }
    if (t < 4) assert.ok(r.act(seats[11], 'terminar', { turn: s.turn, done: true }, 0).body.ok); assert.ok(r.tick(t + 1), 'quien se quedó sin país no frena a los demás');
  }
  const u = see(seats[1]), v = u.room.people; assert.match(hegemonyView({ ...u, tab: 'hegemonia' }), /comparte la victoria/); u.country = 'COL'; assert.match(JSON.stringify(countryTitle(u)), /Gobierna P 0/); assert.ok(v[11].out); assert.match(ending({ ...u.s, over: { winner: 'COL', how: 'hegemonia', turn: 8, with: ['VEN'] } }, 'VEN'), /Venezuela gana con Colombia/); assert.match(ending({ ...u.s, over: { winner: 'COL', how: 'hegemonia', turn: 8, with: ['VEN'] } }, 'BRA'), /Ganan Colombia y Venezuela/);
});
