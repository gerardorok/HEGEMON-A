/* Aplicación: conecta anfitrión, mapa, paneles y reloj. Traduce toques en órdenes; nunca aplica reglas. */
import { B, DIFFICULTIES } from '../datos/balance.js';
import { COUNTRIES, COUNTRY_IDS } from '../datos/paises.js';
import { PROVINCES } from '../datos/provincias.js';
import { N, ENDING, REQUEST, TREATY, headline } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { Host } from '../partida/anfitrion.js';
import { evaluate } from '../ia/diplomatico.js';
import { decide } from '../ia/estratega.js';
import { MapView, mapAt, radius } from './mapa.js';
import { icon } from './iconos.js';
import * as V from './paneles.js';

const $ = id => document.getElementById(id);
const SAVE = 'hegemonia.partida.v1', PREFS = 'hegemonia.opciones.v2', LEARNT = 'hegemonia.defensa.v1', PLAYED = 'hegemonia.partidas.v1';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* sin almacenamiento: se juega igual */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* nada */ } } };

const u = { s: null, me: 'COL', host: null, sel: null, country: null, tab: 'provincia', draft: { kind: null, parts: {}, arms: {} }, allNews: false, tips: true, seen: 0, orders: [],
  seg: { gobierno: 'desarrollo', mundo: 'tabla', pais: 'trato' }, folds: new Set(), target: null,
  opinion: (c, kind, terms) => evaluate(u.s, c, { from: u.me, to: c, kind, terms }),
  /* Lo que una IA haría este turno si nada cambia. Solo lo enseña un informe vigente */
  plan: c => { if (!u.s.countries[c].ai) return []; const s = M.clone(u.s); return M.reading(s, () => decide(s, c).orders); },
  /* Provincias desde las que pueden salir tropas hacia la seleccionada */
  sources(kind) {
    const { s, me, sel } = u, used = M.budget(s, me, u.orders).used, free = p => s.provinces[p].troops - (used[p] || 0);
    const list = kind === 'atacar' ? M.NEIGHBORS[sel].filter(n => M.controller(s, n.id) === me).map(n => ({ from: n.id, sea: n.sea })) : Object.keys(M.reach(s, me, sel, M.moveRange(s, me))).filter(p => p !== sel).map(p => ({ from: p }));
    return list.map(x => ({ ...x, free: free(x.from) })).filter(x => x.free > 0).sort((a, b) => b.free - a.free || (a.from < b.from ? -1 : 1));
  } };
const opt = { difficulty: 'normal', seconds: B.seconds, activeRivals: COUNTRY_IDS.length, start: 'normales', variant: 0, goal: B.goal, ...store.get(PREFS) };
if (opt.activeRivals > 10) opt.activeRivals = COUNTRY_IDS.length;      // «Todos», aunque se guardara con menos países
let preview = M.newGame({ humans: ['COL'] }), screen = 'inicio', timer = { left: 0, last: 0, paused: false, hold: false };

const map = new MapView($('mapa'), { onTap: pid => (screen === 'inicio' ? pid && choose(PROVINCES[pid].origin) : screen === 'juego' && select(pid)) });
window.HEGEMONIA = { u, map, M, radius, get timer() { return timer; } };   // para inspección y pruebas de navegador

/* ───────── Inicio ───────── */
const OPTIONS = [
  ['difficulty', 'Dificultad', Object.entries(DIFFICULTIES).map(([k, d]) => [k, d.name])],
  ['seconds', 'Tiempo por turno', [[60, '1 minuto'], [90, '1 min 30 s'], [120, '2 minutos'], [180, '3 minutos'], [0, 'Sin límite']]],
  ['activeRivals', 'Rivales con ambición', [[5, '5 vecinos'], [10, '10'], [COUNTRY_IDS.length, 'Todos']]],
  ['start', 'Recursos iniciales', [['escasos', 'Escasos'], ['normales', 'Normales'], ['abundantes', 'Abundantes']]],
  ['goal', 'Meta de hegemonía', [[55, '55 PH, corta'], [70, '70 PH'], [85, '85 PH, larga']]],
  ['variant', 'Personalidades de la IA', [[0, 'Clásicas'], ...Array.from({ length: 8 }, (_, i) => [i + 1, 'Reparto ' + (i + 1)])]]
];
function choose(c) { u.me = c; $('ficha').innerHTML = V.pickCard(preview, c); $('jugar').firstChild.textContent = `Gobernar ${N(c)}`; map.outline = M.HOME[c]; map.dirty = true; $('pais').value = c; }
function showStart() {
  screen = 'inicio'; document.body.dataset.screen = 'inicio'; map.outline = null; map.sel = null; map.targets = null; map.orders = [];
  $('final').hidden = true; $('inicio').hidden = false;
  $('pais').innerHTML = COUNTRY_IDS.map(c => `<option value="${c}">${N(c)}</option>`).join('');
  $('opciones').innerHTML = OPTIONS.map(([k, n, list]) => `<label><span>${n}</span><select id="op-${k}">${list.map(([v, t]) => `<option value="${v}" ${String(opt[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('') + `<p class="note" id="op-nota"></p>`;
  $('op-nota').textContent = DIFFICULTIES[opt.difficulty].hint;
  const sv = loadSaved(); $('seguir').hidden = !sv; if (sv) $('seguir').textContent = `Continuar con ${N(sv.state.config.humans[0])}, turno ${sv.state.turn}`;
  map.setMode('politico'); map.setState(preview, null); choose(u.me); pads(); map.focus(Object.keys(PROVINCES), 1.04, true);
}
function loadSaved() { const t = store.get(SAVE); if (!t) return null; try { return Host.load(JSON.stringify(t)); } catch { return null; } }
function begin(host) {
  u.host = host; u.s = host.state; u.me = host.state.config.humans[0]; u.orders = host.orders[u.me]; u.sel = M.CAPITAL[u.me]; u.country = null; u.tab = 'gobierno'; u.draft = { kind: null, parts: {}, arms: {} }; u.seen = 0; u.seg = { gobierno: 'desarrollo', mundo: 'tabla', pais: 'trato' }; u.folds = new Set(); u.target = null;
  screen = 'juego'; document.body.dataset.screen = 'juego'; $('inicio').hidden = true; $('final').hidden = true;
  map.outline = null; map.setMode('politico'); map.setState(u.s, u.me); sheet(innerWidth >= 900);
  timer = { left: u.s.config.seconds, last: performance.now(), paused: false, hold: false }; alerts = []; u.taught = false; showAlert();
  render();
  /* Encuadre inicial: tu país y los vecinos pequeños con frontera terrestre. Una isla se ve sola, con algo de mar alrededor */
  const next = [...new Set(M.HOME[u.me].flatMap(p => M.NEIGHBORS[p].filter(n => !n.sea).map(n => PROVINCES[n.id].origin)))].filter(c => c !== u.me && M.HOME[c].length < 9);
  map.focus([u.me, ...next].flatMap(c => M.HOME[c]), next.length ? 1.1 : 2);
  if (u.s.over) showEnd();
}

/* ───────── Selección y pintado ───────── */
function resetDraft() {
  u.more = false;  u.draft = { kind: null, parts: {}, arms: {} }; if (!u.sel) return;
  const mine = M.controller(u.s, u.sel) === u.me; u.draft.kind = mine ? 'mover' : 'atacar';
  if (!mine) { const src = u.sources('atacar'), landed = src.some(x => !x.sea); for (const x of src) u.draft.parts[x.from] = x.sea && landed ? 0 : Math.max(0, x.free - (x.from === M.CAPITAL[u.me] ? Math.ceil(x.free / 2) : 1)); }
}
function select(pid, { tab = null, fly = false } = {}) {
  u.sel = pid; u.country = null; $('cuerpo').dataset.key = ''; resetDraft();
  if (pid) { u.tab = tab || 'provincia'; sheet(true); }
  render(); if (pid && fly) { pads(); map.focus([pid, ...M.NEIGHBORS[pid].filter(n => !n.sea).map(n => n.id)], 1.3); }
}
const VIEWS = { provincia: V.provinceView, pais: V.countryView, gobierno: V.governmentView, mundo: V.worldView, ordenes: V.ordersView };
function render() {
  if (screen !== 'juego') return;
  u.orders = u.host.orders[u.me] ?? []; const s = u.s, body = $('cuerpo'), key = u.tab + (u.seg[u.tab] ?? '') + (u.tab === 'provincia' || u.tab === 'pais' ? (u.country ?? u.sel) : ''), top = body.dataset.key === key ? body.scrollTop : 0;
  u.dangers = s.over ? [] : M.dangers(s, u.me, u.orders);
  $('recursos').innerHTML = V.topBar(u); $('podio').innerHTML = V.podium(u);
  body.innerHTML = VIEWS[u.tab](u); body.dataset.key = key; body.scrollTop = top;
  for (const b of $('pestanas').children) { b.classList.toggle('on', b.dataset.tab === u.tab); b.setAttribute('aria-selected', b.dataset.tab === u.tab); }
  $('n-ordenes').textContent = u.orders.length || '';
  const news = $('avisos-lista'); news.innerHTML = V.newsView(u); $('todo').textContent = u.allNews ? 'Solo lo relevante' : 'Todo el continente';
  const pend = s.proposals.filter(p => p.to === u.me).length + s.calls.filter(k => k.to === u.me).length; $('n-avisos').textContent = pend || '';
  const urgent = s.log.filter(e => e.turn >= s.turn - 1 && V.relevant(s, u.me, e)).sort((a, b) => (b.kind === 'oferta' || b.kind === 'llamada') - (a.kind === 'oferta' || a.kind === 'llamada') || b.who?.includes(u.me) - a.who?.includes(u.me) || b.imp - a.imp || b.id - a.id)[0];
  $('ultimo').textContent = urgent ? headline(urgent, u.me).title : 'Sin novedades en el frente';
  map.sel = u.sel; map.orders = u.orders; map.targets = null;
  if (u.sel && u.tab === 'provincia' && M.controller(s, u.sel) === u.me) map.targets = Object.fromEntries(M.NEIGHBORS[u.sel].filter(n => M.atWar(s, u.me, M.controller(s, n.id))).map(n => [n.id, 'ataque']));
  map.risks = Object.fromEntries(u.dangers.map(m => [m.pid, V.holdText(m.hold)]));
  /* Franja de peligro: lleva a la peor provincia que no se esté viendo ya */
  const open = document.body.classList.contains('abierto') && u.tab === 'provincia', worst = u.dangers.find(m => !open || m.pid !== u.sel), strip = $('peligro');
  strip.hidden = !worst; if (worst) { strip.innerHTML = V.dangerStrip(u, worst); strip.dataset.p = worst.pid; }
  map.dirty = true; banner();
}
function sheet(open) { document.body.classList.toggle('abierto', open); pads(); }
/* Espacio del mapa que tapan los paneles: la cámara centra en lo que queda libre */
function pads() {
  const wide = innerWidth >= 900, r = id => $(id).getBoundingClientRect();
  if (screen === 'inicio') map.pad = wide ? { l: r('inicio').width + 10, r: 10, t: 10, b: 10 } : { l: 6, r: 6, t: r('portada').bottom + 4, b: Math.max(0, innerHeight - r('eleccion').top) + 4 };
  else map.pad = wide ? { l: r('avisos').right + 10, r: innerWidth - r('panel').left + 10, t: Math.max(r('barra').bottom, r('aviso-meta').bottom) + 8, b: 14 } : { l: 8, r: 8, t: Math.max(r('ticker').bottom, r('podio').bottom, r('aviso-meta').bottom) + 6, b: innerHeight - r('panel').top + 6 };
}
let toastId; function toast(t, bad = false) { const e = $('toast'); e.textContent = t; e.className = bad ? 'bad on' : 'on'; clearTimeout(toastId); toastId = setTimeout(() => (e.className = ''), 3200); }
const save = () => (u.s.over ? store.del(SAVE) : store.set(SAVE, u.host.save()));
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
  map.setState(u.s, u.me, { events }); resetDraft(); render();
  if (u.s.over) return setTimeout(showEnd, map.calm ? 0 : 1900);
  /* Alguien está por ganar: el reloj espera a que se lea la alerta. Se avisa al llegar a la meta y otra vez en el último turno */
  alerts = M.claimants(u.s).filter(k => k.left === 1 || events.some(e => e.kind === 'aspirante' && e.who[0] === k.c)).map(k => k.c).sort((a, b) => (a === u.me) - (b === u.me));
  /* La primera vez que una provincia corre peligro serio se explica cómo defenderla. Después basta con los avisos */
  const first = !store.get(LEARNT) && !u.taught && u.dangers.find(m => m.hold < 0.65);
  if (first) { u.taught = true; alerts.push({ pid: first.pid }); }
  if (alerts.length) { timer.hold = true; setTimeout(showAlert, map.calm ? 0 : 900); }
  const fell = events.filter(e => e.kind === 'aspirante_cae').map(e => headline(e, u.me).title);
  const mine = events.filter(e => e.kind === 'batalla' && e.who.includes(u.me)), lost = mine.filter(e => e.defender === u.me && e.win).length, won = mine.filter(e => e.attacker === u.me && e.win).length;
  if (lost || won || fell.length) toast([...fell, won && `Conquistas: ${won}`, lost && `Provincias perdidas: ${lost}`].filter(Boolean).join(' · '), !!lost);
}
setInterval(() => {
  const now = performance.now(), dt = (now - timer.last) / 1000; timer.last = now;
  if (screen !== 'juego' || !u.s || u.s.over) return;
  const free = !u.s.config.seconds, el = $('reloj');
  if (!free && !timer.paused && !timer.hold && !document.hidden) timer.left -= Math.min(dt, 1.5);
  el.querySelector('b').textContent = free ? '∞' : clock(Math.max(0, Math.ceil(timer.left))); el.classList.toggle('prisa', !free && timer.left <= 10 && !timer.paused);
  $('gasto').style.width = free ? '100%' : Math.max(0, 100 * timer.left / u.s.config.seconds) + '%';
  if (!free && timer.left <= 0) { toast('Se acabó el tiempo: el turno termina con tus órdenes.'); endTurn(); }
}, 200);
const clock = t => (t < 60 ? String(t) : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
function pause(v = !timer.paused) { timer.paused = v; $('pausa').innerHTML = icon(v ? 'sigue' : 'pausa'); $('pausa').setAttribute('aria-label', v ? 'Reanudar el reloj' : 'Pausar el reloj'); document.body.classList.toggle('pausa', v); }

/* ───────── Alerta de hegemonía ───────── */
let alerts = [];
function showAlert() {
  const c = alerts[0], el = $('alerta'), pid = c?.pid, open = !!c && screen === 'juego' && (pid ? !!M.menace(u.s, u.me, pid, u.orders) : c in u.s.claims);
  el.hidden = !open; timer.hold = open; timer.last = performance.now(); document.body.classList.toggle('espera', open);
  for (const x of document.body.children) if (x !== el && x.id !== 'toast') x.inert = open;       // solo se puede tocar la alerta
  if (!open) return;
  $('alerta-caja').innerHTML = pid ? V.dangerAlert(u, pid) : V.claimAlert(u, c); el.classList.toggle('mia', c === u.me); $('alerta-caja').scrollTop = 0; el.querySelector('footer button').focus({ preventScroll: true });
}
function banner() {
  const b = V.claimBanner(u), el = $('aviso-meta'); el.hidden = !b; document.body.classList.toggle('meta', !!b);
  if (b) { el.innerHTML = b.html; el.dataset.c = b.c; el.className = b.mine ? 'mia' : b.last ? 'ultima' : ''; }
}

/* ───────── Final: la historia de la partida sobre el mapa ───────── */
let replay = null;
function showEnd() {
  const s = u.s, o = s.over, won = o.winner === u.me, table = M.ranking(s); screen = 'final'; document.body.dataset.screen = 'final'; store.del(SAVE);
  $('final').hidden = false; map.pad = { l: innerWidth >= 900 ? 420 : 8, r: 10, t: 10, b: innerWidth >= 900 ? 10 : innerHeight * 0.52 };
  const pos = table.findIndex(r => r.c === u.me) + 1, wars = s.log.filter(e => e.kind === 'batalla' && e.win && e.attacker === u.me).length;
  $('final-texto').innerHTML = `<h1>${won ? `${N(u.me)} alcanza la hegemonía` : o.how === 'derrota' ? `${N(u.me)} sale del mapa` : `Gana ${N(o.winner)}`}</h1><p>${ENDING[o.how]} ${won ? 'Se decreta feriado continental.' : pos ? `Terminaste en el puesto ${pos} con ${table[pos - 1].ph} PH y ${wars} ${wars === 1 ? 'conquista' : 'conquistas'}.` : ''}</p>
    <div class="rank">${table.slice(0, 6).map((r, i) => `<div class="${r.c === u.me ? 'me' : ''}"><span>${i + 1}</span><i class="sw" style="background:${COUNTRIES[r.c].color}"></i><b>${N(r.c)}</b><i>${r.ph} PH</i></div>`).join('')}</div>`;
  const sl = $('linea'); sl.max = o.turn; sl.value = 0; map.sel = null; map.targets = null; map.orders = []; map.setMode('politico'); map.focus(Object.keys(PROVINCES), 1.04); playHistory();
}
function historyAt(t) { $('linea').value = t; $('linea-n').textContent = t ? `Turno ${t}` : 'Inicio'; map.battles = []; map.setState(mapAt(u.s, +t), u.me, { events: u.s.log.filter(e => e.turn === +t) }); }
function playHistory() { clearInterval(replay); let t = 0; historyAt(0); replay = setInterval(() => { if (++t > u.s.over.turn || screen !== 'final') return clearInterval(replay); historyAt(t); }, 1100); }

/* ───────── Eventos ───────── */
let armed = null;
const ACT = {
  tab(d) { if (innerWidth < 900 && u.tab === d.tab && document.body.classList.contains('abierto')) sheet(false); else { u.tab = d.tab; sheet(true); } document.body.classList.remove('leyendo'); render(); },
  sel(d) { document.body.classList.remove('leyendo'); select(d.p, { fly: true }); },
  country(d) { document.body.classList.remove('leyendo'); u.sel = M.controlled(u.s, d.c)[0] ? (M.holdsCapital(u.s, d.c) ? M.CAPITAL[d.c] : M.controlled(u.s, d.c)[0]) : u.sel; u.country = d.c; u.tab = 'pais'; resetDraft(); sheet(true); render(); const l = M.controlled(u.s, d.c); if (l.length) map.focus(l, 1.5); },
  home() { const l = M.controlled(u.s, u.me); if (l.length) { pads(); map.focus(l, 1.3); } },
  order(d) { if (order(JSON.parse(decodeURIComponent(d.o)))) { resetDraft(); render(); } },
  cancel(d) { const bad = u.host.removeOrder(u.me, +d.i); if (bad.length) toast('También se cancelaron órdenes que dependían de esa.'); save(); resetDraft(); render(); },
  step(d) {
    if (M.ARMS.includes(d.from)) { const a = u.draft.arms, free = V.reachArms(u.s, u.me, u.sel, u.orders).find(x => x.arm === d.from)?.free || 0; a[d.from] = Math.max(0, Math.min(free, (a[d.from] || 0) + +d.d)); return render(); }
    const x = u.sources(u.draft.kind).find(k => k.from === d.from), n = u.draft.parts; n[d.from] = Math.max(0, Math.min(x.free, (n[d.from] || 0) + +d.d)); render(); },
  commit(d) { commit(d.kind); },
  defend(d) {
    const o = M.defenseOptions(u.s, u.me, u.sel, u.orders).find(x => x.k === d.k), before = [...u.orders]; if (!o) return;
    for (const x of o.orders) if (!order(x)) { u.host.orders[u.me] = before; render(); return; }
    store.set(LEARNT, true); resetDraft(); render(); $('cuerpo').querySelector('.def')?.scrollIntoView({ block: 'start' });
    const m = M.menace(u.s, u.me, u.sel, u.orders); toast(d.k === 'replegar' ? 'Repliegue ordenado.' : `${PROVINCES[u.sel].name}: ${!m || m.hold >= 1 ? 'a salvo este turno' : `${V.pc(m.hold)} de conservarla`}.`);
  }, more() { u.more = true; render(); },
  propose(d) {
    const r = u.host.command(u.me, { t: 'proponer', to: d.to, kind: d.kind, terms: d.kind === 'paz' ? { winner: d.w || null } : d.kind === 'guerra' ? { against: d.a } : d.p ? { prov: d.p } : {} });
    if (!r.ok) return toast(r.error, true);
    const why = r.verdict && [...r.verdict.factors].sort((a, b) => a[1] - b[1])[0];
    const got = REQUEST[d.kind] && r.accepted && [...u.host.state.log].reverse().find(e => (e.kind === 'favor' || e.kind === 'promesa') && e.who[0] === d.to);
    toast(got ? headline(got, u.me).title + (got.kind === 'favor' ? `: ${String(got.n).replace('.', ',')}. Le debes un favor.` : '.') : r.accepted ? `${N(d.to)} acepta: ${TREATY[d.kind]}.` : `${N(d.to)} no acepta.${why && why[1] < 0 ? ` Lo que más pesó: ${why[0].toLowerCase()}.` : ''}`, !r.accepted); refresh();
  },
  answer(d) { const r = u.host.command(u.me, { t: 'responder', id: +d.id, accept: !!d.yes }); if (!r.ok) toast(r.error, true); else toast(d.yes ? 'Aceptado.' : 'Rechazado.'); refresh(); },
  aid(d) { const r = u.host.command(u.me, { t: 'ayuda', to: d.to }); toast(r.ok ? `Ayuda enviada a ${N(d.to)}.` : r.error, !r.ok); refresh(); },
  seg(d) { u.seg[d.view] = d.k; render(); }, fold(d) { u.folds.has(d.k) ? u.folds.delete(d.k) : u.folds.add(d.k); render(); },
  /* Abre una pestaña por la sección indicada */
  open(d) { document.body.classList.remove('leyendo'); if (d.k) u.seg[d.view] = d.k; u.tab = d.view; sheet(true); render(); },
  talk(d) { u.seg.pais = 'trato'; ACT.country(d); },
  end: endTurn, pause: () => pause(), zoomin: () => map.zoom(1.5), zoomout: () => map.zoom(1 / 1.5),
  layer() { const m = map.mode === 'politico' ? 'relaciones' : 'politico'; map.setMode(m); $('leyenda').hidden = m === 'politico'; $('capas').classList.toggle('on', m !== 'politico'); },
  news() { document.body.classList.toggle('leyendo'); }, allnews() { u.allNews = !u.allNews; render(); }, notips() { u.tips = false; render(); },
  alert(d) { alerts = [d.c]; showAlert(); }, alertok() { alerts.shift(); showAlert(); }, alertgo(d) { alerts.shift(); showAlert(); if (!alerts.length) ACT.country(d); },
  alertdef(d) { alerts.shift(); showAlert(); select(d.p, { fly: true }); },
  play() { store.set(PREFS, opt); const seed = store.get(PLAYED) || 0; store.set(PLAYED, seed + 1); begin(Host.create({ humans: [u.me], ...opt, seed })); save(); },   // cada partida reparte otros secretos y negocios
  resume() { const h = loadSaved(); if (h) begin(h); }, again() { clearInterval(replay); showStart(); }, replay: playHistory,
  menu() { $('menu').hidden = !$('menu').hidden; }, quit() { $('menu').hidden = true; showStart(); }
};
function refresh() { u.s = u.host.state; map.setState(u.s, u.me); save(); resetDraft(); render(); }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) { if (!$('menu').hidden) $('menu').hidden = true; return; }
  if (b.disabled) return;
  if (b.dataset.confirm && armed !== b) { armed = b; b.classList.add('armed'); b.firstElementChild.textContent = b.dataset.confirm; setTimeout(() => { if (armed === b) { armed = null; if (b.isConnected) render(); } }, 4000); return; }
  armed = null; ACT[b.dataset.act]?.(b.dataset);
});
$('opciones').addEventListener('change', e => { const k = e.target.id.slice(3), v = e.target.value; opt[k] = isNaN(v) ? v : +v; store.set(PREFS, opt); $('op-nota').textContent = DIFFICULTIES[opt.difficulty].hint; });
$('cuerpo').addEventListener('change', e => { if (e.target.id === 'blanco') { u.target = e.target.value; render(); } });
$('pais').addEventListener('change', e => choose(e.target.value));
$('linea').addEventListener('input', e => { clearInterval(replay); historyAt(+e.target.value); });
addEventListener('resize', () => { pads(); if (screen === 'inicio') map.focus(Object.keys(PROVINCES), 1.04, true); });
addEventListener('keydown', e => {
  if (timer.hold) { if (e.key === 'Escape' && !$('alerta').hidden) ACT.alertok(); return; }
  if (e.target.matches('input,select') || screen !== 'juego' || e.ctrlKey || e.metaKey) return;
  const tabs = ['provincia', 'pais', 'gobierno', 'mundo', 'ordenes'];
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); pause(); } else if (e.key === 'Escape') select(null); else if (e.key === '+') map.zoom(1.4); else if (e.key === '-') map.zoom(1 / 1.4);
  else if (tabs[+e.key - 1]) ACT.tab({ tab: tabs[+e.key - 1] }); else if (e.key.toLowerCase() === 't') endTurn(); else if (e.key.toLowerCase() === 'r') ACT.layer();
});
for (const el of document.querySelectorAll('[data-i]')) if (!el.dataset.act || el.dataset.i.length > 2) el.insertAdjacentHTML('afterbegin', icon(el.dataset.i));
document.fonts?.ready.then(() => (map.dirty = true));
showStart();
