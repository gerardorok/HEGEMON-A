/* Mi país: carácter, habilidad, objetivo secreto, estabilidad y territorio. */
import { B } from '../datos/balance.js';
import { NATIONS } from '../datos/naciones.js';
import { rule, secretsOn } from '../datos/reglas.js';
import { N, NEED, describe, powerText, secretText } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { bar, btn, costText, effects, enc, icon, nd, nf, pips, row, sg, turns } from './piezas.js';

export function character(s, c, level = M.pride(s, c)) {
  const n = NATIONS[c], P = B.pride, has = rule(s, 'pride'), card = (x, cls, k) => `<div class="trait ${cls}"><b>${x.name}</b>${effects(describe(x.mods, k))}<small>${x.joke}</small></div>`;
  return has === 'nada' ? '<p class="note">En esta partida los países no tienen carácter propio.</p>' : `${has === 'desventajas' ? '' : card(n.good, 'ok', P.good[level])}${has === 'ventajas' ? '' : card(n.bad, 'bad', P.bad[level])}`;
}
export function abilityCard(u, c) {
  const { s, me } = u, p = NATIONS[c].power, st = s.countries[c], k = M.powerCost(c), mine = c === me;
  const cond = [p.need && `Condición: ${NEED[p.need[0]](p.need[1])}`, `se repite cada ${turns(p.wait)}`].filter(Boolean).join(' · ');
  const state = M.boosted(s, c) ? 'En marcha' : s.turn < st.ready ? `Lista en ${turns(st.ready - s.turn)}` : 'Lista';
  let act = '';
  if (mine) {
    const list = p.target ? M.aliveIds(s).filter(x => x !== me && M.powerCheck(s, me, x) === null) : [], t = list.includes(u.target) ? u.target : list.sort((a, b) => N(a).localeCompare(N(b)))[0], o = { t: 'habilidad', ...(p.target ? { target: t } : {}) }, on = u.orders.some(x => x.t === 'habilidad');
    act = `${p.target && !on && list.length ? `<select id="blanco" aria-label="País elegido">${list.map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${N(x)}</option>`).join('')}</select>` : ''}${btn('order', on ? 'Ordenada' : `Usar: ${p.name}`, { cls: on ? 'done' : 'main', data: { o: enc(o) }, off: on ? 'Se activa al terminar el turno' : M.checkOrder(s, me, o, u.orders), sub: costText(k) || 'Sin coste' })}`;
  }
  return `<div class="power"><h4>${icon('estrella')}${p.name}<em class="${state === 'Lista' ? 'ok' : ''}">${state}</em></h4><p>${powerText(c)}</p><small>${cond[0].toUpperCase() + cond.slice(1)}. ${p.joke}</small>${act}</div>`;
}
export function secretBox(s, c) {
  const x = s.countries[c].secret, k = M.secretProgress(s, c);
  return `<div class="secret"><h4>${icon('int')}${secretText(x)}</h4>${k ? `${bar(100 * Math.min(1, k[0] / k[1]))}<small>Llevas ${nd(k[0])} de ${nd(k[1])}. Vale ${B.secret} puntos y nadie te los puede quitar.</small>` : `<small>Cumplido en el turno ${x.done}: +${B.secret} puntos para siempre.</small>`}</div>`;
}
const CURSE = { sabotaje: 'Sabotaje', bloqueo: 'Bloqueo naval', privatizar: 'Correo privatizado', cumbre: 'Sanción de la cumbre' };
export function nationView(u) {
  const { s, me } = u, st = s.countries[me], stab = M.stability(s, me), T = M.territory(s, me, M.HOME[me], M.km2), lvl = M.pride(s, me), P = B.pride, next = P.need[lvl + 1], more = next && next - st.techs.length;
  return `${secretsOn(s) ? `<section><h3>Tu objetivo secreto</h3>${secretBox(s, me)}</section>` : ''}
  ${rule(s, 'powers') ? `<section><h3>Tu habilidad</h3>${abilityCard(u, me)}</section>` : ''}
  <section><h3>Carácter</h3>${character(s, me)}
    ${rule(s, 'pride') === 'nada' ? '' : `<div class="seal"><span>Sello nacional</span>${pips(lvl, 3)}</div><p class="note">${lvl === 0 ? 'Sin tu capital pierdes la ventaja y la desventaja pesa más. Recupérala.' : more > 0 ? `Con ${more} ${more === 1 ? 'avance más' : 'avances más'}, la ventaja rendirá ×${nf(P.good[lvl + 1], 1)} y la desventaja pesará ×${nf(P.bad[lvl + 1], 2)}. Si pierdes la capital, pierdes la ventaja.` : 'Al máximo: la ventaja casi se duplica y la desventaja pesa la mitad.'}</p>`}</section>
  ${st.curses.length ? `<section><h3>Problemas en curso</h3>${st.curses.map(x => `<div class="trait bad"><b>${CURSE[x.name] || x.name}</b>${effects(describe(x.mods))}</div>`).join('')}</section>` : ''}
  <section><h3>Estabilidad <em>${stab.value} %</em></h3>${bar(stab.value, stab.value < 60 ? 'bad' : '')}${stab.parts.map(([k, v]) => row(k, sg(v), v < 0 ? 'bad' : '')).join('') || '<p class="note">El país está tranquilo. Sospechosamente tranquilo.</p>'}</section>
  <section><h3>Territorio</h3>${territoryBar(T)}</section>`;
}
export function territoryBar(t) {
  return `<div class="terr"><i style="flex:${t.homePct}" class="own"></i>${t.lostPct ? `<i style="flex:${t.lostPct}" class="lost"></i>` : ''}${t.annexedPct ? `<i style="flex:${t.annexedPct}" class="ann"></i>` : ''}${t.occupiedPct ? `<i style="flex:${t.occupiedPct}" class="occ"></i>` : ''}</div>
  <div class="facts">${row('Nacional controlado', nf(t.homePct) + ' %')}${row('Nacional perdido', nf(t.lostPct) + ' %', t.lostPct ? 'bad' : '')}${row('Anexionado', nf(t.annexedPct) + ' %')}${row('Ocupado', nf(t.occupiedPct) + ' %')}</div>`;
}
