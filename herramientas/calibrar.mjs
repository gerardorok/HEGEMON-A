/* ¿Dicen la verdad los porcentajes? Al invadir: en partidas de IA se ensayan ataques que no estaban previstos, contra lo que el rival
   iba a hacer de todos modos ese turno, y se compara lo anunciado con lo que pasó. Al defender: se toman provincias al alcance de un
   enemigo, se les da a veces un refuerzo o la orden de resistir, y se mira si cayeron.
   Uso: node herramientas/calibrar.mjs [repartos por dificultad] [primer reparto] */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Host } from '../src/partida/anfitrion.js';
import * as M from '../src/motor/index.js';
import { DIFFICULTIES } from '../src/datos/balance.js';

/* Ensaya con distintas fuerzas: todo lo que hay enfrente, dos tercios y algo menos de la mitad */
const SHARE = [1, 0.7, 0.45];
export function trials(s, plan, tick, every = { war: 2, peace: 24 }) {
  const rows = [];
  for (const foe of M.aliveIds(s)) for (const to of M.controlled(s, foe)) for (const c of [...new Set(M.NEIGHBORS[to].map(n => M.controller(s, n.id)))].sort()) {
    if (c === foe || M.allied(s, c, foe)) continue;
    const war = M.atWar(s, c, foe), step = war ? every.war : every.peace;
    if ((!war && M.warCheck(s, c, foe)) || tick.n++ % step) continue;
    const share = SHARE[Math.floor(tick.n / step) % 3];
    let parts = M.NEIGHBORS[to].filter(n => M.controller(s, n.id) === c).map(n => ({ from: n.id, sea: n.sea, n: Math.floor((s.provinces[n.id].troops - 1) * share) })).filter(x => x.n > 0);
    if (parts.some(x => !x.sea)) parts = parts.filter(x => !x.sea);
    if (!parts.length) continue;
    /* Uno de cada tres va con toda la aviación y la flota que lleguen */
    const arms = Object.fromEntries(M.ARMS.map(a => [a, tick.n % 3 === 0 && M.armReach(s, c, a, to) ? s.countries[c][a] : 0]));
    const o = M.odds(s, c, to, parts, arms), rich = M.clone(s); rich.countries[c].res += 99;
    const mine = [...(war ? [] : [{ t: 'guerra', target: foe }]), ...parts.map(x => ({ t: 'atacar', from: x.from, to, n: x.n })), ...M.ARMS.filter(a => arms[a]).map(arm => ({ t: 'apoyo', arm, to, n: arms[arm] }))];
    const fight = M.resolveTurn(rich, { ...plan, [c]: mine }).events.find(e => e.kind === 'batalla' && e.prov === to && e.team.includes(c));
    if (fight) rows.push({ war, arms: !!(arms.air + arms.navy), away: o.away, odds: o.odds, win: +fight.win, close: o.win && o.need <= o.max });
  }
  return rows;
}
export function sieges(s, plan, tick, every = 1) {
  const rows = [];
  for (const c of M.aliveIds(s)) for (const m of M.menaces(s, c)) {
    if (tick.k++ % every) continue;
    const kind = tick.k % 4, t = M.clone(s), orders = kind % 2 ? [{ t: 'resistir', prov: m.pid }] : [];
    Object.assign(t.countries[c], { res: 99 }); if (kind > 1) t.provinces[m.pid].troops += 1 + tick.k % 5;
    const said = M.menace(t, c, m.pid, orders).hold, r = M.resolveTurn(t, { ...plan, [c]: orders }), win = +(M.controller(r.state, m.pid) === c);
    /* La promesa vale frente a los enemigos conocidos: se aparta lo que cae ante quien declara la guerra ese mismo turno */
    const sneak = !win && r.events.some(e => e.kind === 'batalla' && e.prov === m.pid && e.win && !M.atWar(s, c, e.attacker));
    rows.push({ siege: true, odds: said, win, sneak });
  }
  return rows;
}
export function play({ difficulty, variant }, every) {
  const h = Host.create({ humans: [], difficulty, variant: variant % 9, start: ['normales', 'abundantes', 'escasos'][Math.floor(variant / 9) % 3] }), tick = { n: variant, k: variant }, rows = [];
  while (!h.state.over) { const s = h.state; h.resolve(); rows.push(...trials(s, h.lastPlan, tick, every), ...sieges(s, h.lastPlan, tick, every?.siege ?? 2)); }
  return rows;
}

/* Juega varias partidas a la vez, una por núcleo */
export async function rehearse(jobs, every) {
  const cores = Math.min(os.availableParallelism(), jobs.length);
  return (await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: jobs.filter((_, k) => k % cores === i), every } }); w.on('message', ok); w.on('error', no); })))).flat();
}

if (!isMainThread) { if (workerData?.jobs) parentPort.postMessage(workerData.jobs.flatMap(j => play(j, workerData.every))); }
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = +(process.argv[2] || 9), from = +(process.argv[3] || 0), jobs = Object.keys(DIFFICULTIES).flatMap(difficulty => Array.from({ length: n }, (_, i) => ({ difficulty, variant: from + i })));
  const R = await rehearse(jobs);
  const table = rows => { const g = {}; for (const r of rows) { const k = r.odds >= 1 ? 'a salvo' : r.odds >= 0.95 ? '95–99 %' : r.odds >= 0.9 ? '90–94 %' : `${String(Math.floor(r.odds * 10) * 10).padStart(2, '0')}–${Math.floor(r.odds * 10) * 10 + 9} %`; (g[k] ??= []).push(r); } return Object.fromEntries(Object.entries(g).sort().map(([k, l]) => [k, { casos: l.length, anunciado: (100 * l.reduce((a, r) => a + r.odds, 0) / l.length).toFixed(0) + ' %', real: (100 * l.reduce((a, r) => a + r.win, 0) / l.length).toFixed(0) + ' %' }])); };
  const A = R.filter(r => !r.siege), D = R.filter(r => r.siege && !r.sneak), sneak = R.filter(r => r.sneak);
  console.log(`${A.length} ataques y ${D.length + sneak.length} defensas ensayados en ${jobs.length} partidas`);
  console.log('En guerra'); console.table(table(A.filter(r => r.war)));
  console.log('Por sorpresa'); console.table(table(A.filter(r => !r.war)));
  const lone = A.filter(r => r.away); if (lone.length) console.log(`Ataques que dependen de que su aviación salga a otra misión: ${lone.length}, salen bien ${Math.round(100 * lone.reduce((a, r) => a + r.win, 0) / lone.length)} %`);
  console.log('Con aviación o flota'); console.table(table(A.filter(r => r.arms)));
  console.log('Conservar una provincia'); console.table(table(D));
  console.log(`Aparte, ${sneak.length} cayeron ante un país que declaró la guerra ese mismo turno (${sneak.filter(r => r.odds >= 1).length} estaban a salvo de sus enemigos)`);
}
