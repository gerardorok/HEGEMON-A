/* ¿Es más difícil cada nivel, y se puede ganar en el fácil? Cuatro jugadores de mentira juegan una partida con cada país:
   · pasivo: invierte, investiga, construye algo y firma lo que le ofrecen, pero nunca ataca ni se defiende.
   · corriente: además pide tratados que ve posibles, se defiende con la mejor opción cuando le avisan y ataca si el éxito es del 80 % o más.
   · aconsejado: aplica cada turno todo lo que sugiere el gabinete y, además, se defiende y negocia como el corriente.
   · experto: la IA del nivel Extremo en el lugar de la persona.
   Uso: node herramientas/dificultad.mjs [nivel|todos] [jugador|todos] [repartos] · DETALLE=1 cuenta cómo se perdió cada partida */
import './ajuste.mjs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DIFFICULTIES } from '../src/datos/balance.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { TECH_LIST } from '../src/datos/tecnologias.js';
import { Host } from '../src/partida/anfitrion.js';
import { evaluate, initiatives } from '../src/ia/diplomatico.js';
import { decide } from '../src/ia/estratega.js';
import { advise, pending } from '../src/ia/asesor.js';
import * as M from '../src/motor/index.js';

const AREAS = ['eco', 'tec', 'dip', 'inf', 'mil', 'int'], PLAYERS = ['pasivo', 'corriente', 'aconsejado', 'experto'];

function ordinary(h, c, mem, active, advised) {
  const s = h.state, add = o => h.addOrder(c, o).ok, orders = () => h.orders[c], purse = () => M.budget(s, c, orders());
  for (const p of [...s.proposals]) if (p.to === c && s.proposals.includes(p)) h.command(c, { t: 'responder', id: p.id, accept: !M.REQUESTS.includes(p.kind) || p.kind !== 'guerra' });
  if (active) {
    /* Pide lo que el juego le dice que aceptarían: dos gestiones por turno */
    let asks = 2;
    for (const kind of ['comercio', 'pacto', 'alianza']) for (const x of M.others(c)) {
      if (!asks || !s.countries[x].alive || !(M.TOUCH[c].includes(x) || kind === 'comercio') || h.state.turn - (mem[x + kind] ?? -9) < 5) continue;
      if (M.checkCommand(s, c, { t: 'proponer', to: x, kind, terms: {} }) || evaluate(s, x, { from: c, to: x, kind, terms: {} }).score < 0) continue;
      mem[x + kind] = s.turn; asks--; h.command(c, { t: 'proponer', to: x, kind, terms: {} });
    }
    for (const x of M.enemies(s, c)) for (const winner of [c, null]) if (!M.checkCommand(s, c, { t: 'proponer', to: x, kind: 'paz', terms: { winner } }) && (winner === c || s.turn - M.rel(s, c, x).war.since > 5) && evaluate(s, x, { from: c, to: x, kind: 'paz', terms: { winner } }).score >= 0) { h.command(c, { t: 'proponer', to: x, kind: 'paz', terms: { winner } }); break; }
  }
  const st = h.state;
  if (!st.countries[c].alive) return;
  for (const p of M.controlled(st, c)) if (st.provinces[p].occupier === c) add({ t: 'anexionar', prov: p });
  if (active) {
    for (const m of M.dangers(st, c, orders()).slice(0, 3)) {
      const o = M.defenseOptions(st, c, m.pid, orders()).filter(x => !x.off && x.k !== 'replegar').sort((a, b) => b.hold - a.hold)[0];
      if (o) for (const x of o.orders) add(x);
    }
    let raids = advised ? 0 : 2;
    for (const id of Object.keys(st.provinces)) {
      const foe = M.controller(st, id); if (!raids || foe === c || M.rel(st, c, foe).treaty) continue;
      const war = M.atWar(st, c, foe); if (!war && (st.turn < 4 || M.enemies(st, c).length || M.warCheck(st, c, foe))) continue;
      const used = purse().used, parts = M.NEIGHBORS[id].filter(n => !n.sea && M.controller(st, n.id) === c).map(n => ({ from: n.id, n: st.provinces[n.id].troops - (used[n.id] || 0) - (n.id === M.CAPITAL[c] ? 3 : 1) })).filter(x => x.n > 0);
      if (!parts.length || M.odds(st, c, id, parts).odds < 0.8) continue;
      if (!war && !orders().some(o => o.t === 'guerra' && o.target === foe) && !add({ t: 'guerra', target: foe })) continue;
      let ok = true; for (const p of parts) ok = add({ t: 'atacar', from: p.from, to: id, n: p.n }) && ok; raids--;
    }
  }
  if (advised) { for (const tip of advise(st, c)) if (pending(st, c, [tip], orders()).length) for (const o of tip.orders) add(o); return; }
  for (const t of TECH_LIST) if (add({ t: 'investigar', id: t.id })) break;
  for (const d of M.dealOffers(st, c)) if (add({ t: 'negocio', id: d.id })) break;
  add({ t: 'habilidad', target: M.aliveIds(st).find(x => x !== c && !M.powerCheck(st, c, x)) });
  /* Una obra por turno: explotación si faltan recursos, fábrica si sobran */
  const res = M.economyReport(st, c).res, work = st.countries[c].res + res * 2 < 12 ? 'ext' : 'fab';
  const at = M.controlled(st, c).filter(p => !M.workCheck(st, c, p, work)).sort((a, b) => M.workBase(b, work) - M.workBase(a, work))[0];
  if (at && (active || st.turn % 2)) add({ t: 'construir', prov: at, work });
  if (M.holdsCapital(st, c)) add({ t: 'reclutar', prov: M.CAPITAL[c], n: active ? 2 : 1 });
  for (let i = 0; i < 6; i++) if (add({ t: 'invertir', area: AREAS[(mem.k + i) % 6] })) { mem.k += i + 1; break; }
}
/* La persona juega como la IA del nivel Extremo: mismas órdenes y mismas gestiones */
function expert(h, c, mem) {
  const s = h.state; for (const p of [...s.proposals]) if (p.to === c && s.proposals.includes(p)) h.command(c, { t: 'responder', id: p.id, accept: evaluate(asAI(s, c, mem), c, { from: p.from, to: c, kind: p.kind, terms: p.terms }).score >= 0 });
  if (h.state.countries[c].alive) for (const m of initiatives(asAI(h.state, c, mem), c)) { const { value, ...cmd } = m; (mem.ai ??= {}).asked ??= {}; if (cmd.kind) mem.ai.asked[cmd.to + cmd.kind] = s.turn; h.command(c, cmd); }
  const st = h.state; if (!st.countries[c].alive) return;
  const r = decide(asAI(st, c, mem), c); mem.ai = { ...r.memory, asked: mem.ai?.asked }; for (const o of r.orders) h.addOrder(c, o);
}
const asAI = (s, c, mem) => { const x = M.clone(s); x.countries[c].ai = { personality: 'comercial', difficulty: 'extremo', active: true, memory: mem.ai ?? {} }; return x; };

function play({ dif, who, variant, c }) {
  const h = Host.create({ humans: [c], difficulty: dif, variant }), mem = { k: 0 };
  while (!h.state.over && h.state.turn < 90) { if (h.state.countries[c].alive) who === 'experto' ? expert(h, c, mem) : ordinary(h, c, mem, who !== 'pasivo', who === 'aconsejado'); h.finish(c); h.resolve(); }
  const s = h.state, place = M.ranking(s).findIndex(x => x.c === c) + 1;
  return { dif, who, c, place: place || COUNTRY_IDS.length, ph: M.scoreOf(s, c).total, path: Object.keys(s.scores).map(t => [s.scores[t][c] ?? 0, Math.max(...Object.entries(s.scores[t]).filter(x => x[0] !== c).map(x => x[1]))]), win: s.over?.winner === c, how: s.over?.how, by: s.over?.winner, claims: s.log.filter(e => e.kind === 'aspirante' && e.who[0] === c).length, stop: s.log.filter(e => (e.kind === 'guerra' || e.kind === 'traicion') && e.stop && e.who[1] === c).length, wars: s.log.filter(e => e.kind === 'guerra' && e.who[1] === c).length, lost: s.log.filter(e => e.kind === 'batalla' && e.win && e.defender === c).length, out: s.over?.how === 'derrota', turn: s.turn };
}

if (!isMainThread) parentPort.postMessage(workerData.map(play));
else {
  const [lv = 'todos', pl = 'todos', n = 1] = process.argv.slice(2), levels = lv === 'todos' ? Object.keys(DIFFICULTIES) : lv.split(','), players = pl === 'todos' ? PLAYERS : pl.split(',');
  const jobs = players.flatMap(who => levels.flatMap(dif => Array.from({ length: +n }, (_, v) => v).flatMap(variant => COUNTRY_IDS.map(c => ({ dif, who, variant, c })))));
  const cores = Math.min(os.availableParallelism(), jobs.length), t0 = performance.now();
  const R = (await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: jobs.filter((_, k) => k % cores === i) }); w.on('message', ok); w.on('error', no); })))).flat();
  for (const who of players) for (const dif of levels) {
    const l = R.filter(r => r.who === who && r.dif === dif), avg = f => l.reduce((a, r) => a + f(r), 0) / l.length;
    console.log(`${who.padEnd(10)} ${DIFFICULTIES[dif].name.padEnd(13)} gana ${String(Math.round(100 * avg(r => +r.win))).padStart(3)} % · puesto medio ${avg(r => r.place).toFixed(1)} de ${COUNTRY_IDS.length} · ${avg(r => r.ph).toFixed(0)} PH · ${avg(r => r.turn).toFixed(1)} turnos · llega a la meta ${avg(r => r.claims).toFixed(1)} veces y le declaran ${avg(r => r.stop).toFixed(1)} guerras para impedirlo · eliminado ${l.filter(r => r.out).length} de ${l.length}${process.env.DETALLE ? ' · gana con ' + l.filter(r => r.win).map(r => r.c).join(' ') : ''}`);
  }
  if (process.env.DETALLE) for (const r of R.filter(r => !r.win)) console.log(`   ${r.who} ${r.c}: ${r.ph} PH, turno ${r.turn}, gana ${r.by} por ${r.how}; le declararon ${r.wars} guerras y perdió ${r.lost} combates en casa`);
  if (process.env.CURVA) for (const who of players) for (const dif of levels) { const l = R.filter(r => r.who === who && r.dif === dif); console.log(who, dif, [5, 8, 11, 14, 17, 20, 24, 28].map(t => { const k = l.filter(r => r.path[t - 1]); return k.length ? `T${t}: ${(k.reduce((a, r) => a + r.path[t - 1][0], 0) / k.length).toFixed(0)} / ${(k.reduce((a, r) => a + r.path[t - 1][1], 0) / k.length).toFixed(0)}` : ''; }).filter(Boolean).join(' · '), '(tú / mejor rival)'); }
  console.log(`${R.length} partidas en ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}
