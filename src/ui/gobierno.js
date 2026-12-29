/* Pestaña Gobierno: desarrollo, dinero, fuerzas y carácter nacional. */
import { B } from '../datos/balance.js';
import { NATIONS } from '../datos/naciones.js';
import { BRANCHES, TECHS, TECH_LIST } from '../datos/tecnologias.js';
import { N, AREA, ARM, DEAL, NEED, armText, describe, powerText, secretText } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { bar, btn, costText, divs, effects, enc, flag, fold, icon, nd, nf, pips, row, seg, sg, turns } from './piezas.js';

const say = mods => describe(mods).map(x => x.text).join(' · ');
const buy = (u, label, o, opt = {}) => btn('order', label, { data: { o: enc(o) }, off: M.checkOrder(u.s, u.me, o, u.orders), sub: costText(M.orderCost(u.s, u.me, o) || {}), ...opt });

export function governmentView(u) {
  const { s, me, orders } = u, st = s.countries[me], offers = orders.some(o => o.t === 'negocio') ? 0 : M.dealOffers(s, me).filter(d => !M.checkOrder(s, me, { t: 'negocio', id: d.id }, orders)).length;
  const lab = !st.study && !orders.some(o => o.t === 'investigar') && TECH_LIST.some(t => !M.checkOrder(s, me, { t: 'investigar', id: t.id }, orders));
  const power = !orders.some(o => o.t === 'habilidad') && M.powerCheck(s, me) === null;
  return seg(u, 'gobierno', [['desarrollo', 'Desarrollo', lab ? '!' : ''], ['dinero', 'Dinero', offers || ''], ['fuerzas', 'Fuerzas'], ['nacion', 'Nación', power ? '!' : '']]) + { desarrollo: growth, dinero: money, fuerzas: forces, nacion: nation }[u.seg.gobierno](u);
}

/* ───────── Desarrollo ───────── */
function growth(u) {
  const { s, me, orders } = u, st = s.countries[me];
  return `<section><h3>Invertir</h3><p class="note">Un nivel por área y turno. Lo que gastas aquí no está en la frontera.</p><div class="inv">${B.areas.map(a => {
    const k = M.investCost(s, me, a), queued = orders.some(o => o.t === 'invertir' && o.area === a), off = queued ? 'En marcha' : M.checkOrder(s, me, { t: 'invertir', area: a }, orders);
    return `<div>${icon(a)}<div><b>${AREA[a].name}</b>${pips(st.dev[a] + (queued ? 1 : 0), B.maxLevel)}<small>${AREA[a].does}</small></div>${btn('order', queued ? 'En marcha' : k ? `${k.money}` : 'Máximo', { cls: queued ? 'done' : 'main', data: { o: enc({ t: 'invertir', area: a }) }, off: k ? off : 'Nivel 5', sub: k?.cap ? `${k.cap} industria` : 'dinero' })}</div>`;
  }).join('')}</div></section>
  <section><h3>Investigar</h3>${research(u)}</section>`;
}
function research(u) {
  const { s, me, orders } = u, st = s.countries[me], plan = orders.find(o => o.t === 'investigar'), id = plan?.id ?? st.study?.id;
  const time = id && M.studyTime(s, me, id), left = plan ? time : st.study?.left;
  const now = id ? `<div class="card now">${icon('ciencia')}<div><b>${TECHS[id].name}</b><p>${say(TECHS[id].mods)}</p>${bar(100 * (1 - left / Math.max(left, TECHS[id].time)), 'ok')}<small>${plan ? 'Empieza al terminar el turno' : `Lista en ${turns(left)}`}</small></div></div>` : '';
  const tech = t => {
    const has = M.hasTech(s, me, t.id), off = has ? null : M.checkOrder(s, me, { t: 'investigar', id: t.id }, orders);
    return has ? `<div class="tech has"><b>${t.name}</b><small>${say(t.mods)}</small></div>` : `<button class="tech" data-act="order" data-o="${enc({ t: 'investigar', id: t.id })}" ${off ? 'disabled' : ''}><b>${t.name}</b><small>${say(t.mods)}</small><em>${off && !id ? off : `${M.studyCost(s, me, t.id)} dinero · ${turns(M.studyTime(s, me, t.id))}`}</em></button>`;
  };
  const tree = `<div class="tree">${Object.entries(BRANCHES).map(([b, x]) => {
    const [base, one, two] = TECH_LIST.filter(t => t.branch === b), done = M.hasTech(s, me, base.id), pick = [one, two].find(t => M.hasTech(s, me, t.id));
    return `<div><h4>${x.name}</h4>${done ? pick ? tech(base) + tech(pick) : `${tech(base)}<p class="or">Ahora elige uno. El otro se cierra.</p><div class="two">${tech(one)}${tech(two)}</div>` : `${tech(base)}<small class="then">Después: ${one.name} (${say(one.mods)}) o ${two.name} (${say(two.mods)})</small>`}</div>`;
  }).join('')}</div>`;
  return `<p class="note">Un proyecto a la vez. En una partida no da tiempo a todo: elige qué país quieres ser.</p>${now}${id ? fold(u, 'arbol', 'Ver el árbol completo', tree) : tree}`;
}

/* ───────── Dinero ───────── */
function money(u) {
  const { s, me, orders } = u, r = M.economyReport(s, me), st = s.countries[me], b = M.budget(s, me, orders), mk = s.market, d = Math.round((mk.price - mk.last) * 100) / 100;
  const line = (k, v) => (Math.abs(v) >= 0.05 ? `<div class="row"><span>${k}</span><b class="${v < 0 ? 'bad' : ''}">${sg(v, 1)}</b></div>` : '');
  const signed = orders.find(o => o.t === 'negocio'), lots = Math.min(B.market.limit, Math.floor(b.res));
  const deal = o => `<div class="card deal ${signed?.id === o.id ? 'done' : ''}"><div><b>${DEAL[o.id].name(o)}</b><p>${DEAL[o.id].does(o)}</p><small>${DEAL[o.id].joke}</small></div>${buy(u, signed?.id === o.id ? 'Firmado' : 'Firmar', { t: 'negocio', id: o.id }, { cls: signed ? '' : 'main', sub: '', off: signed ? (signed.id === o.id ? 'Al terminar el turno' : 'Solo uno por turno') : M.checkOrder(s, me, { t: 'negocio', id: o.id }, orders) })}</div>`;
  const live = st.deals.map(x => { const ok = M.dealOk(s, me, x), n = x.until - s.turn + 1; return `<div class="row"><span>${DEAL[x.id].name(x)}<small>${x.pay < 0 ? 'Pagas' : 'Cobras'} ${n <= 1 ? 'este turno' : `en ${turns(n)}`}${ok ? '' : ' · hoy no se cumple la condición'}</small></span><b class="${ok && x.pay > 0 ? '' : 'bad'}">${sg(x.pay)}</b></div>`; }).join('');
  return `<section><h3>Negocios de este turno</h3><p class="note">Tres ofertas que cambian cada turno. Puedes firmar una.</p><div class="deals">${M.dealOffers(s, me).map(deal).join('')}</div>${live ? `<h4 class="sub">En marcha</h4>${live}` : ''}</section>
  <section><h3>Mercado de recursos</h3><p class="price"><b>${nf(mk.price, 2)}</b> por recurso <em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? `sube ${nf(d, 2)}` : d < 0 ? `baja ${nf(-d, 2)}` : 'estable'}</em></p><p class="note">Sube con las guerras y cuando todos compran. Baja cuando todos venden.</p>
    <div class="acts">${buy(u, 'Comprar 5', { t: 'comprar', n: 5 })}${lots > 5 ? buy(u, `Vender ${lots}`, { t: 'vender', n: lots }, { sub: `+${nd(-M.orderCost(s, me, { t: 'vender', n: lots }).money)} dinero` }) : ''}${buy(u, 'Vender 5', { t: 'vender', n: 5 }, { sub: `+${nd(-M.orderCost(s, me, { t: 'vender', n: 5 }).money)} dinero`, off: b.res < 5 ? 'No tienes tantos' : M.checkOrder(s, me, { t: 'vender', n: 5 }, orders) })}</div></section>
  <section><h3>Balance por turno</h3>${line('Producción nacional', r.plain)}${line('Carácter nacional y avances', r.extra)}${line('Comercio', r.trade)}${line('Peajes', r.toll)}${line(`Mantenimiento de ${divs(r.troops)}`, -r.upkeep)}${line(`Mantenimiento de ${armText('air', st.air)} y ${armText('navy', st.navy)}`, -r.arms)}${line('Ocupaciones', -r.occupation)}<div class="row total"><span>Resultado</span><b class="${r.net < 0 ? 'bad' : ''}">${sg(r.net, 1)}</b></div>
    ${r.net < 0 ? '<p class="note bad">Si el dinero llega a cero, desertarán tropas.</p>' : ''}</section>`;
}

/* ───────── Fuerzas ───────── */
function forces(u) {
  const { s, me, orders } = u, st = s.countries[me], rank = M.aliveIds(s).map(c => [c, M.mightOf(s, c)]).sort((a, b) => b[1] - a[1]), pos = rank.findIndex(r => r[0] === me) + 1, top = rank[0][1];
  const unit = (arm, does) => {
    const n = st[arm], idle = M.idleArms(s, me, arm, orders), q = M.armQuality(s, me, arm) * B.arms[arm].power, o = k => ({ t: 'equipar', arm, n: k });
    return `<div class="unit">${icon(arm === 'air' ? 'aire' : 'mar')}<div><b>${ARM[arm].name}: ${armText(arm, n)}</b><small>${idle === n ? 'Sin misión' : `${idle} sin misión`} · cada uno pesa como ${nf(q, 1)} divisiones · ${nf(B.arms[arm].upkeep, 1)} de dinero por turno</small><p>${does}</p></div><div class="acts">${buy(u, `Encargar 1`, o(1))}${buy(u, `Encargar 2`, o(2))}</div></div>`;
  };
  const foes = M.enemies(s, me), v = M.preview(s, me, orders), ships = M.idleArms(s, me, 'navy', orders);
  return `<section><h3>Fuerza militar: ${nf(M.mightOf(s, me))}, ${pos}.ª del continente</h3><div class="rank thin">${rank.slice(0, Math.max(4, pos <= 6 ? pos : 4)).map(([c, x], i) => `<button data-act="country" data-c="${c}" class="${c === me ? 'me' : ''}"><span>${i + 1}</span>${flag(c)}<b>${N(c)}</b>${bar(100 * x / top, 'ink')}<i>${nf(x)}</i></button>`).join('')}</div></section>
  <section><h3>Aire y mar</h3><p class="note">Al atacar o defender eliges cuántos mandas. Los que no tienen misión cubren tu territorio a medias. La superioridad ayuda, pero sin divisiones no se toma nada.</p>
    ${unit('air', 'Apoya ataques y defensas a dos provincias de las tuyas, y bombardea.')}${unit('navy', 'Apoya combates en la costa y bloquea puertos: corta el comercio.')}</section>
  ${foes.length ? `<section><h3>Bloqueos</h3>${foes.map(e => { const o = { t: 'bloqueo', arm: 'navy', target: e, n: ships }, k = ships > 0 && M.blockadePower(v, me, e, ships); return btn('order', `Bloquear los puertos de ${N(e)}`, { data: { o: enc(o) }, off: ships > 0 ? M.checkOrder(s, me, o, orders) : 'No quedan barcos libres.', sub: k ? (k.works ? `Con ${armText('navy', ships)}: funciona si no la refuerza` : `Su flota es mayor: ${nf(k.d, 1)} contra ${nf(k.a, 1)}`) : '' }); }).join('')}</section>` : ''}`;
}

/* ───────── Nación ───────── */
export function character(s, c, level = M.pride(s, c)) {
  const n = NATIONS[c], P = B.pride;
  return `<div class="trait ok"><b>${n.good.name}</b>${effects(describe(n.good.mods, P.good[level]))}<small>${n.good.joke}</small></div><div class="trait bad"><b>${n.bad.name}</b>${effects(describe(n.bad.mods, P.bad[level]))}<small>${n.bad.joke}</small></div>`;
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
  return `<div class="power"><div class="pt">${icon('estrella')}<b>${p.name}</b><em class="${state === 'Lista' ? 'ok' : ''}">${state}</em></div><p>${powerText(c)}</p><small>${cond[0].toUpperCase() + cond.slice(1)}. ${p.joke}</small>${act}</div>`;
}
export function secretBox(s, c) {
  const x = s.countries[c].secret, k = M.secretProgress(s, c);
  return `<p class="goal">${secretText(x)}</p>${k ? `${bar(100 * Math.min(1, k[0] / k[1]), 'gold')}<p class="note">Llevas ${nd(k[0])} de ${nd(k[1])}. Vale ${B.secret} PH y nadie te los puede quitar.</p>` : `<p class="state ok">Cumplido en el turno ${x.done}: +${B.secret} PH para siempre.</p>`}`;
}
const CURSE = { sabotaje: 'Sabotaje', bloqueo: 'Bloqueo naval', privatizar: 'Correo privatizado' };
function nation(u) {
  const { s, me } = u, st = s.countries[me], stab = M.stability(s, me), T = M.territory(s, me, M.HOME[me], M.km2), lvl = M.pride(s, me), P = B.pride, next = P.need[lvl + 1], more = next && next - st.techs.length;
  return `<section><h3>${NATIONS[me].spec}</h3>${character(s, me)}
    <div class="seal"><span>Sello nacional</span>${pips(lvl, 3)}</div><p class="note">${lvl === 0 ? 'Sin tu capital pierdes la ventaja y la desventaja pesa más. Recupérala.' : more > 0 ? `Con ${more} ${more === 1 ? 'avance más' : 'avances más'}, la ventaja rendirá ×${nf(P.good[lvl + 1], 1)} y la desventaja pesará ×${nf(P.bad[lvl + 1], 2)}. Si pierdes la capital, pierdes la ventaja.` : 'Al máximo: la ventaja casi se duplica y la desventaja pesa la mitad.'}</p></section>
  <section><h3>Habilidad nacional</h3>${abilityCard(u, me)}</section>
  <section><h3>Tu objetivo secreto</h3>${secretBox(s, me)}</section>
  ${st.curses.length ? `<section><h3>Problemas en curso</h3>${st.curses.map(x => `<div class="trait bad"><b>${CURSE[x.name] || x.name}</b>${effects(describe(x.mods))}</div>`).join('')}</section>` : ''}
  <section><h3>Estabilidad: ${stab.value} %</h3>${bar(stab.value, stab.value < 60 ? 'bad' : 'ok')}${stab.parts.map(([k, v]) => row(k, sg(v), v < 0 ? 'bad' : '')).join('') || '<p class="note">El país está tranquilo. Sospechosamente tranquilo.</p>'}</section>
  <section><h3>Territorio</h3>${territoryBar(T)}</section>`;
}
export function territoryBar(t) {
  return `<div class="terr"><i style="flex:${t.homePct}" class="own"></i>${t.lostPct ? `<i style="flex:${t.lostPct}" class="lost"></i>` : ''}${t.annexedPct ? `<i style="flex:${t.annexedPct}" class="ann"></i>` : ''}${t.occupiedPct ? `<i style="flex:${t.occupiedPct}" class="occ"></i>` : ''}</div>
  <div class="facts">${row('Nacional controlado', nf(t.homePct) + ' %')}${row('Nacional perdido', nf(t.lostPct) + ' %', t.lostPct ? 'bad' : '')}${row('Anexionado', nf(t.annexedPct) + ' %')}${row('Ocupado', nf(t.occupiedPct) + ' %')}</div>`;
}
