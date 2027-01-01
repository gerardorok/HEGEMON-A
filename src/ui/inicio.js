/* Pantalla de inicio y pantalla final. */
import { B, DIFFICULTIES } from '../datos/balance.js';
import { COUNTRIES, COUNTRY_IDS, COUNTRY_LIST } from '../datos/paises.js';
import { NATIONS } from '../datos/naciones.js';
import { full, rule } from '../datos/reglas.js';
import { KEYS } from '../datos/provincias.js';
import { N, AREA, ENDING, describe, powerText, levelHelp } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { bar, esc, flag, icon, listOf, nf, pips } from './piezas.js';
import { worth } from './hegemonia.js';

/* taken(c) = quién lleva ya ese país en la sala */
export const flagGrid = (me, taken = () => null) => [...COUNTRY_IDS].sort((a, b) => N(a).localeCompare(N(b))).map(c => `<button data-act="choose" data-c="${c}" class="${c === me ? 'on' : ''} ${taken(c) ? 'de-otro' : ''}" aria-pressed="${c === me}" aria-label="${N(c)}${taken(c) ? `, lo lleva ${esc(taken(c).name)}` : ''}" title="${N(c)}${taken(c) ? `, lo lleva ${esc(taken(c).name)}` : ''}">${flag(c)}</button>`).join('');
export const levels = now => Object.entries(DIFFICULTIES).map(([k, d]) => `<button role="radio" data-act="level" data-k="${k}" class="${k === now ? 'on' : ''}" aria-checked="${k === now}">${d.name}</button>`).join('');
/* Con reglas propias, lo que la partida cambia manda sobre lo que diga el nivel */
export const levelText = (k, r = full({})) => { const d = { ...DIFFICULTIES[k] }; for (const x of ['margin', 'calm', 'foes']) d[x] = r[x] ?? d[x]; return `<b>La IA:</b> ${d.hint[0].toLowerCase() + d.hint.slice(1)} <b>Tú:</b> ${levelHelp(d, r)}${d.advice ? ' Además, tus ministros te sugieren jugadas.' : ''}`; };

export function pickCard(s, c) {
  const k = COUNTRIES[c], r = M.economyReport(s, c), max = f => Math.max(...COUNTRY_LIST.map(x => f(x.id))), n = NATIONS[c], has = rule(s, 'pride'), fx = m => describe(m).map(x => x.text).join(', ');
  const meter = (t, v, m, x) => `<div class="mt"><span>${t}</span>${bar(100 * v / m)}<b>${x}</b></div>`, touch = M.TOUCH[c].length, sea = M.HOME[c].some(p => M.NEIGHBORS[p].some(q => q.sea)), keys = M.HOME[c].filter(p => KEYS[p]).map(p => KEYS[p]);
  return `<header>${flag(c, 'xxl')}<div><h2>${k.name}</h2><p>${n.spec}</p></div></header><p class="motto">«${k.motto}»</p>
  ${meter('Ingresos', r.gross, max(x => M.economyReport(s, x).gross), nf(r.gross))}${meter('Ejército', M.mightOf(s, c), max(x => M.mightOf(s, x)), nf(M.mightOf(s, c)))}${meter('Provincias', M.HOME[c].length, 14, M.HOME[c].length)}
  <ul class="kit">${has === 'todo' || has === 'ventajas' ? `<li class="ok"><b>${n.good.name}.</b> ${fx(n.good.mods)}</li>` : ''}${has === 'todo' || has === 'desventajas' ? `<li class="bad"><b>${n.bad.name}.</b> ${fx(n.bad.mods)}</li>` : ''}${rule(s, 'powers') ? `<li class="ab"><b>${n.power.name}.</b> ${powerText(c)}</li>` : ''}</ul>
  <details><summary>Más sobre ${k.name}</summary><p>${k.blurb}</p><div class="devs">${B.areas.map(a => `<div>${icon(a)}<span>${AREA[a].name}</span>${pips(k.dev[a] ?? 0, B.maxLevel)}</div>`).join('')}</div><p class="note">${touch} ${touch === 1 ? 'país' : 'países'} al alcance · ${sea ? 'con rutas marítimas' : 'sin salida al mar'}${keys.length ? ` · guarda la llave «${keys.join('», «')}»` : ''}</p></details>`;
}
export function ending(s, me) {
  const o = s.over, mates = o.with ?? [], won = o.winner === me || mates.includes(me), team = [o.winner, ...mates].filter(c => c !== me).map(N), table = M.ranking(s), pos = table.findIndex(r => r.c === me) + 1, wars = s.log.filter(e => e.kind === 'batalla' && e.win && e.attacker === me).length, works = M.controlled(s, me).reduce((a, p) => a + s.provinces[p].works.length, 0);
  /* En el centro va quien ganó, aunque otro lo haya alcanzado a puntos en el último turno */
  const first = table.find(r => r.c === o.winner) ?? table[0], after = table.filter(r => r !== first), podium = [after[0], first, after[1]].filter(Boolean);
  const provs = M.controlled(s, me).length, left = M.aliveIds(s).length - 1, all = won && o.how === 'ultimo';
  const title = all ? `${N(me)} conquista el continente` : o.how === 'retiro' ? `${N(me)} baja el telón` : mates.length ? won ? `${N(me)} gana con ${listOf(team)}` : `Ganan ${listOf(team)}` : null;
  return `<header>${flag(o.winner, 'giant')}<h1>${title ?? (won ? `${N(me)} alcanza la hegemonía` : o.how === 'derrota' ? `${N(me)} sale del mapa` : `Gana ${N(o.winner)}`)}</h1><p>${ENDING[o.how]} ${o.how === 'retiro' ? `${left === 1 ? 'Queda 1 país' : `Quedan ${left} países`} por conquistar.` : won ? all ? 'Las cumbres regionales ahora caben en una silla.' : 'Se decreta feriado continental.' : s.endless?.winner === me ? `Habías ganado en el turno ${s.endless.since}. Eso no te lo quita nadie.` : pos ? `Terminaste ${pos}.º, con ${worth(s, table[pos - 1])}.` : ''}</p></header>
  <div class="podium">${podium.map(r => `<div class="p${[first, ...after].indexOf(r) + 1}">${flag(r.c, 'xl')}<b>${N(r.c)}</b><i>${s.endless ? r.provs : r.ph}${!s.endless && M.byLand(s) ? '<small> %</small>' : ''}</i></div>`).join('')}</div>
  <div class="sums"><span><b>${o.turn}</b>turnos</span><span><b>${wars}</b>${wars === 1 ? 'conquista tuya' : 'conquistas tuyas'}</span><span><b>${provs}</b>${provs === 1 ? 'provincia' : 'provincias'}</span><span><b>${works}</b>${works === 1 ? 'obra en pie' : 'obras en pie'}</span></div>
  ${M.canGoOn(s, me) ? `<p class="onward"><b>${won ? '¿Seguir?' : '¿Te quedas con las ganas?'}</b> ${won ? 'Sin' : 'Sigue desde aquí, sin'} meta de puntos: hasta conquistar los ${COUNTRY_IDS.length} países o hasta que quieras.</p>` : ''}`;
}
