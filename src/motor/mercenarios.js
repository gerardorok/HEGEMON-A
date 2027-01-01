/* Mercenarios: contratos, lo que aporta cada uno y cuándo se va. Un contrato vale para una sola guerra y solo lo firman las personas, nunca la IA.
   st.mercs = [{ id, foe, since, out, at, streak, still, won, lost, fail, struck, fell, sum }] · at = provincias que protege, still = turnos sin atacar, sum = lo que lleva aportado · los datos de cada uno están en datos/mercenarios.js. */
import { MERCS, mercName } from '../datos/mercenarios.js';
import { COUNTRIES } from '../datos/paises.js';
import { PROVINCES } from '../datos/provincias.js';
import { rule } from '../datos/reglas.js';
import { CAPITAL, HOME, NEIGHBORS, allied, allies, atWar, clamp, coastal, controlled, controller, emit, invalidateHoldings, round1, sizeOf } from './estado.js';
import { economyReport, pay } from './economia.js';
import { curse } from './modificadores.js';
import { garrisonNeed, setControl } from './territorio.js';
import { menaces } from './defensa.js';

const SCALE = 'COL';                                   // país cuyo tamaño sirve de referencia para los precios
/* El mercenario que pelea para c contra foe, o null */
export const contract = (s, c, foe) => { const l = s.countries[c]?.mercs; return l?.length ? l.find(m => m.foe === foe && !m.out) || null : null; };
export const hires = (s, c) => s.countries[c].mercs.filter(m => !m.out);
/* Un dato del mercenario que c tiene contra foe: perk(s, c, foe, 'loot') */
const perk = (s, c, foe, k) => { const m = contract(s, c, foe); return m ? MERCS[m.id][k] : undefined; };
export const hirePrice = (c, id) => Math.round(MERCS[id].price * sizeOf(c) / sizeOf(SCALE));
const sum = parts => parts.reduce((a, p) => a + p.n, 0), by = f => (a, b) => f(b) - f(a) || (a < b ? -1 : 1);

/* ───────── Dónde actúan ───────── Siempre las provincias con más tropas entre las que les sirven: se sabe de antemano */
const lairs = (s, foe, a) => controlled(s, foe).filter(p => a.terrain.includes(PROVINCES[p].terrain) && PROVINCES[p].origin !== a.never);
const borders = (s, c, foe) => controlled(s, foe).filter(p => NEIGHBORS[p].some(n => controller(s, n.id) === c));
export const seized = (s, c, foe) => HOME[c].filter(p => s.provinces[p].occupier === foe);
export function prey(s, c, m) {
  const d = MERCS[m.id], l = d.ambush ? lairs(s, m.foe, d.ambush) : d.bribe ? borders(s, c, m.foe) : [];
  return l.filter(p => s.provinces[p].troops > 0).sort(by(p => s.provinces[p].troops)).slice(0, d.ambush?.max ?? 1);
}
/* Lo que Morgan se lleva cada turno de la caja del enemigo */
export const plunder = (s, c, m) => { const k = MERCS[m.id].corsair; return k && controlled(s, m.foe).some(coastal) ? round1(Math.min(Math.max(0, s.countries[m.foe].money), economyReport(s, m.foe).gross * k)) : 0; };
/* Las provincias de c que más peligran frente a ese enemigo */
const weakest = (s, c, foe, n) => menaces(s, c).filter(m => m.foe === foe).sort((a, b) => a.hold - b.hold || b.ratio - a.ratio || (a.pid < b.pid ? -1 : 1)).slice(0, n).map(m => m.pid);
/* Lo que suma hoy quien crece con el tiempo o con los aliados. Restarle al enemigo una parte de su fuerza equivale a multiplicar la propia por 1 / (1 − parte) */
export const growth = (s, c, m) => { const { streak, family, calm } = MERCS[m.id]; return streak ? Math.min(streak.max, streak.base + streak.step * m.streak) : calm ? 1 / (1 - Math.min(calm.max, calm.step * m.still)) - 1 : family ? Math.min(family.max, family.step * allies(s, c).length) : 0; };

/* ───────── Combate ───────── k = multiplica la fuerza entera; sail = solo lo que llega por mar */
export function hiredAttack(s, c, foe, target, parts) {
  const m = contract(s, c, foe); if (!m) return null; const d = MERCS[m.id]; let k = 1 + growth(s, c, m) + (d.strike || 0);
  if (d.home && PROVINCES[target].origin === c) k += d.home;
  if (d.raid && sum(parts) <= d.raid.max) k += d.raid.bonus;
  if (d.pincer && new Set(parts.map(p => p.from)).size >= d.pincer.from) k += d.pincer.bonus;
  return { id: m.id, k, sail: 1 + (d.landing || 0) };
}
export function hiredDefense(s, c, foe, target) {
  const m = contract(s, c, foe); if (!m) return null; const d = MERCS[m.id];
  return { id: m.id, k: 1 + growth(s, c, m) + (d.home && PROVINCES[target].origin === c ? d.home : 0) + (d.shield && m.at.includes(target) ? d.shield : 0) };
}
/* ¿Anula el mercenario del atacante la ventaja del terreno, o la de los fuertes y las trincheras? */
export const flattens = (s, c, foe) => !!c && !!perk(s, c, foe, 'flat');
export const opens = (s, c, foe) => !!c && !!perk(s, c, foe, 'open');
export const lootFactor = (s, c, foe) => 1 + (perk(s, c, foe, 'loot') || 0);
/* Gente de la zona que se suma al ejército de quien conquista */
export const recruitsOf = (s, c, foe) => perk(s, c, foe, 'band') || 0;
/* ¿Llegan tarde los refuerzos del defensor a un ataque de este tamaño? */
export const unseen = (s, c, foe, n) => { const r = perk(s, c, foe, 'raid'); return !!r && n <= r.max; };
/* El mismo estado sin los mercenarios de c: sirve para saber qué habría pasado sin ellos */
export const without = (s, c) => ({ ...s, countries: { ...s.countries, [c]: { ...s.countries[c], mercs: [] } } });
/* Cuentas del contrato: lo que lleva aportado, para que se vea si valió la pena */
const tally = (m, k, n = 1) => { m.sum[k] = round1((m.sum[k] || 0) + n); };
export const noted = (s, c, foe, k, n) => { const m = contract(s, c, foe); if (m && n) tally(m, k, n); };
export const extraRange = (s, c) => hires(s, c).reduce((a, m) => a + (MERCS[m.id].range || 0), 0);
/* Apunta cómo le fue a c contra foe. Lo que dependa de ello cambia después de todos los combates, para que los porcentajes que se vieron sigan siendo exactos */
export function logBattle(s, c, foe, { won, attacking, fallen = 0 }) {
  const m = contract(s, c, foe); if (!m) return;
  if (won) m.won++; else { m.lost++; if (attacking) m.fail = true; } if (attacking) m.struck = true; m.fell += fallen;
}

/* ───────── Territorio, espionaje y paz ───────── */
const builder = (s, pid) => { const p = s.provinces[pid]; return p.occupier && contract(s, p.occupier, p.owner); };
export const garrisonFor = (s, pid) => { const m = builder(s, pid); return m && MERCS[m.id].free ? 0 : garrisonNeed(pid); };
export const annexWait = (s, pid, turns) => { const m = builder(s, pid), n = m && MERCS[m.id].annex; return n ? Math.min(turns, n) : turns; };
export const annexHalf = (s, c, pid) => { const m = builder(s, pid), d = m && MERCS[m.id]; return s.provinces[pid].occupier === c && d?.half ? d.half : 1; };
export const annexClean = (s, pid) => annexHalf(s, s.provinces[pid].occupier, pid) < 1;
export const annexFast = (s, pid) => { const m = builder(s, pid); return !!(m && MERCS[m.id].annex); };
export const overhears = (s, c, x) => { const m = contract(s, c, x); return !!m && !!MERCS[m.id].reveal && m.since < s.turn; };
/* Turno a partir del cual se puede firmar la paz entre a y b, o 0 si nada lo impide */
export function peaceFrom(s, a, b) { let t = 0; for (const [c, x] of [[a, b], [b, a]]) { const m = contract(s, c, x), n = m && MERCS[m.id].nopeace; if (n && s.turn < m.since + n) t = Math.max(t, m.since + n); } return t; }
/* Con alguien así en nómina, la reputación no se recupera sola */
export const tainted = (s, c) => hires(s, c).some(m => MERCS[m.id].shame);
/* Lo que un mercenario de x ablanda a c al negociar la paz, y lo que convence a los aliados de x de entrar en su guerra contra foe */
export const softens = (s, c, x) => perk(s, x, c, 'yield') || 0;
export const summons = (s, x, foe) => perk(s, x, foe, 'summon') || 0;

/* ───────── Contratar ───────── null si se puede, o el motivo por el que no */
export function hireCheck(s, c, id, foe, orders = []) {
  const d = MERCS[id], st = s.countries[c]; if (!d) return 'Mercenario desconocido.';
  if (!rule(s, 'mercs')) return 'En esta partida no hay mercenarios.'; if (!st.human) return 'Solo trabajan para personas.';
  if (foe === c || !s.countries[foe]?.alive) return 'Elige contra quién.';
  if (!atWar(s, c, foe) && !orders.some(o => o.t === 'guerra' && o.target === foe)) return 'Solo se contratan en guerra.';
  const asked = orders.filter(o => o.t === 'contratar'), busy = [...hires(s, c).map(m => m.id), ...asked.map(o => o.id)];
  if (busy.includes(id)) return 'Ya pelea para ti.';
  if (contract(s, c, foe) || asked.some(o => o.target === foe)) return 'Uno por guerra, y ya tienes.';
  if (st.mercs.some(m => m.id === id && m.foe === foe)) return 'Ya se fue de esta guerra.';
  const feud = busy.find(x => MERCS[x].feud === id || d.feud === x); if (feud) return `No trabaja junto a ${mercName(feud)}.`;
  const where = COUNTRIES[foe].name;
  if (d.ambush && !lairs(s, foe, d.ambush).length) return foe === d.ambush.never ? `En ${where} no vuelve a trabajar.` : `${where} no tiene selva ni montaña.`;
  if (d.bribe && !borders(s, c, foe).length) return `No tienes frontera con ${where}.`;
  if (d.corsair && !controlled(s, foe).some(coastal)) return `${where} no tiene costa que saquear.`;
  if (d.family) {
    if (orders.some(o => (o.t === 'romper' && o.kind === 'alianza') || (o.t === 'guerra' && allied(s, c, o.target)))) return 'No trabaja para quien traiciona a un aliado.';
    if (!allies(s, c).some(x => x !== foe)) return 'Sin aliados no arranca.';
  }
  return null;
}
const watch = (s, c, id, foe) => { const d = MERCS[id], n = d.guard ?? d.levy; return n ? weakest(s, c, foe, n) : []; };
const draw = (s, c, id, foe) => ({ id, foe, since: s.turn, out: false, at: watch(s, c, id, foe), streak: 0, still: 0, won: 0, lost: 0, fail: false, struck: false, fell: 0, sum: {} });
const disgrace = (s, c, n) => { const st = s.countries[c]; st.reputation = round1(clamp(st.reputation - n, 0, 100)); };
/* Dónde se presentan las tropas que trae: la provincia propia con más divisiones junto al enemigo, o la capital */
const camp = (s, c, foe) => controlled(s, c).filter(p => NEIGHBORS[p].some(n => controller(s, n.id) === foe)).sort(by(p => s.provinces[p].troops))[0] ?? (controller(s, CAPITAL[c]) === c ? CAPITAL[c] : controlled(s, c)[0]);
export function hire(s, c, id, foe) {
  const m = draw(s, c, id, foe), n = MERCS[id].bring; s.countries[c].mercs.push(m); if (n) { s.provinces[camp(s, c, foe)].troops += n; tally(m, 'join', n); } if (MERCS[id].shame) disgrace(s, c, MERCS[id].shame.hire);
  emit(s, 'contrato', 'militar', 2, { who: [c, foe], merc: id });
}
/* Estado con los contratos ya ordenados: para que los pronósticos del mismo turno los cuenten */
export function withHires(s, c, orders) {
  const list = orders.filter(o => o.t === 'contratar' && MERCS[o.id] && !contract(s, c, o.target)); if (!list.length) return s;
  const st = s.countries[c], provinces = { ...s.provinces }; for (const o of list) if (MERCS[o.id].bring) { const p = camp(s, c, o.target); provinces[p] = { ...provinces[p], troops: provinces[p].troops + MERCS[o.id].bring }; }
  const v = { ...s, provinces, countries: { ...s.countries, [c]: { ...st, mercs: [...st.mercs, ...list.map(o => draw(s, c, o.id, o.target))] } } }; invalidateHoldings(v); return v;
}

/* ───────── Fin de los contratos ───────── */
const leaves = (s, c, m, why) => { m.out = true; emit(s, 'despedida', 'militar', 2, { who: [c, m.foe], merc: m.id, why }, [c]); };
/* c faltó a su palabra con un aliado */
export function disown(s, c) { for (const m of hires(s, c)) if (MERCS[m.id].family) leaves(s, c, m, 'traicion'); }
/* Quien peleaba en una guerra que ya no existe cobra y se va. También se borra a los que ya se habían ido de ella */
export function dismiss(s) {
  for (const c of s.config.humans) { const st = s.countries[c]; if (!st.mercs.length) continue;
    for (const m of hires(s, c)) if (!atWar(s, c, m.foe)) leaves(s, c, m, 'fin');
    st.mercs = st.mercs.filter(m => atWar(s, c, m.foe)); }
}

/* ───────── Turno ───────── después de los combates: rachas, despedidas y lo que cada uno hace por su cuenta */
export function mercsAct(s) {
  for (const c of s.config.humans) for (const m of hires(s, c)) {
    if (!atWar(s, c, m.foe)) continue; const d = MERCS[m.id], did = data => emit(s, 'hazana', 'militar', 1, { who: [c, m.foe], merc: m.id, ...data });
    if (d.streak) m.streak = m.lost ? 0 : Math.min(Math.round(d.streak.max / d.streak.step), m.streak + m.won);
    if (d.calm && !m.struck) m.still = Math.min(Math.round(d.calm.max / d.calm.step), m.still + 1);
    if (d.back && m.fell) { const n = Math.round(m.fell * d.back), prov = controller(s, CAPITAL[c]) === c ? CAPITAL[c] : controlled(s, c)[0]; if (prov && n) { s.provinces[prov].troops += n; tally(m, 'back', n); did({ n, prov }); } }
    if (d.ambush || d.bribe) { let n = 0; const provs = prey(s, c, m); for (const p of provs) { const k = Math.min(s.provinces[p].troops, d.bribe || d.ambush.n); s.provinces[p].troops -= k; n += k; }
      if (n && d.defect) { const to = NEIGHBORS[provs[0]].filter(x => controller(s, x.id) === c).map(x => x.id).sort((a, b) => s.provinces[a].troops - s.provinces[b].troops || (a < b ? -1 : 1))[0]; s.provinces[to].troops += n; }
      if (n) { tally(m, d.defect ? 'join' : 'kill', n); did({ n, prov: provs[0], provs }); } }
    if (d.levy && m.at.length) { s.provinces[m.at[0]].troops += d.levy; tally(m, 'join', d.levy); did({ n: d.levy, prov: m.at[0] }); }
    if (d.unrest) curse(s, m.foe, c, { income: -d.unrest }, 0, 'rebelión');
    if (d.corsair) { const money = -pay(s, m.foe, -plunder(s, c, m)); if (money > 0) { pay(s, c, money); tally(m, 'money', money); did({ money }); } }
    if (d.revolt) { let n = 0; const provs = seized(s, c, m.foe), freed = []; for (const p of provs) { const k = Math.min(s.provinces[p].troops, d.revolt); s.provinces[p].troops -= k; n += k; if (!s.provinces[p].troops) { freed.push(p); setControl(s, p, c, null, 'sublevada', c); s.provinces[p].troops = 1; } }
      if (provs.length) { tally(m, 'kill', n); tally(m, 'freed', freed.length); did({ n, prov: provs[0], provs, freed }); } }
    if (d.shame && m.since < s.turn) disgrace(s, c, d.shame.turn);
    if (d.waterloo && m.fail) leaves(s, c, m, 'waterloo');
    Object.assign(m, { won: 0, lost: 0, fail: false, struck: false, fell: 0 });
  }
}
/* Al empezar cada turno, quien protege elige las provincias que más peligran */
export function mercsGuard(s) { for (const c of s.config.humans) for (const m of hires(s, c)) { m.at = []; m.at = watch(s, c, m.id, m.foe); } }
