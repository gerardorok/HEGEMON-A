/* Mercenarios: a quién contratar para cada guerra, cuánto cobra y qué está haciendo quien ya trabaja para ti. Todo lo que afirma sale del motor. */
import { MERCS, MERC_IDS } from '../datos/mercenarios.js';
import { PROVINCES } from '../datos/provincias.js';
import { N } from '../datos/textos.js';
import { rule } from '../datos/reglas.js';
import * as M from '../motor/index.js';
import { btn, divs, enc, flag, fold, icon, listOf, nd, nf, pc } from './piezas.js';

const P = id => PROVINCES[id].name;
/* Guerras en curso y las que se declaran este turno: cada una admite un mercenario */
export const warsOf = u => [...new Set([...M.enemies(u.s, u.me), ...u.orders.filter(o => o.t === 'guerra').map(o => o.target)])];
/* Quien ya pelea contra foe, o quien empezará este turno: { m, now } */
export function serving(u, foe) {
  const m = M.contract(u.s, u.me, foe); if (m) return { m, now: true };
  const soon = M.contract(M.preview(u.s, u.me, u.orders), u.me, foe); return soon ? { m: soon, now: false } : null;
}
/* Lo que está haciendo ahora mismo, con cifras */
function status(u, m) {
  const { s, me } = u, d = MERCS[m.id], foe = N(m.foe), spots = M.prey(s, me, m), up = M.growth(s, me, m), names = l => listOf(l.map(P));
  if (d.shield) return m.at.length ? `Este turno protege ${names(m.at)}.` : `Ninguna provincia tuya corre peligro frente a ${foe}.`;
  if (d.levy) return m.at.length ? `Este turno se alza gente en ${names(m.at)}.` : `Nadie se alza: ninguna provincia tuya corre peligro frente a ${foe}.`;
  if (d.ambush) return spots.length ? `Este turno golpea en ${names(spots)}.` : 'No encuentra tropas que emboscar.';
  if (d.bribe) return spots.length ? `Este turno compra tropas en ${names(spots)}.` : 'No hay tropas enemigas junto a tu frontera.';
  if (d.corsair) { const k = M.plunder(s, me, m); return k ? `Este turno le quita ${nf(k, 1)} de dinero.` : 'Su caja está vacía: no hay qué robar.'; }
  if (d.streak) return `${m.streak ? `Racha de ${m.streak} ${m.streak === 1 ? 'combate ganado' : 'combates ganados'}` : 'Sin racha todavía'}: +${pc(up)} de fuerza.`;
  if (d.calm) { const k = Math.min(d.calm.max, d.calm.step * m.still); return k ? `${foe} ya perdió un ${pc(k)} de su fuerza contra ti.` : `Si este turno no lo atacas, ${foe} empieza a perder fuerza.`; }
  if (d.family) { const n = M.allies(s, me).length; return n ? `Tienes ${n} ${n === 1 ? 'aliado' : 'aliados'}: +${pc(up)}. Pídeles que entren en la guerra.` : 'Te quedaste sin aliados: no aporta nada.'; }
  if (d.revolt) { const n = M.seized(s, me, m.foe).length; return n ? `Se rebelan las ${n === 1 ? 'tierras' : `${n} provincias`} que te ocupa.` : `${foe} no te ocupa nada, pero ya ingresa menos.`; }
  if (d.nopeace) { const t = M.peaceFrom(s, me, m.foe); return t ? `Sin paz posible hasta el turno ${t}.` : 'Ya te deja firmar la paz.'; }
  if (d.reveal) return M.overhears(s, me, m.foe) ? '' : 'Empieza a escuchar el turno que viene.';
  return '';
}
/* Lo que lleva aportado, para saber si valió lo que costó */
const DEEDS = { turned: n => `decidió ${n} ${n === 1 ? 'combate' : 'combates'} que iban a salir al revés`, join: n => `sumó ${divs(n)} a tu ejército`, back: n => `te devolvió ${divs(n)}`, kill: n => `le quitó ${divs(n)}`, freed: n => `liberó ${n} ${n === 1 ? 'provincia' : 'provincias'}`, money: n => `te dio ${nf(n)} de dinero` };
const record = m => { const l = Object.keys(DEEDS).filter(k => m.sum[k]).map(k => DEEDS[k](m.sum[k])); return l.length ? `<p class="deeds">Hasta ahora ${listOf(l)}.</p>` : ''; };
/* Lo que cambiaría en lo que tienes entre manos: el ataque que preparas o ya ordenaste, y la provincia que más peligra */
function effect(u, id, foe) {
  const { s, me, orders, sel, draft } = u, v0 = M.preview(s, me, orders), v1 = M.preview(s, me, [...orders, { t: 'contratar', id, target: foe }]), out = [], show = x => pc(x);
  const mine = draft.kind === 'atacar' && sel && M.controller(s, sel) === foe ? Object.entries(draft.parts).filter(([, n]) => n > 0).map(([from, n]) => ({ from, n })) : [];
  const to = mine.length ? sel : orders.find(o => o.t === 'atacar' && M.controller(s, o.to) === foe)?.to, parts = to ? [...orders.filter(o => o.t === 'atacar' && o.to === to).map(o => ({ from: o.from, n: o.n })), ...mine] : [];
  if (parts.length) { const [a, b] = [v0, v1].map(v => M.odds(v, me, to, parts).odds); if (Math.abs(b - a) >= 0.005) out.push(`Tu ataque a ${P(to)}: de ${show(a)} a ${show(b)}`); }
  const risk = u.dangers.find(k => k.foe === foe); if (risk) { const a = risk.hold, b = M.menace(v1, me, risk.pid, orders)?.hold ?? 1; if (Math.abs(b - a) >= 0.005) out.push(`Conservar ${P(risk.pid)}: de ${show(a)} a ${b >= 1 ? 'a salvo' : show(b)}`); }
  return out;
}
/* Ficha de quien ya está contratado */
export function hiredCard(u, foe) {
  const k = serving(u, foe); if (!k) return ''; const { m, now } = k, d = MERCS[m.id], say = status(u, m);
  return `<div class="merc on"><i class="mf">${icon('m_' + m.id)}</i><div><h4>${d.name}</h4><small>${now ? `Pelea contra ${N(foe)} desde el turno ${m.since}` : `Contratado: pelea contra ${N(foe)} desde este turno`}</small><p>${d.does(d)}</p><p class="but">${d.but(d)}</p>${say ? `<p class="doing">${say}</p>` : ''}${record(m)}
    ${d.reveal && M.overhears(u.s, u.me, foe) ? `<div class="acts">${btn('spy', `Ver qué planea ${N(foe)}`, { cls: 'main', data: { c: foe } })}</div>` : ''}</div></div>`;
}
/* Del más barato al más caro. Con una guerra elegida, primero los que se pueden contratar ya; los demás, con su precio y el motivo */
function market(u, foe) {
  const { s, me, orders } = u, purse = M.budget(s, me, orders).money;
  const all = [...MERC_IDS].sort((a, b) => MERCS[a].price - MERCS[b].price).map(id => { const o = { t: 'contratar', id, target: foe }, cost = M.hirePrice(me, id), off = foe && M.checkOrder(s, me, o, orders); return { id, o, cost, off: off && cost > purse && /dinero/.test(off) ? `Te faltan ${nd(cost - purse)} de dinero.` : off }; });
  const card = ({ id, o, cost, off }) => { const d = MERCS[id], buy = foe && !off; return `<article class="merc ${off ? 'off' : ''}"><i class="mf">${icon('m_' + id)}</i><div><h4>${d.name}</h4><small>${d.skill}</small><p>${d.does(d)}</p><p class="but">${d.but(d)}</p>${foe ? effect(u, id, foe).map(x => `<p class="gain">${icon('subir')}${x}</p>`).join('') : ''}${off ? `<p class="why">${off}</p>` : ''}</div>${buy ? btn('order', `Contratar por ${cost}`, { data: { o: enc(o), id } }) : `<b class="fee">${cost}<span>dinero</span></b>`}</article>`; };
  if (!foe) return `<div class="mercs">${all.map(card).join('')}</div>`; const yes = all.filter(x => !x.off), no = all.filter(x => x.off);
  return `${yes.length ? `<section><h3>Disponibles hoy</h3><div class="mercs">${yes.map(card).join('')}</div></section>` : ''}${no.length ? `<section><h3>${yes.length ? 'Los demás' : 'Hoy no puedes contratar a nadie'}</h3><div class="mercs">${no.map(card).join('')}</div></section>` : ''}`;
}
export function mercsView(u) {
  const wars = warsOf(u), foe = wars.includes(u.against) ? u.against : wars.find(x => !serving(u, x)) ?? wars[0] ?? null, have = foe && serving(u, foe);
  const pick = wars.length > 1 ? `<div class="chips">${wars.map(x => `<button class="chip ${x === foe ? 'on' : ''}" data-act="against" data-c="${x}" aria-pressed="${x === foe}">${flag(x)}${N(x)}${serving(u, x) ? ` ${icon('m_' + serving(u, x).m.id)}` : ''}</button>`).join('')}</div>` : '';
  const rules = 'Uno por guerra. Cobra una sola vez, pelea desde este mismo turno y se va cuando la guerra termina. No hay devoluciones.';
  if (!foe) return `<section><h3>Mercenarios</h3><p class="lead1">Se contratan para una guerra, y hoy no tienes ninguna.</p><p class="note">${rules}</p>${market(u, null)}</section>`;
  return `<section><h3>Guerra con ${N(foe)}</h3>${pick}${have ? hiredCard(u, foe) : `<p class="note">${rules}</p>`}</section>
  ${have ? `<section>${fold(u, 'mercenarios', 'Ver a los demás', market(u, null))}</section>` : market(u, foe)}`;
}
/* Acceso desde otros paneles: quien pelea ya o el botón para buscar a alguien */
export function hireBox(u, foe) {
  if (!rule(u.s, 'mercs')) return ''; const k = serving(u, foe);
  return `<section><h3>Mercenario para esta guerra</h3>${k ? hiredCard(u, foe) : btn('open', 'Contratar a un mercenario', { data: { view: 'defensa', k: 'mercenarios', c: foe }, sub: 'Personajes famosos que pelean por dinero' })}</section>`;
}
