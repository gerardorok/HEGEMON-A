/* ¿Es más difícil cada nivel, y se puede ganar en el fácil? Cinco jugadores de mentira (jugadores.mjs) juegan una partida con cada país: novato, pasivo, corriente, aconsejado y experto.
   Uso: node herramientas/dificultad.mjs [nivel|todos] [jugador|todos] [repartos] · PAISES=COL,PER juega solo con esos · DETALLE=1 cuenta cómo se perdió cada partida · MERCENARIOS=1 los jugadores contratan mercenarios */
import './ajuste.mjs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DIFFICULTIES } from '../src/datos/balance.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { Host } from '../src/partida/anfitrion.js';
import * as M from '../src/motor/index.js';
import { PLAYERS, expert, novice, ordinary } from './jugadores.mjs';

function play({ dif, who, variant, c }) {
  const h = Host.create({ humans: [c], difficulty: dif, variant }), mem = { k: 0 };
  while (!h.state.over && h.state.turn < 90) { if (h.state.countries[c].alive) who === 'experto' ? expert(h, c, mem) : who === 'novato' ? novice(h, c, mem) : ordinary(h, c, mem, who !== 'pasivo', who === 'aconsejado'); h.finish(c); h.resolve(); }
  const s = h.state, at = t => { const l = Object.entries(s.scores[Math.min(t, s.turn - 1)] ?? s.scores[1]).sort((a, b) => b[1] - a[1]), i = l.findIndex(x => x[0] === c); return { place: i < 0 ? COUNTRY_IDS.length : i + 1, gap: (l[i]?.[1] ?? 0) - Math.max(...l.filter(x => x[0] !== c).map(x => x[1])) }; }, place = M.ranking(s).findIndex(x => x.c === c) + 1;
  return { dif, who, c, t10: at(10), t18: at(18), land: M.controlled(s, c).length / M.HOME[c].length, place: place || COUNTRY_IDS.length, ph: M.scoreOf(s, c).total, path: Object.keys(s.scores).map(t => [s.scores[t][c] ?? 0, Math.max(...Object.entries(s.scores[t]).filter(x => x[0] !== c).map(x => x[1]))]), win: s.over?.winner === c, how: s.over?.how, by: s.over?.winner, claims: s.log.filter(e => e.kind === 'aspirante' && e.who[0] === c).length, stop: s.log.filter(e => (e.kind === 'guerra' || e.kind === 'traicion') && e.stop && e.who[1] === c).length, wars: s.log.filter(e => e.kind === 'guerra' && e.who[1] === c).length, lost: s.log.filter(e => e.kind === 'batalla' && e.win && e.defender === c).length, out: s.over?.how === 'derrota', turn: s.turn };
}

if (!isMainThread) parentPort.postMessage(workerData.map(play));
else {
  const [lv = 'todos', pl = 'todos', n = 1] = process.argv.slice(2), levels = lv === 'todos' ? Object.keys(DIFFICULTIES) : lv.split(','), players = pl === 'todos' ? PLAYERS : pl.split(',');
  const jobs = players.flatMap(who => levels.flatMap(dif => Array.from({ length: +n }, (_, v) => v).flatMap(variant => (process.env.PAISES?.split(',') ?? COUNTRY_IDS).map(c => ({ dif, who, variant, c })))));
  const cores = Math.min(os.availableParallelism(), jobs.length), t0 = performance.now();
  const R = (await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: jobs.filter((_, k) => k % cores === i) }); w.on('message', ok); w.on('error', no); })))).flat();
  for (const who of players) for (const dif of levels) {
    const l = R.filter(r => r.who === who && r.dif === dif), avg = f => l.reduce((a, r) => a + f(r), 0) / l.length;
    console.log(`${who.padEnd(10)} ${DIFFICULTIES[dif].name.padEnd(13)} gana ${String(Math.round(100 * avg(r => +r.win))).padStart(3)} % en ${(l.filter(r => r.win).reduce((a, r) => a + r.turn, 0) / (l.filter(r => r.win).length || 1)).toFixed(0)} turnos · puesto T10 ${avg(r => r.t10.place).toFixed(1)} T18 ${avg(r => r.t18.place).toFixed(1)} · contra el mejor rival T10 ${avg(r => r.t10.gap).toFixed(0)} T18 ${avg(r => r.t18.gap).toFixed(0)} PH · tierra ×${avg(r => r.land).toFixed(2)} · guerras que le declaran ${avg(r => r.wars).toFixed(1)}, provincias que le quitan ${avg(r => r.lost).toFixed(1)} · eliminado ${l.filter(r => r.out).length} de ${l.length}${process.env.DETALLE ? ' · gana con ' + l.filter(r => r.win).map(r => r.c).join(' ') : ''}`);
  }
  if (process.env.DETALLE) for (const r of R.filter(r => !r.win)) console.log(`   ${r.who} ${r.c}: ${r.ph} PH, turno ${r.turn}, gana ${r.by} por ${r.how}; le declararon ${r.wars} guerras y perdió ${r.lost} combates en casa`);
  if (process.env.CURVA) for (const who of players) for (const dif of levels) { const l = R.filter(r => r.who === who && r.dif === dif); console.log(who, dif, [5, 8, 11, 14, 17, 20, 24, 28].map(t => { const k = l.filter(r => r.path[t - 1]); return k.length ? `T${t}: ${(k.reduce((a, r) => a + r.path[t - 1][0], 0) / k.length).toFixed(0)} / ${(k.reduce((a, r) => a + r.path[t - 1][1], 0) / k.length).toFixed(0)}` : ''; }).filter(Boolean).join(' · '), '(tú / mejor rival)'); }
  console.log(`${R.length} partidas en ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}
