/* ¿Cuánto cambia una guerra cada mercenario? Desde la misma partida y la misma guerra se juegan varios futuros: sin nada, con el dinero que cuesta el más caro para gastarlo en lo de siempre, y con cada mercenario
   más lo que sobra de ese dinero. Así se ve lo que aporta contratarlo y no solo lo que aporta gastar.
   Uso: node herramientas/mercenarios.mjs [id,…|todos] [repartos] [turnos de guerra] [nivel] · FUERTE=1 contra un vecino más fuerte */
import './ajuste.mjs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { MERCS, MERC_IDS } from '../src/datos/mercenarios.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { PROVINCES } from '../src/datos/provincias.js';
import { Host } from '../src/partida/anfitrion.js';
import * as M from '../src/motor/index.js';
import { ordinary } from './jugadores.mjs';

const START = 6, PURSE = Math.max(...MERC_IDS.map(id => MERCS[id].price));
/* Alguien que sabe pelear y conoce a su mercenario: busca el ataque más barato que salga bien, hasta tres por turno, y refuerza lo que peligra */
function fighter(h, c, foe) {
  const add = o => h.addOrder(c, o).ok, orders = () => h.orders[c]; for (const p of [...h.state.proposals]) if (p.to === c && p.kind !== 'paz' && h.state.proposals.includes(p)) h.command(c, { t: 'responder', id: p.id, accept: !M.REQUESTS.includes(p.kind) });
  const s = h.state, m = M.contract(s, c, foe), d = m && MERCS[m.id];
  if (d?.summon) for (const a of M.allies(s, c)) { const o = { t: 'proponer', to: a, kind: 'guerra', terms: { against: foe } }; if (!M.checkCommand(s, c, o)) h.command(c, o); }
  for (const p of M.controlled(s, c)) if (s.provinces[p].occupier === c) add({ t: 'anexionar', prov: p });
  for (const k of M.dangers(s, c, orders()).filter(k => k.foe === foe).slice(0, 2)) { const o = M.defenseOptions(s, c, k.pid, orders()).filter(x => !x.off && x.k !== 'replegar').sort((a, b) => b.hold - a.hold)[0]; if (o) for (const x of o.orders) add(x); }
  /* Con Sun Tzu se espera a que el enemigo se desmorone */
  const wait = d?.calm && m.still < Math.round(d.calm.max / d.calm.step);
  for (let i = 0; i < 3 && !wait; i++) {
    let best = null; const used = M.budget(s, c, orders()).used;
    for (const id of M.controlled(s, foe)) {
      if (orders().some(o => o.t === 'atacar' && o.to === id)) continue;
      const src = M.NEIGHBORS[id].filter(n => M.controller(s, n.id) === c).map(n => ({ from: n.id, n: s.provinces[n.id].troops - (used[n.id] || 0) - (n.id === M.CAPITAL[c] ? 3 : 1) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n); if (!src.length) continue;
      const tries = [src, src.slice(0, 1), src.slice(0, 2)]; if (d?.raid) for (const x of src.slice(0, 3)) tries.push([{ from: x.from, n: Math.min(x.n, d.raid.max) }]); for (const k of [0.5, 0.75]) tries.push(src.slice(0, 2).map(x => ({ from: x.from, n: Math.ceil(x.n * k) })));
      for (const parts of tries) { const f = M.odds(s, c, id, parts); if (f.odds < 0.75) continue; const v = PROVINCES[id].eco + 3 - 0.35 * f.attack.troops + 2 * f.odds; if (!best || v > best.v) best = { v, id, parts }; }
    }
    if (!best) break; for (const p of best.parts) add({ t: 'atacar', from: p.from, to: best.id, n: p.n });
  }
  /* Concentra: los reclutas y las tropas del interior van a la provincia desde la que más se puede atacar */
  const at = M.controlled(s, c), near = at.filter(p => M.NEIGHBORS[p].some(n => M.controller(s, n.id) === foe)), hub = near.sort((a, b) => s.provinces[b].troops - s.provinces[a].troops || (a < b ? -1 : 1))[0] ?? M.CAPITAL[c];
  for (const p of at) if (!near.includes(p)) { const n = s.provinces[p].troops - (M.budget(s, c, orders()).used[p] || 0) - (p === M.CAPITAL[c] ? 3 : 1); if (n > 0) add({ t: 'mover', from: p, to: hub, n }); }
  for (let n = 8; n; n--) if (add({ t: 'reclutar', prov: hub, n })) break; for (const area of ['mil', 'eco', 'inf']) if (M.budget(s, c, orders()).money > 20 && add({ t: 'invertir', area })) break;
}
const measure = (s, c, foe) => { const eco = l => l.reduce((a, p) => a + PROVINCES[p].eco, 0), home = eco(M.HOME[c]); return { land: eco(M.controlled(s, c)) / home, gone: 1 - eco(M.HOME[c].filter(p => M.controller(s, p) === c)) / home, took: eco(M.controlled(s, c).filter(p => PROVINCES[p].origin !== c)) / home, own: eco(M.controlled(s, c).filter(p => PROVINCES[p].origin !== c && s.provinces[p].owner === c)) / home, ph: M.scoreOf(s, c).total, army: M.mightOf(s, c), theirs: M.mightOf(s, foe), money: s.countries[c].money, peace: !M.atWar(s, c, foe) }; };

function branch({ c, variant, ids, turns, level }) {
  const h = Host.create({ humans: [c], difficulty: level, variant }), mem = { k: 0 }; while (h.state.turn < START) { ordinary(h, c, mem, false, false); h.finish(c); h.resolve(); }
  const s = h.state; if (s.over || !s.countries[c].alive) return [];
  /* El rival: el vecino de fuerza más parecida o, con FUERTE=1, el que más se acerca a una vez y media la propia */
  const goal = process.env.FUERTE ? 1.5 : 1, far = x => Math.abs(Math.log(M.mightOf(s, x) / M.mightOf(s, c) / goal)), foe = M.TOUCH[c].filter(x => s.countries[x].alive && !M.atWar(s, c, x)).sort((a, b) => far(a) - far(b) || (a < b ? -1 : 1))[0]; if (!foe) return [];
  Object.assign(M.rel(s, c, foe), { war: { since: s.turn, by: c }, treaty: null, trade: false, truceUntil: 0 }); h.prune(); const base = h.save(), size = M.sizeOf(c) / M.sizeOf('COL'), out = [];
  for (const id of ids) {
    const g = Host.load(base), st = g.state.countries[c]; if (MERCS[id]) { if (M.hireCheck(g.state, c, id, foe)) { out.push({ id, c, off: true }); continue; } M.hire(g.state, c, id, foe); } if (id !== 'nada') st.money += Math.round((PURSE - (MERCS[id]?.price ?? 0)) * size);
    for (let i = 0; i < turns && !g.state.over && g.state.countries[c].alive; i++) { if (M.atWar(g.state, c, foe)) fighter(g, c, foe); else ordinary(g, c, mem, false, false); g.finish(c); g.resolve(); }
    out.push({ id, c, ...measure(g.state, c, foe), sum: g.state.countries[c].mercs.find(m => m.foe === foe)?.sum });
  }
  return out;
}

if (!isMainThread) parentPort.postMessage(workerData.flatMap(branch));
else {
  const [pick = 'todos', n = 1, turns = 7, level = 'normal'] = process.argv.slice(2), ids = ['nada', 'dinero', ...(pick === 'todos' ? MERC_IDS : pick.split(','))], jobs = Array.from({ length: +n }, (_, v) => v).flatMap(variant => COUNTRY_IDS.map(c => ({ c, variant, ids, turns: +turns, level })));
  const cores = Math.min(os.availableParallelism(), jobs.length), t0 = performance.now();
  const R = (await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: jobs.filter((_, k) => k % cores === i) }); w.on('message', ok); w.on('error', no); })))).flat();
  const row = id => R.filter(r => r.id === id && !r.off), avg = (l, f) => l.reduce((a, r) => a + f(r), 0) / (l.length || 1), base = Object.fromEntries(row('dinero').map((r, i) => [i, r]));
  console.table(Object.fromEntries(ids.map(id => { const l = row(id); return [id, { guerras: l.length, 'tierra propia': avg(l, r => r.land).toFixed(2), perdido: `${Math.round(100 * avg(l, r => r.gone))} %`, conquistado: `${Math.round(100 * avg(l, r => r.took))} %`, anexado: `${Math.round(100 * avg(l, r => r.own))} %`, puntos: avg(l, r => r.ph).toFixed(0), 'tu ejército': avg(l, r => r.army).toFixed(1), 'el suyo': avg(l, r => r.theirs).toFixed(1), dinero: avg(l, r => r.money).toFixed(0), 'mejor que con dinero': `${Math.round(100 * avg(l, r => { const b = R.find(x => x.id === 'dinero' && x.c === r.c); return +(r.land > b.land + 0.01) - +(r.land < b.land - 0.01); }))}`, aporta: Object.entries(l.reduce((a, r) => { for (const k in r.sum || {}) a[k] = (a[k] || 0) + r.sum[k] / l.length; return a; }, {})).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' ') }]; })));
  console.log(`${R.length} guerras de ${turns} turnos en ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}
