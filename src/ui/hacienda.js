/* Hacienda: negocios del turno y balance. */
import { DEAL, N, armText } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { bar, btn, divs, enc, flag, sg, turns } from './piezas.js';

export function treasuryView(u) {
  const { s, me, orders } = u, r = M.economyReport(s, me), st = s.countries[me], signed = orders.find(o => o.t === 'negocio');
  const deal = o => `<div class="deal ${signed?.id === o.id ? 'done' : ''}"><h4>${o.with ? flag(o.with) : ''}${DEAL[o.id].name(o)}</h4><p>${DEAL[o.id].does(o)}</p><small>${DEAL[o.id].joke}</small>${btn('order', signed?.id === o.id ? 'Firmado' : 'Firmar', { cls: signed ? '' : 'main', data: { o: enc({ t: 'negocio', id: o.id }) }, off: signed ? (signed.id === o.id ? 'Al terminar el turno' : 'Solo uno por turno') : M.checkOrder(s, me, { t: 'negocio', id: o.id }, orders) })}</div>`;
  const live = st.deals.map(x => { const ok = M.dealOk(s, me, x), n = x.until - s.turn + 1; return `<div class="row"><span>${DEAL[x.id].name(x)}<small>${x.pay < 0 ? 'Pagas' : 'Cobras'} ${n <= 1 ? 'este turno' : `en ${turns(n)}`}${ok ? '' : ' · hoy no se cumple la condición'}</small></span><b class="${ok && x.pay > 0 ? '' : 'bad'}">${sg(x.pay)}</b></div>`; }).join('');
  const pacts = [...s.loans.filter(l => l.from === me || l.to === me).map(l => ({ c: l.to === me ? l.from : l.to, t: l.to === me ? `Le debes a ${N(l.from)}` : `${N(l.to)} te debe`, d: `Se paga al terminar el turno ${l.due}`, v: l.to === me ? -l.pay : l.pay })), ...s.tributes.filter(t => t.from === me || t.to === me).map(t => ({ c: t.to === me ? t.from : t.to, t: t.to === me ? `Reparaciones de ${N(t.from)}` : `Reparaciones a ${N(t.to)}`, d: `Cada turno, hasta el ${t.until}`, v: (t.to === me ? 1 : -1) * M.tributeValue(s, t.from) }))];
  const inn = [['Producción nacional', r.plain], ['Fábricas', r.made], ['Comercio', r.trade], ['Peajes', r.toll], ['Carácter nacional y avances', r.extra]], out = [[`Mantenimiento de ${divs(r.troops)}`, -r.upkeep], [`Mantenimiento de ${armText('air', st.air)} y ${armText('navy', st.navy)}`, -r.arms], ['Ocupaciones', -r.occupation], ['Sanciones que recibes', -r.suffer], ['Sanciones que impones', -r.impose]], flow = M.tributeFlow(s, me); (flow > 0 ? inn : out).push(['Reparaciones de guerra', flow]);
  const all = [...inn, ...out].filter(([, v]) => Math.abs(v) >= 0.05), top = Math.max(...all.map(([, v]) => Math.abs(v)));
  return `<section class="net"><b class="${r.net < 0 ? 'bad' : ''}">${sg(r.net, 1)}</b><span>de dinero al terminar cada turno, antes de lo que ordenes</span></section>
  <section><h3>Negocios de este turno</h3><p class="note">Tres ofertas que cambian cada turno. Puedes firmar una.</p><div class="deals">${M.dealOffers(s, me).map(deal).join('')}</div>${live ? `<h4 class="sub">En marcha</h4>${live}` : ''}</section>
  ${pacts.length ? `<section><h3>Compromisos con otros países</h3>${pacts.map(p => `<div class="row who2">${flag(p.c)}<span>${p.t}<small>${p.d}</small></span><b class="${p.v < 0 ? 'bad' : ''}">${sg(p.v, Number.isInteger(p.v) ? 0 : 1)}</b></div>`).join('')}</section>` : ''}
  <section><h3>De dónde sale y a dónde va</h3><div class="flow">${all.map(([k, v]) => `<div class="${v < 0 ? 'out' : ''}"><span>${k}</span>${bar(100 * Math.abs(v) / top)}<b>${sg(v, 1)}</b></div>`).join('')}</div>${r.net < 0 ? '<p class="alertline">Gastas más de lo que entra. Si el dinero llega a cero, desertarán tropas.</p>' : ''}
    <p class="note">Para que entre más: fábricas en Producción, niveles de Economía en Desarrollo y tratados comerciales en Cancillería.</p></section>`;
}
