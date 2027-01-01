/* Sistema territorial: única vía por la que una provincia cambia de manos. Cada cambio queda en su historial. */
import { B } from '../datos/balance.js';
import { rule } from '../datos/reglas.js';
import { PROVINCES } from '../datos/provincias.js';
import { wreck } from './obras.js';
import { annexClean, annexFast, annexWait, garrisonFor } from './mercenarios.js';
import { invalidateHoldings, NEIGHBORS, HOME, CAPITAL, allied, controller, controlled, atWar, emit, rel, others, clamp } from './estado.js';

export const garrisonNeed = pid => Math.ceil(B.garrison.base + B.garrison.perEco * PROVINCES[pid].eco);

export function setControl(s, pid, owner, occupier, how, by) {
  const p = s.provinces[pid];
  p.owner = owner; p.occupier = occupier; p.since = s.turn; p.resistance = 0; p.entrench = 0;
  invalidateHoldings(s);
  p.history.push({ turn: s.turn, owner, occupier, how, by });
}

/* Devuelve qué ocurrió: ocupada · recuperada · liberada */
export function conquer(s, pid, c) {
  const p = s.provinces[pid], origin = PROVINCES[pid].origin;
  if (p.owner === c || origin === c) { setControl(s, pid, c, null, 'recuperada', c); return 'recuperada'; }
  if (s.countries[p.owner].alive && !atWar(s, c, p.owner)) {      // era de un tercero: se le devuelve
    const owner = p.owner;
    setControl(s, pid, owner, null, 'liberada', c);
    const r = rel(s, c, owner); r.trust = clamp(r.trust + 18, 0, 100);
    s.countries[c].reputation = clamp(s.countries[c].reputation + 5, 0, 100);
    return 'liberada';
  }
  p.fort = Math.max(0, p.fort - 1); wreck(s, pid);                  // el asalto deja daños
  setControl(s, pid, p.owner, c, 'ocupada', c);
  return 'ocupada';
}

/* Tropas que abandonan una provincia: vuelven a la más cercana que controle su país */
export function evacuate(s, pid, c) {
  const p = s.provinces[pid], n = p.troops;
  p.troops = 0;
  if (!n) return 0;
  const seen = new Set([pid]), q = [pid];
  while (q.length) {
    const x = q.shift();
    for (const nb of NEIGHBORS[x]) {
      if (seen.has(nb.id)) continue;
      seen.add(nb.id);
      if (controller(s, nb.id) === c && nb.id !== pid) { s.provinces[nb.id].troops += n; return n; }
      q.push(nb.id);
    }
  }
  return 0;
}

export function annexCheck(s, c, pid) {
  const p = s.provinces[pid];
  if (p.occupier !== c) return 'Solo se anexiona una provincia que ocupas.';
  const held = s.turn - p.since;
  const need = annexWait(s, pid, rule(s, 'annex')); if (held < need) { const n = need - held; return n === 1 ? 'Falta 1 turno de ocupación.' : `Faltan ${n} turnos de ocupación.`; };
  if (s.turn - p.battleTurn <= B.disputedTurns && !(annexFast(s, pid) && p.battleTurn === p.since)) return 'La provincia sigue en disputa.';
  if (p.troops < garrisonFor(s, pid)) return `Hace falta una guarnición de ${garrisonFor(s, pid)}.`;
  return null;
}
export function annex(s, c, pid) {
  const owner = s.provinces[pid].owner, dead = !s.countries[owner].alive, clean = annexClean(s, pid);
  setControl(s, pid, c, null, 'anexionada', c);
  s.provinces[pid].entrench = 1;
  const k = 1 + B.effects.dip.penalty * s.countries[c].dev.dip;
  if (!dead && !clean) {
    s.countries[c].reputation = clamp(s.countries[c].reputation - B.annex.reputation * k, 0, 100);
    for (const o of others(c)) if (s.countries[o].alive) { const r = rel(s, c, o); r.trust = clamp(r.trust - B.annex.trust * k * (o === owner ? 3 : 1), 0, 100); }
  }
  emit(s, 'anexion', 'militar', 2, { who: [c, owner], prov: pid });
}

/* Paz: cede (o devuelve) lo ocupado entre dos países. winner = quien se queda lo que ocupa, o null */
export function settle(s, a, b, winner) {
  const moved = [];
  for (const pid in s.provinces) {
    const p = s.provinces[pid];
    const occ = p.occupier;
    if (!((occ === a && p.owner === b) || (occ === b && p.owner === a))) continue;
    if (occ === winner) { setControl(s, pid, occ, null, 'cedida', occ); moved.push(pid); }
    else { evacuate(s, pid, occ); setControl(s, pid, p.owner, null, 'devuelta', occ); }
    p.battleTurn = -9;
  }
  return moved;
}

/* Resistencia: una ocupación sin guarnición suficiente acaba en sublevación */
export function resistance(s) {
  for (const pid in s.provinces) {
    const p = s.provinces[pid];
    if (!p.occupier || p.since === s.turn) continue;
    if (p.troops >= garrisonFor(s, pid)) { p.resistance = Math.max(0, p.resistance - 1); continue; }
    p.resistance++;
    if (p.resistance >= B.resistLimit) {
      const occ = p.occupier;
      evacuate(s, pid, occ);
      setControl(s, pid, p.owner, null, 'sublevada', p.owner);
      emit(s, 'sublevacion', 'militar', 3, { who: [p.owner, occ], prov: pid });
    } else emit(s, 'resistencia', 'militar', 2, { who: [p.occupier, p.owner], prov: pid, need: garrisonNeed(pid) }, [p.occupier]);
  }
}

/* Rendición, solo cuando se sigue jugando sin meta: quien lleva unos turnos sin capital y conserva menos de la mitad de sus provincias de origen entrega todo a quien la tiene.
   Una persona nunca se rinde: aguanta hasta su última provincia. Devuelve ante quién se rendiría c, o null */
export function surrenderTo(s, c) {
  const st = s.countries[c], cap = CAPITAL[c], x = controller(s, cap); if (!s.endless || !st.alive || st.human || x === c || !s.countries[x].alive || allied(s, c, x)) return null;
  return s.turn - s.provinces[cap].since >= B.surrender.turns && HOME[c].filter(p => controller(s, p) === c).length < HOME[c].length * B.surrender.home ? x : null;
}
export function surrender(s) {
  for (const c in s.countries) {
    const x = surrenderTo(s, c); if (!x) continue; let n = 0;
    for (const pid in s.provinces) {
      const p = s.provinces[pid], held = controller(s, pid) === c; if (!held && p.owner !== c) continue;
      const to = !held ? p.occupier : p.owner !== c && p.owner !== x && s.countries[p.owner].alive ? p.owner : x;      // lo que ocupaba a un tercero vuelve a su dueño; lo que otros ya le ocupan, se lo quedan
      if (held) { p.troops = 0; if (to === x) n++; }
      setControl(s, pid, to, null, to === x ? 'rendida' : 'liberada', to === x ? x : held ? x : to); p.entrench = 1;
    }
    emit(s, 'rendicion', 'critica', 3, { who: [c, x], n, prov: CAPITAL[c] });
  }
}

/* Países sin territorio: colapsan. Si una sublevación les devuelve una provincia, renacen. */
export function census(s) {
  if (s.endless) surrender(s);
  for (const c in s.countries) {
    const st = s.countries[c], has = controlled(s, c).length > 0;
    if (st.alive && !has) {
      st.alive = false; st.deals = []; st.curses = []; st.study = null;                         // si vuelve al mapa, empieza limpio
      for (const o of others(c)) { const r = rel(s, c, o); r.war = null; r.treaty = null; r.trade = false; }
      s.proposals = s.proposals.filter(p => p.from !== c && p.to !== c);
      s.calls = s.calls.filter(k => k.by !== c && k.to !== c && k.against !== c); for (const o of others(c)) rel(s, c, o).sanc = {};
      emit(s, 'colapso', 'critica', 3, { who: [c], prov: CAPITAL[c] });
    } else if (!st.alive && has) {
      st.alive = true;
      emit(s, 'renacer', 'critica', 3, { who: [c], prov: controlled(s, c)[0] });
    }
  }
}

/* Resumen territorial de un país: parte del territorio nacional que controla, lo perdido y lo ganado */
export function territory(s, c, homeIds, km2) {
  const sum = l => l.reduce((a, p) => a + km2(p), 0), total = sum(homeIds) || 1, mine = controlled(s, c);
  const home = homeIds.filter(p => controller(s, p) === c), lost = homeIds.filter(p => controller(s, p) !== c);
  const occ = mine.filter(p => s.provinces[p].occupier === c), ann = mine.filter(p => PROVINCES[p].origin !== c && !s.provinces[p].occupier);
  return { homePct: 100 * sum(home) / total, lostPct: 100 * sum(lost) / total, occupiedPct: 100 * sum(occ) / total, annexedPct: 100 * sum(ann) / total, home, lost, occupied: occ, annexed: ann, area: sum(mine) };
}
