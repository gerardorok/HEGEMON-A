/* Defensa: provincias en peligro, frentes, ejército, aviación y flota. */
import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import { N, ARM, armText } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { bar, btn, costText, divs, enc, flag, icon, nf, seg } from './piezas.js';
import { rule } from '../datos/reglas.js';
import { mercsView, warsOf } from './mercenarios.js';
import { holdText } from './provincia.js';

/* Con la regla apagada no hay pestañas: solo el ejército */
export function defenseView(u) {
  if (!rule(u.s, 'mercs') || !rule(u.s, 'war')) return forcesView(u); const open = warsOf(u).filter(x => !M.contract(M.preview(u.s, u.me, u.orders), u.me, x)).length;
  return seg(u, 'defensa', [['tropas', 'Tropas'], ['mercenarios', 'Mercenarios', open]]) + (u.seg.defensa === 'mercenarios' ? mercsView(u) : forcesView(u));
}
function forcesView(u) {
  const { s, me, orders } = u, st = s.countries[me], rank = M.aliveIds(s).map(c => [c, M.mightOf(s, c)]).sort((a, b) => b[1] - a[1]), pos = rank.findIndex(r => r[0] === me) + 1, top = rank[0][1];
  const buy = (label, o) => btn('order', label, { data: { o: enc(o) }, off: M.checkOrder(s, me, o, orders), sub: costText(M.orderCost(s, me, o) || {}) });
  const unit = (arm, does) => {
    const n = st[arm], idle = M.idleArms(s, me, arm, orders), q = M.armQuality(s, me, arm) * B.arms[arm].power, o = k => ({ t: 'equipar', arm, n: k });
    return `<div class="unit"><h4>${icon(arm === 'air' ? 'aire' : 'mar')}${ARM[arm].name}: ${armText(arm, n)}</h4><small>${idle === n ? 'Sin misión' : `${idle} sin misión`} · cada uno pesa como ${nf(q, 1)} divisiones · ${nf(B.arms[arm].upkeep, 1)} de dinero por turno</small><p>${does}</p><div class="acts">${buy('Encargar 1', o(1))}${buy('Encargar 2', o(2))}</div></div>`;
  };
  const foes = M.enemies(s, me), v = M.preview(s, me, orders), ships = M.idleArms(s, me, 'navy', orders), cap = M.CAPITAL[me], risky = new Set(u.dangers.map(m => m.pid));
  /* Cada frente: tus provincias que tocan a un enemigo, con lo que tiene al lado */
  const front = M.controlled(s, me).map(p => ({ p, near: M.NEIGHBORS[p].filter(n => M.atWar(s, me, M.controller(s, n.id))) })).filter(x => x.near.length && !risky.has(x.p));
  const levy = [2, 5].map(n => ({ t: 'reclutar', prov: cap, n }));
  return `${u.dangers.length ? `<section><h3>En peligro este turno</h3><div class="dl">${u.dangers.map(m => `<button data-act="sel" data-p="${m.pid}">${flag(m.foe)}<span><b>${PROVINCES[m.pid].name}</b><small>${N(m.foe)} tiene ${divs(m.troops)} al lado; tú, ${m.own}</small></span><strong>${holdText(m.hold)}</strong></button>`).join('')}</div></section>` : ''}
  <section><h3>Ejército <em>${divs(M.armyOf(s, me))}</em></h3>${M.holdsCapital(s, me) ? `<div class="acts">${levy.map(o => buy(`Reclutar ${o.n} en la capital`, o)).join('')}</div><p class="note">Para reclutar o fortificar en otro sitio, toca esa provincia en el mapa.</p>` : '<p class="alertline">Sin la capital no se recluta aquí. Toca otra provincia tuya.</p>'}
    ${front.length ? `<h4 class="sub">Frentes tranquilos</h4><div class="dl calm">${front.map(x => `<button data-act="sel" data-p="${x.p}"><span><b>${PROVINCES[x.p].name}</b><small>${x.near.map(n => PROVINCES[n.id].name).join(', ')}</small></span><strong>${s.provinces[x.p].troops}</strong></button>`).join('')}</div>` : foes.length ? '' : '<p class="note">Estás en paz con todos tus vecinos.</p>'}</section>
  <section><h3>Aire y mar</h3><p class="note">Al atacar o defender eliges cuántos mandas. Los que no tienen misión cubren tu territorio a medias.</p>
    ${unit('air', 'Apoya ataques y defensas a dos provincias de las tuyas, y bombardea.')}${unit('navy', 'Apoya combates en la costa y bloquea puertos: corta el comercio.')}</section>
  ${foes.length ? `<section><h3>Bloquear puertos</h3>${foes.map(e => { const o = { t: 'bloqueo', arm: 'navy', target: e, n: ships }, k = ships > 0 && M.blockadePower(v, me, e, ships); return btn('order', `${flag(e)} ${N(e)}`, { data: { o: enc(o) }, off: ships > 0 ? M.checkOrder(s, me, o, orders) : 'No quedan barcos libres.', sub: k ? (k.works ? `Con ${armText('navy', ships)}: funciona si no la refuerza` : `Su flota es mayor: ${nf(k.d, 1)} contra ${nf(k.a, 1)}`) : '' }); }).join('')}</section>` : ''}
  <section><h3>Los ejércitos del continente <em>eres el ${pos}.º</em></h3><div class="rank might">${rank.slice(0, Math.max(5, pos <= 8 ? pos : 5)).concat(pos > 8 ? [rank[pos - 1]] : []).map(([c, x]) => `<button data-act="country" data-c="${c}" class="${c === me ? 'me' : ''}"><span>${rank.findIndex(r => r[0] === c) + 1}</span>${flag(c)}<b>${N(c)}</b><i>${nf(x)}</i>${bar(100 * x / top)}</button>`).join('')}</div></section>`;
}
