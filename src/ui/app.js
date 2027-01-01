/* Aplicación: conecta anfitrión, mapa, paneles y reloj. Traduce toques en órdenes; nunca aplica reglas. */
import { B, DIFFICULTIES } from '../datos/balance.js';
import { COUNTRIES, COUNTRY_IDS } from '../datos/paises.js';
import { PROVINCES } from '../datos/provincias.js';
import { flagURL } from '../datos/banderas.js';
import { N, REQUEST, TREATY, headline } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { Host } from '../partida/anfitrion.js';
import { advise } from '../ia/asesor.js';
import { MapView, mapAt, radius } from './mapa.js';
import { SEGMENTS, session } from './sesion.js';
import { WALL, icon, inkOn, flag, listOf, pc, wallOf } from './piezas.js';
import { cabinetTitle, cabinetView, advice } from './gabinete.js';
import { productionView } from './produccion.js';
import { treasuryView } from './hacienda.js';
import { growthView } from './desarrollo.js';
import { defenseView } from './defensa.js';
import { countryOf, countryTitle, countryView, foreignView } from './cancilleria.js';
import { hegemonyView, claimAlert, claimBanner } from './hegemonia.js';
import { nationView } from './nacion.js';
import { provinceTitle, provinceView, dangerAlert, holdText, reachArms } from './provincia.js';
import { nextMatter, race, street, topBar } from './marcador.js';
import { ending, flagGrid, levels, levelText, pickCard } from './inicio.js';
import { MODES, clean, full, toConfig } from '../datos/reglas.js';
import { drop, fromCode, keep, readList, tidyName, toCode } from '../partida/ajustes.js';
import { editorView, modeNote, modePicker } from './editor.js';

const $ = id => document.getElementById(id);
const SAVE = 'hegemonia.partida.v1', PREFS = 'hegemonia.opciones.v3', OLD = 'hegemonia.opciones.v2', RULESETS = 'hegemonia.reglas.v1', LEARNT = 'hegemonia.defensa.v1', PLAYED = 'hegemonia.partidas.v1';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* sin almacenamiento: se juega igual */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* nada */ } } };

const u = session();
/* Lo elegido la última vez: dificultad, tipo de partida y sus reglas. mode = id de una partida lista, «=nombre» si es una guardada o «propia» */
const opt = { difficulty: 'principiante', mode: 'clasica', setup: {}, ...(store.get(PREFS) ?? old()) }; opt.setup = clean(opt.setup); if (!Object.hasOwn(DIFFICULTIES, opt.difficulty)) opt.difficulty = 'principiante';
function old() { const o = store.get(OLD); if (!o) return null; const setup = clean(o); return { difficulty: o.difficulty ?? 'principiante', mode: Object.keys(setup).length ? 'propia' : 'clasica', setup }; }      // opciones de antes del editor
const savedRules = () => readList(store.get(RULESETS)), ed = { open: new Set(['victoria']), setup: {}, name: '', code: '', saved: [], me: 'COL' };
let preview = M.newGame({ humans: ['COL'] }), screen = 'inicio', timer = { left: 0, last: 0, paused: false, hold: false };

/* Banderas: un solo dibujo por país, que comparten la interfaz (por CSS) y el mapa (como imagen) */
document.head.append(Object.assign(document.createElement('style'), { textContent: COUNTRY_IDS.map(c => `.f-${c}{background-image:url("${flagURL(c)}")}`).join('') }));
const map = new MapView($('mapa'), { onTap: tap });
for (const c of COUNTRY_IDS) { const im = new Image(); im.onload = () => { map.flags[c] = im; map.dirty = true; }; im.src = flagURL(c); }
window.HEGEMONIA = { u, map, M, radius, get timer() { return timer; } };   // para inspección y pruebas de navegador

/* ───────── Inicio ───────── */
function choose(c) { u.me = c; $('ficha').innerHTML = pickCard(preview, c); $('jugar').firstElementChild.textContent = `Gobernar ${N(c)}`; map.outline = M.HOME[c]; map.dirty = true; $('banderas').innerHTML = flagGrid(c); }
function level(k) { opt.difficulty = k; $('niveles').innerHTML = levels(k); $('nivel-nota').innerHTML = levelText(k, full(opt.setup)); store.set(PREFS, opt); }
/* Tipo de partida: las listas, las guardadas y la propia. Cambia la ficha del país, porque el carácter también es una regla */
function mode(k, setup) { opt.mode = k; opt.setup = clean(setup); preview = M.newGame({ humans: ['COL'], ...toConfig(opt.setup) }); $('modos').innerHTML = modePicker(opt, savedRules()); $('modo-nota').innerHTML = modeNote(opt); level(opt.difficulty); choose(u.me); }
const paintEditor = (top = false) => { const b = $('editor').querySelector('.ed-b'), y = top ? 0 : b?.scrollTop ?? 0; $('editor').innerHTML = editorView(ed); $('editor').querySelector('.ed-b').scrollTop = y; };
function edit(setup) { ed.setup = clean(setup); ed.code = ''; paintEditor(); }
function showStart() {
  screen = 'inicio'; document.body.dataset.screen = 'inicio'; map.outline = null; map.sel = null; map.targets = null; map.orders = []; map.works = false; map.risks = {};
  $('final').hidden = true; $('inicio').hidden = false; $('eleccion').scrollTop = 0;
  closeEditor();
  const sv = loadSaved(); $('seguir').hidden = !sv; if (sv) $('seguir').innerHTML = `${flag(sv.state.config.humans[0])}<span>${sv.state.over ? 'Seguir la partida' : 'Continuar'}, turno ${sv.state.over ? sv.state.over.turn + 1 : sv.state.turn}</span>`;
  map.setMode('politico'); mode(opt.mode, opt.setup); map.setState(preview, null); pads(); map.focus(Object.keys(PROVINCES), 1.04, true);
}
function closeEditor() { $('editor').hidden = true; $('eleccion').inert = false; }
function loadSaved() { const t = store.get(SAVE); if (!t) return null; try { return Host.load(JSON.stringify(t)); } catch { return null; } }
function begin(host) {
  u.host = host; u.s = host.state; u.me = host.state.config.humans[0]; u.orders = host.orders[u.me]; Object.assign(u, { sel: null, country: null, tab: 'gabinete', back: null, build: null, seg: { ...SEGMENTS }, folds: new Set(), target: null, draft: { kind: null, parts: {}, arms: {} } });
  screen = 'juego'; document.body.dataset.screen = 'juego'; $('inicio').hidden = true; $('final').hidden = true;
  map.outline = null; map.setMode('politico'); map.setState(u.s, u.me); counsel(); render(); sheet(innerWidth >= 900);
  timer = { left: u.s.config.seconds, last: performance.now(), paused: false, hold: false }; alerts = []; u.taught = false; showAlert(); render();
  /* Encuadre inicial: tu país y los vecinos pequeños con frontera terrestre. Una isla se ve sola, con algo de mar alrededor */
  const next = [...new Set(M.HOME[u.me].flatMap(p => M.NEIGHBORS[p].filter(n => !n.sea).map(n => PROVINCES[n.id].origin)))].filter(c => c !== u.me && M.HOME[c].length < 9);
  map.focus([u.me, ...next].flatMap(c => M.HOME[c]), next.length ? 1.1 : 2);
  if (u.s.over) showEnd();
}
/* Los ministros opinan una vez por situación; lo ya hecho se descarta al pintar */
function counsel() { u.memo = {}; u.tips = !u.s.over && u.s.countries[u.me].alive && DIFFICULTIES[u.s.config.difficulty].advice ? advise(u.s, u.me) : []; }

/* ───────── Selección y pintado ───────── */
const resetDraft = () => u.resetDraft();
/* Un toque en el mapa. Con Producción abierta, tocar una provincia propia es elegir dónde construir */
function tap(pid) {
  if (screen === 'inicio') return pid && choose(PROVINCES[pid].origin); if (screen !== 'juego') return;
  if (u.open && u.tab === 'produccion' && pid && M.controller(u.s, pid) === u.me) { u.build = pid; render(); return $('cuerpo').querySelector('.sites .open')?.scrollIntoView({ block: 'nearest' }); }
  if (pid) select(pid); else if (innerWidth < 900) { sheet(false); render(); } else if (u.tab === 'provincia') ACT.tab({ tab: 'gabinete' });
}
/* Al entrar en una provincia o un país se recuerda de dónde se venía */
const enter = tab => { if (!['provincia', 'pais'].includes(u.tab) && u.open) u.back = u.tab; u.tab = tab; };
function select(pid, { fly = false } = {}) {
  u.sel = pid; u.country = null; $('cuerpo').dataset.key = ''; resetDraft(); enter('provincia'); if (!fly) map.lastFocus = null; sheet(true); render();
  if (!fly) map.reveal(pid); else { pads(); map.focus([pid, ...M.NEIGHBORS[pid].filter(n => !n.sea).map(n => n.id)], 1.3); }
}
const VIEWS = {
  gabinete: [cabinetTitle, cabinetView], produccion: [() => ({ title: 'Producción', sub: 'Obras y mercado de recursos' }), productionView], hacienda: [() => ({ title: 'Hacienda', sub: 'Negocios y balance' }), treasuryView],
  desarrollo: [() => ({ title: 'Desarrollo', sub: 'Inversión e investigación' }), growthView], defensa: [() => ({ title: 'Defensa', sub: 'Ejército, aviación y flota' }), defenseView], cancilleria: [() => ({ title: 'Cancillería', sub: 'Tratados, favores y espías' }), foreignView],
  hegemonia: [() => ({ title: 'Hegemonía', sub: u.s.endless ? 'Cuánto continente te falta' : 'Quién va ganando y por qué' }), hegemonyView], nacion: [() => ({ title: N(u.me), flag: u.me, sub: 'Tu carácter, tu habilidad y tu secreto' }), nationView], provincia: [provinceTitle, provinceView], pais: [countryTitle, countryView]
};
const paintOf = () => (u.tab === 'provincia' && u.sel ? wallOf(M.controller(u.s, u.sel)) : u.tab === 'pais' ? wallOf(countryOf(u)) : u.tab === 'nacion' ? wallOf(u.me) : WALL[u.tab]);
function render() {
  if (screen !== 'juego') return;
  if (u.tab === 'provincia' && !u.sel) u.tab = 'gabinete';
  u.orders = u.host.orders[u.me] ?? []; delete u.memo.asuntos; delete u.memo.consejos; u.dangers = u.s.over ? [] : M.dangers(u.s, u.me, u.orders);
  const s = u.s, body = $('cuerpo'), key = u.tab + (u.seg[u.tab] ?? '') + (u.tab === 'provincia' || u.tab === 'pais' ? (u.country ?? u.sel) : ''), top = body.dataset.key === key ? body.scrollTop : 0, [title, view] = VIEWS[u.tab], t = title(u), wall = paintOf(), panel = $('hoja');
  $('caja').innerHTML = topBar(u); $('carrera').innerHTML = race(u, $('carrera').clientWidth);
  panel.style.setProperty('--wall', wall); panel.style.setProperty('--on', inkOn(wall)); panel.dataset.tab = u.tab;
  $('cabeza').innerHTML = `${(u.tab === 'provincia' || u.tab === 'pais') && u.back ? `<button data-act="goback" aria-label="Volver">${icon('volver')}</button>` : ''}${t.flag ? flag(t.flag, 'xl') : ''}<div><h2>${t.title}</h2><p>${t.sub}</p>${t.tags?.length ? `<span class="tags">${t.tags.map(x => `<i>${x}</i>`).join('')}</span>` : ''}</div><button data-act="close" aria-label="Cerrar el panel">${icon('cerrar')}</button>`;
  body.innerHTML = view(u); body.dataset.key = key; body.scrollTop = top;
  $('calle').innerHTML = street(u);
  const n = nextMatter(u), b = $('siguiente'); b.innerHTML = n.html; b.className = n.hot ? 'hot' : ''; for (const k of Object.keys(b.dataset)) delete b.dataset[k]; Object.assign(b.dataset, n.data);
  map.sel = u.open && u.tab === 'provincia' ? u.sel : u.open && u.tab === 'produccion' ? u.build : null; map.orders = u.orders; map.targets = null; map.works = u.open && u.tab === 'produccion';
  if (map.sel && u.tab === 'provincia' && M.controller(s, u.sel) === u.me) map.targets = Object.fromEntries(M.NEIGHBORS[u.sel].filter(n => M.atWar(s, u.me, M.controller(s, n.id))).map(n => [n.id, 'ataque']));
  map.risks = Object.fromEntries(u.dangers.map(m => [m.pid, holdText(m.hold)]));
  map.dirty = true; banner();
}
/* En móvil la hoja tapa medio mapa: al abrirla o cerrarla se vuelve a encuadrar lo que se estaba mirando, salvo que el jugador haya movido la cámara */
function sheet(open) { const was = u.open; u.open = open; document.body.classList.toggle('abierto', open); pads(); if (was !== open && innerWidth < 900 && map.lastFocus) map.focus(...map.lastFocus); }
/* Espacio del mapa que tapan los paneles: la cámara centra en lo que queda libre */
function pads() {
  const wide = innerWidth >= 900, r = id => $(id).getBoundingClientRect();
  if (screen === 'inicio') map.pad = wide ? { l: r('inicio').width + 10, r: 10, t: 10, b: 10 } : { l: 6, r: 6, t: r('portada').bottom + 4, b: Math.max(0, innerHeight - r('eleccion').top) + 4 };
  else { const top = Math.max(r('barra').bottom, $('aviso-meta').hidden ? 0 : r('aviso-meta').bottom) + 8; map.pad = wide ? { l: 64, r: u.open ? innerWidth - r('hoja').left + 10 : 14, t: top, b: innerHeight - r('calle').top + 6 } : { l: 8, r: 8, t: top, b: innerHeight - (u.open ? r('hoja').top : r('pie').top) + 6 }; }
}
let toastId; function toast(t, bad = false) { const e = $('toast'); e.textContent = t; e.className = bad ? 'bad on' : 'on'; clearTimeout(toastId); toastId = setTimeout(() => (e.className = ''), 3200); }
const save = () => (u.s.over && !M.canGoOn(u.s, u.me) ? store.del(SAVE) : store.set(SAVE, u.host.save()));      // una partida ganada, por quien sea, se guarda: se puede seguir desde ahí
function order(o) {
  const r = u.host.addOrder(u.me, o); if (!r.ok) { toast(r.error, true); return false; }
  u.orders = u.host.orders[u.me]; save(); return true;
}
function commit(kind) {
  const parts = Object.entries(u.draft.parts).filter(([, n]) => n > 0), foe = M.controller(u.s, u.sel), before = [...u.orders];
  if (kind === 'atacar' && !M.atWar(u.s, u.me, foe) && !u.orders.some(o => o.t === 'guerra' && o.target === foe) && !order({ t: 'guerra', target: foe })) return;
  for (const [from, n] of parts) if (!order({ t: kind, from, to: u.sel, n })) { u.host.orders[u.me] = before; render(); return; }
  /* Aviación y flota: si ya había una misión para esa provincia, se suma */
  if (kind === 'atacar') for (const arm of M.ARMS) {
    const list = u.host.orders[u.me], old = list.find(o => o.t === 'apoyo' && o.arm === arm && o.to === u.sel), n = u.draft.arms[arm] || 0; if (!n) continue;
    if (old) list.splice(list.indexOf(old), 1);
    if (!order({ t: 'apoyo', arm, to: u.sel, n: n + (old?.n || 0) })) { u.host.orders[u.me] = before; render(); return; }
  }
  toast(kind === 'atacar' ? 'Ataque ordenado. Se resuelve al terminar el turno.' : 'Movimiento ordenado.'); resetDraft(); u.draft.parts = {}; render();
}

/* ───────── Turno ───────── */
function endTurn() {
  if (screen !== 'juego' || u.s.over || timer.hold) return;
  if (!u.host.finish(u.me)) return;
  const { events } = u.host.resolve(); u.s = u.host.state; u.orders = u.host.orders[u.me] ?? [];
  timer.left = u.s.config.seconds; timer.last = performance.now(); save();
  map.setState(u.s, u.me, { events }); counsel(); resetDraft(); u.back = null; u.build = null; u.tab = 'gabinete'; u.seg.gabinete = 'asuntos'; if (innerWidth < 900) sheet(false); render();
  if (u.s.over) return setTimeout(showEnd, map.calm ? 0 : 1900);
  /* Alguien está por ganar: el reloj espera a que se lea la alerta. Se avisa al llegar a la meta y otra vez en el último turno */
  alerts = M.claimants(u.s).filter(k => k.left === 1 || events.some(e => e.kind === 'aspirante' && e.who[0] === k.c)).map(k => k.c).sort((a, b) => (a === u.me) - (b === u.me));
  /* La primera vez que una provincia corre peligro serio se explica cómo defenderla. Después basta con los avisos */
  const first = !store.get(LEARNT) && !u.taught && u.dangers.find(m => m.hold < 0.65);
  if (first) { u.taught = true; alerts.push({ pid: first.pid }); }
  if (alerts.length) { timer.hold = true; setTimeout(showAlert, map.calm ? 0 : 900); }
  const fell = events.filter(e => e.kind === 'aspirante_cae').map(e => headline(e, u.me).title);
  const mine = events.filter(e => e.kind === 'batalla' && e.who.includes(u.me)), lost = mine.filter(e => e.defender === u.me && e.win).length, won = mine.filter(e => e.attacker === u.me && e.win).length;
  const said = lost || won || fell.length ? [[...fell, won && (won === 1 ? 'Conquistaste una provincia' : `Conquistaste ${won} provincias`), lost && (lost === 1 ? 'Perdiste una provincia' : `Perdiste ${lost} provincias`)].filter(Boolean).join(' · '), !!lost] : null;
  if (alerts.length) later = said; else if (said) toast(...said);      // con una alerta delante, el aviso espera
}
setInterval(() => {
  const now = performance.now(), dt = (now - timer.last) / 1000; timer.last = now;
  if (screen !== 'juego' || !u.s || u.s.over) return;
  const free = !u.s.config.seconds, el = $('pausa');
  if (!free && !timer.paused && !timer.hold && !document.hidden) timer.left -= Math.min(dt, 1.5);
  el.querySelector('b').textContent = free ? '∞' : clock(Math.max(0, Math.ceil(timer.left))); el.classList.toggle('prisa', !free && timer.left <= 10 && !timer.paused);
  $('gasto').style.width = free ? '100%' : Math.max(0, 100 * timer.left / u.s.config.seconds) + '%';
  if (!free && timer.left <= 0) { toast('Se acabó el tiempo: el turno termina con tus órdenes.'); endTurn(); }
}, 200);
const clock = t => (t < 60 ? String(t) : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
function pause(v = !timer.paused) { timer.paused = v; $('pausa').firstElementChild.outerHTML = icon(v ? 'sigue' : 'reloj'); $('pausa').setAttribute('aria-label', v ? 'Reanudar el reloj' : 'Pausar el reloj'); document.body.classList.toggle('pausa', v); }

/* ───────── Alerta de hegemonía ───────── */
let alerts = [], later = null;
function showAlert() {
  const c = alerts[0], el = $('alerta'), pid = c?.pid, open = !!c && screen === 'juego' && (pid ? !!M.menace(u.s, u.me, pid, u.orders) : c in u.s.claims);
  el.hidden = !open; timer.hold = open; timer.last = performance.now(); document.body.classList.toggle('espera', open);
  for (const x of document.body.children) if (x !== el && x.id !== 'toast') x.inert = open;       // solo se puede tocar la alerta
  if (!open) { if (later && screen === 'juego') toast(...later); later = null; return; }
  $('toast').className = '';
  $('alerta-caja').innerHTML = pid ? dangerAlert(u, pid) : claimAlert(u, c); el.classList.toggle('mia', c === u.me); $('alerta-caja').scrollTop = 0; el.querySelector('footer button').focus({ preventScroll: true });
}
function banner() {
  const b = claimBanner(u), el = $('aviso-meta'); el.hidden = !b; document.body.classList.toggle('meta', !!b);
  if (b) { el.innerHTML = b.html; el.dataset.c = b.c; el.className = b.mine ? 'mia' : b.last ? 'ultima' : ''; }
}

/* ───────── Final: la historia de la partida sobre el mapa ───────── */
let replay = null;
function finalPads() { const box = $('final').getBoundingClientRect(); map.pad = innerWidth >= 900 ? { l: box.right + 8, r: 10, t: 10, b: 10 } : { l: 8, r: 8, t: 10, b: innerHeight - box.top + 6 }; }
function showEnd() {
  const s = u.s, o = s.over; screen = 'final'; document.body.dataset.screen = 'final'; save();
  $('toast').className = ''; $('final').hidden = false; $('final-texto').innerHTML = ending(s, u.me); const on = M.canGoOn(s, u.me); $('sigue').hidden = !on; $('otra').classList.toggle('go', !on); map.risks = {}; map.works = false;
  finalPads();
  const sl = $('linea'); sl.max = o.turn; sl.value = 0; map.sel = null; map.targets = null; map.orders = []; map.setMode('politico'); map.focus(Object.keys(PROVINCES), 1.04); playHistory();
}
function historyAt(t) { $('linea').value = t; $('linea-n').textContent = t ? `Turno ${t}` : 'Inicio'; map.battles = []; map.setState(mapAt(u.s, +t), u.me, { events: u.s.log.filter(e => e.turn === +t) }); }
function playHistory() { clearInterval(replay); let t = 0; historyAt(0); replay = setInterval(() => { if (++t > u.s.over.turn || screen !== 'final') return clearInterval(replay); historyAt(t); }, Math.max(120, Math.min(1100, 28000 / u.s.over.turn))); }      // una partida larga se cuenta más rápido

/* ───────── Eventos ───────── */
let armed = null;
const ACT = {
  tab(d) { if (u.open && u.tab === d.tab && innerWidth < 900) sheet(false); else { u.tab = d.tab; u.back = null; sheet(true); } render(); },
  open(d) { if (d.k) u.seg[d.view] = d.k; if (d.c) u.against = d.c; u.tab = d.view; u.back = null; sheet(true); render(); },      // abre un panel por la sección indicada
  close() { sheet(false); render(); }, goback() { u.tab = u.back; u.back = null; render(); },
  sel(d) { select(d.p, { fly: true }); },
  country(d) { const l = M.controlled(u.s, d.c); u.country = d.c; if (u.tab === 'pais' && u.back === null && u.open) u.back = 'cancilleria'; enter('pais'); resetDraft(); sheet(true); render(); if (l.length) { pads(); map.focus(l, 1.5); } },
  site(d) { u.build = u.build === d.p ? null : d.p; render(); $('cuerpo').querySelector('.sites .open')?.scrollIntoView({ block: 'nearest' }); if (u.build) map.reveal(u.build); },
  home() { const l = M.controlled(u.s, u.me); if (l.length) { pads(); map.focus(l, 1.3); } },
  order(d) { const o = JSON.parse(decodeURIComponent(d.o)); if (!order(o)) return; if (o.t === 'contratar') { u.against = o.target; $('cuerpo').scrollTop = 0; } resetDraft(); render(); },
  cancel(d) { const bad = u.host.removeOrder(u.me, +d.i); if (bad.length) toast('También se cancelaron órdenes que dependían de esa.'); save(); resetDraft(); render(); },
  step(d) {
    if (M.ARMS.includes(d.from)) { const a = u.draft.arms, free = reachArms(u.s, u.me, u.sel, u.orders).find(x => x.arm === d.from)?.free || 0; a[d.from] = Math.max(0, Math.min(free, (a[d.from] || 0) + +d.d)); return render(); }
    const x = u.sources(u.draft.kind).find(k => k.from === d.from), n = u.draft.parts; n[d.from] = Math.max(0, Math.min(x.free, (n[d.from] || 0) + +d.d)); render(); },
  commit(d) { commit(d.kind); },
  defend(d) {
    const pid = d.p || u.sel, o = M.defenseOptions(u.s, u.me, pid, u.orders).find(x => x.k === d.k), before = [...u.orders]; if (!o) return;
    for (const x of o.orders) if (!order(x)) { u.host.orders[u.me] = before; render(); return; }
    store.set(LEARNT, true); resetDraft(); render(); if (!d.p) $('cuerpo').querySelector('.def')?.scrollIntoView({ block: 'start' });
    const m = M.menace(u.s, u.me, pid, u.orders); toast(d.k === 'replegar' ? 'Repliegue ordenado.' : `${PROVINCES[pid].name}: ${!m || m.hold >= 1 ? 'a salvo este turno' : `${pc(m.hold)} de conservarla`}.`);
  }, more() { u.more = true; render(); },
  propose(d) {
    const r = u.host.command(u.me, { t: 'proponer', to: d.to, kind: d.kind, terms: d.t ? JSON.parse(decodeURIComponent(d.t)) : d.kind === 'paz' ? { winner: d.w || null } : d.kind === 'guerra' ? { against: d.a } : d.p ? { prov: d.p } : {} });
    if (!r.ok) return toast(r.error, true);
    const why = r.verdict && [...r.verdict.factors].sort((a, b) => a[1] - b[1])[0];
    const loud = { prestamo: 'prestamo', credito: 'prestamo', secreto: 'complot', ultimatum: 'ultimatum' }[d.kind], told = loud && (r.accepted || d.kind === 'ultimatum') && u.host.state.log.findLast(e => e.kind === loud); if (told) { const h = headline(told, u.me); toast(`${h.title}.${d.kind === 'ultimatum' && !r.accepted ? ` Tienes hasta el turno ${told.until} para atacar.` : ''}`, !r.accepted); return refresh(); }
    const got = REQUEST[d.kind] && r.accepted && [...u.host.state.log].reverse().find(e => (e.kind === 'favor' || e.kind === 'promesa') && e.who[0] === d.to);
    toast(got ? headline(got, u.me).title + (got.kind === 'favor' ? `: ${String(got.n).replace('.', ',')}. Le debes un favor.` : '.') : r.accepted ? `${N(d.to)} acepta: ${TREATY[d.kind]}.` : `${N(d.to)} no acepta.${why && why[1] < 0 ? ` Lo que más pesó: ${why[0].toLowerCase()}.` : ''}`, !r.accepted); refresh();
  },
  answer(d) { const hard = u.s.proposals.find(p => p.id === +d.id)?.kind === 'ultimatum', r = u.host.command(u.me, { t: 'responder', id: +d.id, accept: !!d.yes }); if (!r.ok) toast(r.error, true); else toast(hard ? (d.yes ? 'Cediste.' : 'Te negaste. Cuida la frontera.') : d.yes ? 'Aceptado.' : 'Rechazado.'); refresh(); },
  /* Mandos que se resuelven en el acto: ayuda, coaliciones y mediación */
  mando(d) {
    const cmd = JSON.parse(decodeURIComponent(d.o)), r = u.host.command(u.me, cmd); if (!r.ok) { toast(r.error, true); return refresh(); }
    const why = r.verdict && [...r.verdict.factors].sort((a, b) => a[1] - b[1])[0];
    if (cmd.t === 'ayuda') toast(`Ayuda enviada a ${N(cmd.to)}.`); else if (cmd.t === 'coalicion') toast(`Nace «${r.bloc.name}» con ${listOf(r.joined.map(N))}.`); else if (cmd.t === 'unirse') toast('Ya formas parte de la coalición.');
    else toast(r.accepted ? `${N(cmd.a)} y ${N(cmd.b)} firman la paz gracias a ti.` : `${N(r.no)} no quiere la paz.${why?.[1] < 0 ? ` Lo que más pesó: ${why[0].toLowerCase()}.` : ''}`, !r.accepted);
    refresh();
  },
  /* Cumbre: votar otra cosa cambia el voto; tocar el mismo lo retira */
  vote(d) { const l = u.host.orders[u.me], i = l.findIndex(o => o.t === 'votar'), old = i < 0 ? null : l.splice(i, 1)[0]; if (old?.v !== +d.v) order({ t: 'votar', v: +d.v, push: false }); else save(); render(); },
  push() { const l = u.host.orders[u.me], i = l.findIndex(o => o.t === 'votar'); if (i < 0) return; const [old] = l.splice(i, 1); if (!order({ ...old, push: !old.push })) l.splice(i, 0, old); render(); },
  press(d) { u.seg.pais = 'presion'; ACT.country(d); }, spy(d) { u.seg.pais = 'espionaje'; ACT.country(d); }, against(d) { u.against = d.c; render(); },
  seg(d) { u.seg[d.view] = d.k; render(); }, fold(d) { u.folds.has(d.k) ? u.folds.delete(d.k) : u.folds.add(d.k); render(); },
  /* Consejos de los ministros: cada uno se ordena entero o nada */
  tip(d) { if (heed(u.tips[+d.i])) toast('Ordenado. Está en Órdenes.'); render(); },
  alltips() { let n = 0; for (const t of [...advice(u)]) n += heed(t, true); resetDraft(); render(); toast(n === 1 ? 'Una orden dada.' : `${n} consejos ordenados. Revísalos en Órdenes.`); },
  talk(d) { u.seg.pais = 'trato'; ACT.country(d); },
  end: endTurn, pause: () => pause(), zoomin: () => map.zoom(1.5), zoomout: () => map.zoom(1 / 1.5),
  layer() { const m = map.mode === 'politico' ? 'relaciones' : 'politico'; map.setMode(m); $('leyenda').hidden = m === 'politico'; $('capas').classList.toggle('on', m !== 'politico'); },
  allnews() { u.allNews = !u.allNews; render(); }, notips() { u.lessons = false; render(); },
  alert(d) { alerts = [d.c]; showAlert(); }, alertok() { alerts.shift(); showAlert(); }, alertgo(d) { alerts.shift(); showAlert(); if (!alerts.length) ACT.country(d); },
  alertdef(d) { alerts.shift(); showAlert(); select(d.p, { fly: true }); },
  play() { store.set(PREFS, opt); const seed = store.get(PLAYED) || 0; store.set(PLAYED, seed + 1); begin(Host.create({ humans: [u.me], difficulty: opt.difficulty, seed, ...toConfig(opt.setup) })); save(); },   // cada partida reparte otros secretos y negocios
  choose(d) { choose(d.c); map.focus(M.HOME[d.c], 3); }, level(d) { level(d.k); },
  /* Partidas a medida */
  mode(d) { const m = MODES.find(x => x.id === d.k); if (m) mode(m.id, m.setup); }, saved(d) { const x = savedRules().find(x => x.name === d.k); if (x) mode('=' + x.name, x.setup); },
  editor() { Object.assign(ed, { me: u.me, saved: savedRules(), name: opt.mode[0] === '=' ? opt.mode.slice(1) : '', code: '' }); ed.setup = opt.setup; $('editor').hidden = false; $('eleccion').inert = true; paintEditor(true); $('editor').querySelector('header button').focus({ preventScroll: true }); },
  closeeditor() { const same = x => JSON.stringify(clean(x.setup)) === JSON.stringify(ed.setup), m = MODES.find(same), x = savedRules().find(same); closeEditor(); mode(x ? '=' + x.name : m ? m.id : 'propia', ed.setup); },
  rule(d) { edit({ ...full(ed.setup), [d.id]: JSON.parse(decodeURIComponent(d.v)) }); $('editor').querySelector(`[data-id="${d.id}"][aria-checked=true],[data-id="${d.id}"]`)?.focus({ preventScroll: true }); },
  group(d) { ed.open.has(d.k) ? ed.open.delete(d.k) : ed.open.add(d.k); paintEditor(); }, resetrules() { edit({}); },
  saverules() { const name = tidyName($('ed-nombre').value); if (!name) { toast('Ponle un nombre primero.', true); return $('ed-nombre').focus(); } store.set(RULESETS, keep(savedRules(), name, ed.setup)); ed.saved = savedRules(); ed.name = name; paintEditor(); toast(`«${name}» guardada en este navegador.`); },
  loadrules(d) { const x = ed.saved.find(x => x.name === d.k); if (x) { ed.name = x.name; edit(x.setup); } }, droprules(d) { store.set(RULESETS, drop(savedRules(), d.k)); ed.saved = savedRules(); if (ed.name === d.k) ed.name = ''; paintEditor(); toast(`«${d.k}» borrada.`); },
  async code() {
    ed.name = tidyName($('ed-nombre').value); ed.code = toCode(ed.name, ed.setup); paintEditor(); const box = $('ed-codigo'); box.focus({ preventScroll: true }); box.select();
    try { await navigator.clipboard.writeText(ed.code); toast('Código copiado.'); } catch { toast('Cópialo del recuadro.'); }
  },
  paste() { const x = fromCode($('ed-pegar').value); if (!x) return toast('Ese código no es de una partida de Hegemonía.', true); ed.name = x.name; edit(x.setup); toast(`Cargada: «${x.name}». Guárdala si quieres conservarla.`); },
  resume() { const h = loadSaved(); if (h) { h.goOn(h.state.config.humans[0]); begin(h); } },
  /* Cuando alguien gana: seguir sin meta y cerrarla cuando se quiera */
  goon() { clearInterval(replay); if (!u.host.goOn(u.me)) return; begin(u.host); save(); toast('Sin meta: conquista el continente o ciérrala desde el menú.'); },
  retire() { $('menu').hidden = true; if (timer.hold || !u.host.retire(u.me)) return; u.s = u.host.state; u.orders = []; render(); showEnd(); },
  again() { clearInterval(replay); showStart(); }, replay: playHistory,
  menu() { $('toast').className = ''; $('cerrar').hidden = !M.canRetire(u.s); $('menu').hidden = !$('menu').hidden; }, quit() { $('menu').hidden = true; showStart(); }
};
function refresh() { u.s = u.host.state; map.setState(u.s, u.me); counsel(); save(); resetDraft(); render(); }
function heed(t, quiet = false) {
  const before = [...u.orders]; if (!t) return false;
  for (const o of t.orders) { if (u.host.orders[u.me].some(x => JSON.stringify(x) === JSON.stringify(o))) continue; const r = u.host.addOrder(u.me, o); if (!r.ok) { u.host.orders[u.me] = before; u.orders = before; if (!quiet) toast(r.error, true); return false; } }
  u.orders = u.host.orders[u.me]; delete u.memo.consejos; save(); return true;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) { if (!$('menu').hidden) $('menu').hidden = true; return; }
  if (b.disabled) return;
  if (b.dataset.confirm && armed !== b) { armed = b; b.classList.add('armed'); b.firstElementChild.textContent = b.dataset.confirm; setTimeout(() => { if (armed === b) { armed = null; if (b.isConnected) screen === 'inicio' ? $('editor').hidden || paintEditor() : render(); } }, 4000); return; }
  armed = null; ACT[b.dataset.act]?.(b.dataset);
});
$('editor').addEventListener('change', e => {
  const c = e.target.dataset.nation, v = e.target.value; if (e.target.id === 'ed-nombre') ed.name = tidyName(v); if (!c) return;
  const k = { ...ed.setup.countries?.[c] }; if (e.target.dataset.k === 'role') { delete k.role; delete k.difficulty; if (v) k[v === 'neutral' ? 'role' : 'difficulty'] = v; } else if (v) k.personality = v; else delete k.personality;
  edit({ ...full(ed.setup), countries: { ...ed.setup.countries, [c]: k } });
});
$('cuerpo').addEventListener('change', e => { const k = { blanco: 'target', presa: 'prey' }[e.target.id]; if (k) { u[k] = e.target.value; render(); } });
$('linea').addEventListener('input', e => { clearInterval(replay); historyAt(+e.target.value); });
addEventListener('resize', () => { screen === 'final' ? finalPads() : pads(); if (screen !== 'juego') map.focus(Object.keys(PROVINCES), 1.04, true); else if (screen === 'juego') render(); });
addEventListener('keydown', e => {
  if (screen === 'inicio' && e.key === 'Escape' && !$('editor').hidden) return ACT.closeeditor();
  if (timer.hold) { if (e.key === 'Escape' && !$('alerta').hidden) ACT.alertok(); return; }
  if (e.target.matches('input,select') || screen !== 'juego' || e.ctrlKey || e.metaKey) return;
  const tabs = ['gabinete', 'produccion', 'hacienda', 'desarrollo', 'defensa', 'cancilleria', 'hegemonia'];
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); pause(); } else if (e.key === 'Escape') ACT.close(); else if (e.key === '+') map.zoom(1.4); else if (e.key === '-') map.zoom(1 / 1.4);
  else if (tabs[+e.key - 1]) ACT.tab({ tab: tabs[+e.key - 1] }); else if (e.key.toLowerCase() === 't') endTurn(); else if (e.key.toLowerCase() === 'r') ACT.layer();
});
for (const el of document.querySelectorAll('[data-i]')) if (!el.dataset.act || el.dataset.i.length > 2) el.insertAdjacentHTML('afterbegin', icon(el.dataset.i));
document.fonts?.ready.then(() => (map.dirty = true));
showStart();
