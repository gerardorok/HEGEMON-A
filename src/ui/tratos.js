/* Lo que se le puede proponer a otro gobierno y lo que otros te proponen. Lo usan Cancillería y Gabinete. */
import { B } from '../datos/balance.js';
import { N, REQUEST, demand, headline, peaceTerms } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { btn, enc, listOf, moodOf, nd } from './piezas.js';

/* Botón de propuesta con lo que ese gobierno contestaría hoy. says = cómo se dice la respuesta */
const YIELD = ['Cedería', 'Le falta poco', 'Se negaría'];
export const ask = (u, c, kind, label, { terms = {}, data = {}, sub = '', confirm = '' } = {}) => {
  const err = M.checkCommand(u.s, u.me, { t: 'proponer', to: c, kind, terms }), v = err ? null : u.opinion(c, kind, terms), m = v && moodOf(v), words = kind === 'ultimatum' && m && !v.person ? YIELD[['ok', 'mid', 'no'].indexOf(m[1])] : m?.[0];
  return `<div class="ask">${btn('propose', label, { data: { to: c, kind, t: enc(terms), ...data }, off: err, sub, confirm })}${m ? `<em class="${m[1]}">${words}</em>` : ''}</div>`;
};
/* Lo que otro país te pone delante, con sus cifras de hoy */
export function offer(u, p) {
  const { s, me } = u, a = p.from, L = B.loan, n = p.kind === 'ultimatum' && p.terms.want === 'tributo' ? M.demandSum(s, a, me) : null, h = headline({ kind: 'oferta', id: p.id, who: [a, me], treaty: p.kind, terms: p.terms, n }, me);
  const off = M.checkCommand(s, me, { t: 'responder', id: p.id, accept: true }), hard = p.kind === 'ultimatum', out = { title: h.title, body: h.body, off, hot: hard };
  if (p.kind === 'paz') out.body = peaceTerms(p.terms, me, a);
  else if (REQUEST[p.kind] && p.kind !== 'guerra') out.body = `Le darías ${nd(M.favorAmount(s, me, p.kind))} ${p.kind === 'tropas' ? 'divisiones' : 'de ' + p.kind}. Te quedaría debiendo un favor.`;
  else if (p.kind === 'prestamo') { const t = M.loanTerms(s, me, a); out.body = `Le prestas ${t.n} de dinero y te devuelve ${t.pay} dentro de ${t.turns} turnos.`; }
  else if (p.kind === 'credito') { const t = M.loanTerms(s, a, me); out.body = `Recibes ${t.n} de dinero ahora y devuelves ${t.pay} dentro de ${t.turns} turnos. Si no te alcanza, pierdes ${L.reputation} de reputación.`; }
  else if (p.kind === 'coalicion') { const b = s.blocs.find(x => x.id === p.terms.bloc); if (b) { out.title = `${N(a)} te invita a «${b.name}»`; out.body = `Contra ${N(b.target)}. Ya están ${listOf(b.members.map(N))}. Lo sancionan juntos, no pueden atacarse entre ustedes y se piden auxilio si él ataca.`; } }
  else if (p.kind === 'secreto') out.body = `Atacar los dos a ${N(p.terms.against)} antes de que acabe el turno ${s.turn + B.plot.turns}. Si uno va y el otro no, la confianza se hunde.`;
  else if (hard) out.body = `Exige que ${demand(p.terms.want, p.terms.against, n, true)}. Si te niegas o no contestas, tiene un turno para atacarte o quedar como fanfarrón.`;
  out.acts = btn('answer', hard ? 'Ceder' : 'Aceptar', { cls: 'main', data: { id: p.id, yes: 1 }, off }) + btn('answer', hard ? 'Negarse' : 'Rechazar', { data: { id: p.id } });
  return out;
}
