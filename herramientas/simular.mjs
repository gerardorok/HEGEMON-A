/* Partidas completas solo con IA para medir el balance. Usa todos los núcleos.
   node herramientas/simular.mjs [variantes por dificultad] [dificultad|todas] [--detalle]
   Para probar un cambio de reglas sin tocar el código: AJUSTE='{"hold":2}' node herramientas/simular.mjs */
import './ajuste.mjs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Host } from '../src/partida/anfitrion.js';
import * as M from '../src/motor/index.js';
import { COUNTRY_IDS, COUNTRIES } from '../src/datos/paises.js';
import { B, DIFFICULTIES, PERSONALITY_ORDER } from '../src/datos/balance.js';


/* Nueve repartos de personalidades y, a partir de ahí, otros recursos iniciales: todas las partidas son distintas */
function play({ difficulty, v }) {
  const h = Host.create({ humans: [], difficulty, variant: v % 9, start: ['normales', 'abundantes', 'escasos'][Math.floor(v / 9) % 3] });
  const g = { difficulty, v, wars: 0, helping: 0, betray: 0, won: 0, lost: 0, annex: 0, fall: 0, revolt: 0, peace: 0, tech: 0, deals: 0, ops: 0, scandal: 0, favors: 0, promises: 0, refused: 0, bombs: 0, blocks: 0, powers: 0, secrets: {}, claims: 0, drops: 0, rejected: {}, treaties: {}, press: {} };
  const PRESS = new Set(['sancion', 'levanta', 'coalicion', 'adhesion', 'sale', 'disuelta', 'ultimatum', 'farol', 'prestamo', 'vence', 'complot', 'cumplido', 'plantado', 'enfriado', 'filtracion', 'mediacion', 'cumbre', 'misterio']), tag = e => e.kind + (e.ok === undefined ? '' : e.ok ? '+' : '−') + (e.motion ? ' ' + e.motion : '') + (e.kind === 'misterio' ? ' ' + e.op : '');
  while (!h.state.over && h.state.turn < 120) {
    const r = h.resolve();
    for (const c in r.rejected) for (const b of r.rejected[c]) { const k = b.order.t + ': ' + b.error; g.rejected[k] = (g.rejected[k] || 0) + 1; }
  }
  const s = h.state;
  for (const e of s.log) {
    if (PRESS.has(e.kind)) g.press[tag(e)] = (g.press[tag(e)] || 0) + 1; if (e.kind === 'paz') g.press['paz ' + (e.winner ? e.mode || 'tierra' : 'blanca')] = (g.press['paz ' + (e.winner ? e.mode || 'tierra' : 'blanca')] || 0) + 1;
    if (e.kind === 'guerra') { g.wars++; g.helping += +e.helping; } else if (e.kind === 'traicion') { g.wars++; g.betray++; } else if (e.kind === 'batalla') g[e.win ? 'won' : 'lost']++;
    else if (e.kind === 'anexion') g.annex++; else if (e.kind === 'colapso') g.fall++; else if (e.kind === 'sublevacion') g.revolt++; else if (e.kind === 'paz') g.peace++; else if (e.kind === 'avance') g.tech++; else if (e.kind === 'negocio') g.deals++; else if (e.kind === 'operacion') g.ops++; else if (e.kind === 'escandalo') g.scandal++; else if (e.kind === 'favor') g.favors++; else if (e.kind === 'promesa') g.promises++; else if (e.kind === 'negativa') g.refused++; else if (e.kind === 'bombardeo') g.bombs++; else if (e.kind === 'bloqueo') g.blocks++; else if (e.kind === 'habilidad') g.powers++; else if (e.kind === 'secreto') g.secrets[e.secret.id] = (g.secrets[e.secret.id] || 0) + 1; else if (e.kind === 'aspirante') g.claims++; else if (e.kind === 'aspirante_cae') g.drops++;
    else if (e.kind === 'tratado') g.treaties[e.treaty] = (g.treaties[e.treaty] || 0) + 1;
  }
  g.over = s.over; g.table = M.ranking(s); g.dealt = {}; for (const c of COUNTRY_IDS) g.dealt[s.countries[c].secret.id] = (g.dealt[s.countries[c].secret.id] || 0) + 1;
  /* ¿Cuántas veces cambia de manos el primer puesto? */
  g.changes = 0; let was = null; for (const t in s.scores) { const top = Object.entries(s.scores[t]).sort((a, b) => b[1] - a[1])[0][0]; if (was && was !== top) g.changes++; was = top; }
  g.onTop = s.log.filter(e => (e.kind === 'guerra' || e.kind === 'traicion') && s.scores[e.turn - 1] && Object.entries(s.scores[e.turn - 1]).sort((a, b) => b[1] - a[1])[0][0] === e.who[1]).length;
  g.parts = Object.fromEntries(M.scoreOf(s, s.over.winner).parts.map(p => [p.k, p.pts]));
  g.all = Object.fromEntries(M.aliveIds(s).map(c => [c, Object.fromEntries(M.scoreOf(s, c).parts.map(p => [p.k, p.pts]))]));
  g.persona = Object.fromEntries(COUNTRY_IDS.map(c => [c, s.countries[c].ai.personality]));
  return g;
}

if (!isMainThread) {
  parentPort.postMessage(workerData.map(play));
} else {
  const n = +(process.argv[2] || 8), which = process.argv[3]?.startsWith('--') || !process.argv[3] ? 'todas' : process.argv[3], detail = process.argv.includes('--detalle');
  const jobs = (which === 'todas' ? Object.keys(DIFFICULTIES) : [which]).flatMap(difficulty => Array.from({ length: n }, (_, v) => ({ difficulty, v })));
  const cores = Math.min(os.availableParallelism(), jobs.length), t0 = performance.now();
  const G = (await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, no) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: jobs.filter((_, k) => k % cores === i) });
    w.on('message', ok); w.on('error', no);
  })))).flat().sort((a, b) => (a.difficulty + a.v < b.difficulty + b.v ? -1 : 1));

  const avg = f => (G.reduce((a, g) => a + f(g), 0) / G.length).toFixed(1), count = f => G.reduce((o, g) => { const k = f(g); o[k] = (o[k] || 0) + 1; return o; }, {});
  if (detail) for (const g of G) console.log(g.difficulty.padEnd(12), 'v' + g.v, 'T' + g.over.turn, g.over.how.padEnd(10), g.table.slice(0, 5).map(r => `${r.c}:${r.ph}(${r.provs})`).join(' '), `· guerras ${g.wars} conquistas ${g.won} anexiones ${g.annex} colapsos ${g.fall}`, JSON.stringify(g.parts));
  console.log(`${G.length} partidas en ${((performance.now() - t0) / 1000).toFixed(1)} s · duración ${avg(g => g.over.turn)} turnos (${Math.min(...G.map(g => g.over.turn))}–${Math.max(...G.map(g => g.over.turn))}) · menos de 12 turnos: ${G.filter(g => g.over.turn < 12).length} · PH del ganador ${avg(g => g.table[0].ph)} · segundo ${avg(g => g.table[1].ph)}`);
  console.log(`por partida: guerras ${avg(g => g.wars)} (por un aliado ${avg(g => g.helping)}, traiciones ${avg(g => g.betray)}) · asaltos ganados ${avg(g => g.won)} y rechazados ${avg(g => g.lost)} · anexiones ${avg(g => g.annex)} · sublevaciones ${avg(g => g.revolt)} · paces ${avg(g => g.peace)} · colapsos ${avg(g => g.fall)} · alianzas ${avg(g => g.treaties.alianza || 0)}, pactos ${avg(g => g.treaties.pacto || 0)}, comercio ${avg(g => g.treaties.comercio || 0)}`);
  console.log(`por partida: avances ${avg(g => g.tech)} · negocios ${avg(g => g.deals)} · habilidades ${avg(g => g.powers)} · espionaje sin huella ${avg(g => g.ops)} y descubierto ${avg(g => g.scandal)} · favores ${avg(g => g.favors)}, promesas de guerra ${avg(g => g.promises)}, negativas ${avg(g => g.refused)} · bombardeos ${avg(g => g.bombs)}, bloqueos ${avg(g => g.blocks)}`);
  const press = {}; for (const g of G) for (const k in g.press) press[k] = (press[k] || 0) + g.press[k]; console.log('presión y compromisos por partida:', Object.entries(press).sort().map(([k, v]) => `${k} ${(v / G.length).toFixed(1)}`).join(' · '));
  console.log(`el primer puesto cambia de manos ${avg(g => g.changes)} veces y recibe ${avg(g => g.onTop)} declaraciones de guerra`);
  const sec = {}; for (const g of G) for (const k in g.dealt) { (sec[k] ??= [0, 0])[1] += g.dealt[k]; sec[k][0] += g.secrets[k] || 0; }
  console.log('objetivos secretos cumplidos:', Object.entries(sec).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]).map(([k, [a, b]]) => `${k} ${Math.round(100 * a / b)} %`).join(' · '));
  console.log('finales', count(g => g.over.how), `· alertas de hegemonía por partida ${avg(g => g.claims)}, frenadas ${avg(g => g.drops)}`);
  const wins = count(g => g.persona[g.over.winner]), seats = {};
  for (const g of G) for (const c of COUNTRY_IDS) seats[g.persona[c]] = (seats[g.persona[c]] || 0) + 1;
  console.log('índice de victoria por personalidad (1 = lo esperable):', PERSONALITY_ORDER.map(p => `${p} ${((wins[p] || 0) / G.length / (seats[p] / G.length / COUNTRY_IDS.length)).toFixed(1)}`).join(' · '));
  const keys = [...new Set(G.flatMap(g => Object.keys(g.parts)))];
  console.log('de dónde salen los PH del ganador:', keys.map(k => `${k} ${avg(g => g.parts[k] || 0)}`).join(' · '));
  const bad = {}; for (const g of G) for (const k in g.rejected) bad[k] = (bad[k] || 0) + g.rejected[k];
  if (Object.keys(bad).length) console.log('órdenes de IA rechazadas al resolver', bad);
  const T = COUNTRY_IDS.map(c => {
    const rows = G.map(g => ({ i: g.table.findIndex(r => r.c === c), g })), live = rows.filter(r => r.i >= 0);
    return { c, win: G.filter(g => g.over.winner === c).length / G.length, live: live.length / G.length, ph: live.reduce((a, r) => a + r.g.table[r.i].ph, 0) / (live.length || 1), pos: rows.reduce((a, r) => a + (r.i < 0 ? COUNTRY_IDS.length : r.i + 1), 0) / G.length, prov: live.reduce((a, r) => a + r.g.table[r.i].provs, 0) / (live.length || 1) };
  }).sort((a, b) => b.win - a.win || a.pos - b.pos);
  const mean = {}; for (const g of G) for (const c in g.all) for (const k in g.all[c]) for (const [who, n] of [[c, G.length], [g.persona[c], seats[g.persona[c]]]]) { (mean[who] ??= {})[k] = (mean[who][k] || 0) + g.all[c][k] / n; }
  if (process.argv.includes('--partes')) console.table(Object.fromEntries(Object.entries(mean).sort().map(([c, m]) => [c, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, +v.toFixed(1)]))])));
  console.table(Object.fromEntries(T.map(t => [COUNTRIES[t.c].name, { gana: (100 * t.win).toFixed(0) + '%', sobrevive: (100 * t.live).toFixed(0) + '%', PH: t.ph.toFixed(0), puesto: t.pos.toFixed(1), provincias: `${t.prov.toFixed(1)} / ${M.HOME[t.c].length}` }])));
}
