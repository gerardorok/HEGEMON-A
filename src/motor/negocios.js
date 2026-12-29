/* Negocios: cada turno llegan tres ofertas distintas a cada gobierno y se puede firmar una. Casi todas cobran más tarde y con una condición.
   Las ofertas salen del turno, del país y de su situación: sin azar, y las mismas reglas para todos. */
import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import { HOME, aliveIds, allied, atWar, controller, emit, enemies, keyed, once, others, rel, round1, sizeOf } from './estado.js';
import { bond, economyReport, pay, tradePartners } from './economia.js';
import { addTrust, changeReputation } from './diplomacia.js';
import { curse } from './modificadores.js';

const K = B.deals;
export const dealUnit = (s, c) => Math.max(K.min, economyReport(s, c).gross * K.unit);
const best = (list, f) => list.sort((a, b) => f(b) - f(a) || (a < b ? -1 : 1));
/* need = a quién o a qué se refiere, o null si hoy no procede · keep = condición para cobrar al vencer */
export const DEALS = {
  mina: { need: (s, c, k) => { const l = HOME[c].filter(p => controller(s, p) === c && PROVINCES[p].res); return l.length ? { prov: l[k % l.length] } : null; }, keep: (s, c, d) => controller(s, d.prov) === c && s.provinces[d.prov].battleTurn < d.since },
  turismo: { need: (s, c) => (enemies(s, c).length ? null : {}), keep: (s, c) => !enemies(s, c).length },
  contrato: { need: (s, c, k) => { const l = tradePartners(s, c); return l.length ? { with: l[k % l.length] } : null; }, keep: (s, c, d) => rel(s, c, d.with).trade },
  obra: { need: (s, c, k) => { const l = others(c).filter(x => s.countries[x].alive && !atWar(s, c, x) && (allied(s, c, x) || rel(s, c, x).treaty || rel(s, c, x).trade) && bond(s, c, x) >= K.obra.level - 1); return l.length ? { with: l[k % l.length] } : null; }, keep: (s, c, d) => s.countries[d.with].alive && bond(s, c, d.with) >= K.obra.level },
  armas: { need: (s, c, k) => { const l = aliveIds(s).filter(x => x !== c && !atWar(s, c, x) && enemies(s, x).some(e => e !== c)); if (!l.length) return null; const x = l[k % l.length]; return { with: x, against: best(enemies(s, x).filter(e => e !== c), e => rel(s, c, e).trust * -1)[0] }; } },
  contrabando: { need: (s, c) => (s.countries[c].reputation > 35 ? {} : null) },
  bonos: { need: (s, c) => (s.countries[c].deals.some(d => d.id === 'bonos') ? null : {}), debt: true },
  feria: { need: (s, c) => (s.countries[c].influence >= K.feria.influence + 3 ? {} : null) },
  cosecha: { need: () => ({}) },
  privatizar: { need: (s, c) => (s.countries[c].curses.some(x => x.name === 'privatizar') ? null : {}) }
};
export const DEAL_IDS = Object.keys(DEALS);

/* Cifras de una oferta para un país: lo que pone hoy, lo que recibe hoy y lo que cobrará */
export function dealTerms(s, c, id) {
  const k = K[id], u = dealUnit(s, c), size = Math.max(0.8, sizeOf(c)), m = v => (v ? Math.round(u * v) : 0);
  return { money: m(k.invest), res: k.res ? Math.round(k.res * size) : 0, influence: k.influence || 0, now: m(k.now), resNow: k.resNow ? Math.round(k.resNow * size) : 0, pay: m(k.pay), turns: k.turns || 0, trust: k.trust || 0, reputation: k.reputation || 0, stability: k.stability || 0 };
}
/* Las tres ofertas de este turno. Giran para que ningún turno se parezca al anterior */
export const dealOffers = (s, c) => once(s, 'deals' + c, () => makeOffers(s, c));
function makeOffers(s, c) {
  const list = t => { const w = Object.fromEntries(DEAL_IDS.map(id => [id, keyed(`${c}|${s.config.seed}|${t}|${id}`)])); return [...DEAL_IDS].sort((a, b) => w[a] - w[b]); };
  const old = list(s.turn - 1).slice(0, K.offers), now = list(s.turn), out = [];
  for (const id of [...now.filter(i => !old.includes(i)), ...now.filter(i => old.includes(i))]) {
    const x = out.length < K.offers && DEALS[id].need(s, c, keyed(`${c}${s.turn}${id}`));
    if (x) out.push({ id, ...x, ...dealTerms(s, c, id) });
  }
  return out;
}
export const dealCheck = (s, c, id) => {
  const o = dealOffers(s, c).find(x => x.id === id); if (!o) return 'Esa oferta ya no está sobre la mesa.';
  if (o.turns && o.pay && s.countries[c].deals.length >= K.active) return `Ya tienes ${K.active} negocios en marcha.`;
  if (o.influence && s.countries[c].influence < o.influence) return 'No alcanza la influencia.';
  return null;
};
/* Firma: lo que cuesta dinero o recursos ya se pagó con las demás órdenes */
export function signDeal(s, c, o) {
  const st = s.countries[c];
  if (o.influence) st.influence = round1(st.influence - o.influence);
  if (o.now) pay(s, c, o.now); if (o.resNow) st.res = round1(st.res + o.resNow);
  if (o.id === 'contrabando') changeReputation(s, c, -o.reputation);
  if (o.id === 'armas') { addTrust(s, c, o.with, 5); if (o.against) addTrust(s, c, o.against, o.trust); }
  if (o.id === 'privatizar') curse(s, c, c, { stability: o.stability }, o.turns, 'privatizar');
  if (o.pay) st.deals.push({ id: o.id, with: o.with || null, prov: o.prov || null, pay: o.pay, since: s.turn, until: s.turn + o.turns });
  else st.stats.deals++;
  emit(s, 'negocio', 'economica', 1, { who: o.with ? [c, o.with] : [c], deal: o.id, prov: o.prov || null }, [c]);
}
/* Si el negocio venciera ahora, ¿se cobraría? */
export const dealOk = (s, c, d) => !DEALS[d.id].keep || DEALS[d.id].keep(s, c, d);
export function dealsTick(s, c) {
  const st = s.countries[c];
  for (const d of st.deals.filter(d => s.turn >= d.until)) {
    if (DEALS[d.id].debt) {
      const got = -pay(s, c, d.pay), short = got < -d.pay;
      if (short) changeReputation(s, c, -K[d.id].reputation); else st.stats.deals++;
      emit(s, 'cobro', 'economica', short ? 2 : 1, { who: [c], deal: d.id, ok: !short, n: -got }, [c]); continue;
    }
    const ok = dealOk(s, c, d);
    if (ok) { pay(s, c, d.pay); st.stats.deals++; if (d.id === 'obra') { pay(s, d.with, Math.round(d.pay / 2)); addTrust(s, c, d.with, K.obra.trust); } }
    emit(s, 'cobro', 'economica', 2, { who: d.with ? [c, d.with] : [c], deal: d.id, ok, n: ok ? d.pay : 0, prov: d.prov }, [c]);
  }
  st.deals = st.deals.filter(d => s.turn < d.until);
}
