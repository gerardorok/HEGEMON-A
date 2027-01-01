/* Órdenes planificadas: validación y presupuesto. Se comprueban al darlas y otra vez al resolver el turno. */
import { B } from '../datos/balance.js';
import { PROVINCES } from '../datos/provincias.js';
import { controller, atWar, allied, link, reach, rel, round1, coastal, controlled } from './estado.js';
import { capacity, investCost, annexCost, buyPrice, sellPrice, recruitCost, armCost } from './economia.js';
import { mod } from './modificadores.js';
import { ARMS, armReach, assigned } from './militar.js';
import { powerCheck, powerCost, powerOf, preview } from './habilidades.js';
import { extraRange, hireCheck, hirePrice } from './mercenarios.js';
import { studyCheck, studyCost } from './investigacion.js';
import { opCheck, opCost } from './inteligencia.js';
import { dealOffers, dealCheck } from './negocios.js';
import { annexCheck } from './territorio.js';
import { warCheck } from './diplomacia.js';
import { workCheck, workCost } from './obras.js';
import { leaveCheck, liftCheck, sanctionCheck } from './presion.js';
import { voteCheck } from './cumbre.js';

export const attackSupply = n => Math.ceil(n / B.attackSupply);
export const moveRange = (s, c) => Math.max(1, B.range + s.countries[c].dev.inf * B.effects.inf.range + Math.round(mod(s, c, 'range')) + extraRange(s, c));

/* Coste de una orden (negativo = ingresa) */
export function orderCost(s, c, o) {
  switch (o.t) {
    case 'invertir': { const k = investCost(s, c, o.area); return k ? { money: k.money, res: 0, cap: k.cap } : null; }
    case 'reclutar': return { money: round1(o.n * recruitCost(s, c)), res: o.n * B.recruit.res, cap: o.n * B.recruit.cap };
    case 'movilizar': return { money: o.n * B.levy.money, res: o.n * B.levy.res, cap: o.n * B.levy.cap };
    case 'resistir': return { money: 0, res: attackSupply(s.provinces[o.prov]?.troops || 0), cap: 0 };
    case 'fortificar': return { money: B.fort.money, res: B.fort.res, cap: B.fort.cap };
    case 'construir': return workCost(s, c, o.work);
    case 'comprar': return { money: round1(o.n * buyPrice(s)), res: -o.n, cap: 0 };
    case 'vender': return { money: -round1(o.n * sellPrice(s, c)), res: o.n, cap: 0 };
    case 'atacar': return { money: 0, res: attackSupply(o.n), cap: 0 };
    case 'anexionar': return { money: annexCost(s, c, o.prov), res: 0, cap: 0 };
    case 'equipar': { const k = armCost(s, c, o.arm); return { money: round1(o.n * k.money), res: o.n * k.res, cap: o.n * k.cap }; }
    case 'bombardeo': case 'bloqueo': return { money: 0, res: attackSupply(o.n), cap: 0 };
    case 'habilidad': return { ...powerCost(c), cap: 0 };
    case 'contratar': return { money: hirePrice(c, o.id), res: 0, cap: 0 };
    case 'investigar': return { money: studyCost(s, c, o.id), res: 0, cap: 0 };
    case 'espiar': return { money: opCost(s, c, o.op), res: 0, cap: 0 };
    case 'negocio': { const d = dealOffers(s, c).find(x => x.id === o.id); return d ? { money: d.money, res: d.res, cap: 0 } : null; }
    default: return { money: 0, res: 0, cap: 0 };
  }
}
/* Lo que queda disponible después de las órdenes ya dadas */
export function budget(s, c, orders) {
  const st = s.countries[c], b = { money: st.money, res: st.res, cap: capacity(s, c), used: {} };
  for (const o of orders) {
    const k = orderCost(s, c, o);
    if (k) { b.money -= k.money; b.res -= k.res; b.cap -= k.cap; }
    if (o.t === 'mover' || o.t === 'atacar') b.used[o.from] = (b.used[o.from] || 0) + o.n;
  }
  b.money = round1(b.money); b.res = round1(b.res);
  return b;
}

/* Aviones o barcos que aún no tienen misión este turno */
export const idleArms = (s, c, arm, orders = []) => s.countries[c][arm] - assigned(orders, arm);
const int = n => Number.isInteger(n) && n > 0;

/* Devuelve null si la orden es válida, o el motivo por el que no lo es */
export function checkOrder(s, c, o, orders = []) {
  const st = s.countries[c];
  if (s.over) return 'La partida ha terminado.';
  if (!st || !st.alive) return 'Tu país ha colapsado.';
  const declared = x => orders.some(q => q.t === 'guerra' && q.target === x);
  const mine = pid => s.provinces[pid] && controller(s, pid) === c;
  switch (o.t) {
    case 'guerra': return declared(o.target) ? 'La guerra ya está en tus órdenes.' : warCheck(s, c, o.target);
    case 'romper': {
      const r = s.countries[o.target] && o.target !== c && rel(s, c, o.target);
      if (!r || !(o.kind === 'comercio' ? r.trade : r.treaty === o.kind)) return 'No existe ese acuerdo.';
      if (orders.some(q => q.t === 'romper' && q.target === o.target && q.kind === o.kind)) return 'Ya está en tus órdenes.';
      break;
    }
    case 'invertir':
      if (!B.areas.includes(o.area)) return 'Área desconocida.';
      if (!investCost(s, c, o.area)) return 'Nivel máximo alcanzado.';
      if (orders.some(q => q.t === 'invertir' && q.area === o.area)) return 'Solo un nivel por área y turno.';
      break;
    case 'reclutar':
      if (!int(o.n)) return 'Cantidad no válida.';
      if (!mine(o.prov)) return 'No controlas esa provincia.';
      if (s.provinces[o.prov].occupier) return 'No se recluta en territorio ocupado.';
      break;
    case 'movilizar': {
      if (!int(o.n)) return 'Cantidad no válida.';
      if (!mine(o.prov)) return 'No controlas esa provincia.';
      if (s.provinces[o.prov].occupier) return 'En territorio ocupado no hay reservistas.';
      const done = orders.filter(q => q.t === 'movilizar' && q.prov === o.prov).reduce((a, q) => a + q.n, 0);
      if (done + o.n > B.levy.max) return done ? 'Ya no quedan reservistas ahí.' : `Hay ${B.levy.max} divisiones de reservistas por provincia y turno.`;
      break;
    }
    case 'resistir':
      if (!mine(o.prov)) return 'No controlas esa provincia.';
      if (!s.provinces[o.prov].troops) return 'No hay tropas que resistan.';
      if (orders.some(q => q.t === 'resistir' && q.prov === o.prov)) return 'Ya tienen orden de resistir.';
      if (orders.some(q => q.from === o.prov)) return 'Parte de esas tropas ya tiene otra orden.';
      break;
    case 'fortificar':
      if (!mine(o.prov)) return 'No controlas esa provincia.';
      if (s.provinces[o.prov].fort >= B.fort.max) return 'Fortificación máxima.';
      if (orders.some(q => q.t === 'fortificar' && q.prov === o.prov)) return 'Ya hay una obra en marcha ahí.';
      break;
    case 'construir': { const e = workCheck(s, c, o.prov, o.work, orders); if (e) return e; break; }
    case 'comprar': case 'vender': {
      if (!int(o.n)) return 'Cantidad no válida.';
      const done = orders.filter(q => q.t === o.t).reduce((a, q) => a + q.n, 0);
      if (done + o.n > B.market.limit) return `El mercado admite ${B.market.limit} por turno.`;
      break;
    }
    case 'mover': {
      if (!int(o.n)) return 'Cantidad no válida.';
      if (o.from === o.to || !mine(o.from) || !mine(o.to)) return 'Solo se mueve entre provincias propias.';
      if (!(o.to in reach(s, c, o.from, moveRange(preview(s, c, orders), c)))) return 'Está fuera de alcance.';
      break;
    }
    case 'atacar': {
      if (!int(o.n)) return 'Cantidad no válida.';
      if (!mine(o.from)) return 'No controlas la provincia de salida.';
      if (!s.provinces[o.to]) return 'Objetivo desconocido.';
      const foe = controller(s, o.to);
      if (foe === c) return 'Ya controlas esa provincia.';
      if (!link(o.from, o.to)) return 'El objetivo no es vecino.';
      if (!atWar(s, c, foe) && !declared(foe)) return 'Hay que declarar la guerra primero.';
      break;
    }
    case 'anexionar': {
      if (!s.provinces[o.prov]) return 'Provincia desconocida.';
      if (orders.some(q => q.t === 'anexionar' && q.prov === o.prov)) return 'Ya está en tus órdenes.';
      const e = annexCheck(preview(s, c, orders), c, o.prov);
      if (e) return e;
      break;
    }
    case 'equipar':
      if (!ARMS.includes(o.arm) || !int(o.n)) return 'Cantidad no válida.';
      if (o.arm === 'navy' && !controlled(s, c).some(p => coastal(p) && !s.provinces[p].occupier)) return 'Sin costa propia no hay astilleros.';
      break;
    case 'apoyo': case 'bombardeo': {
      const arm = o.t === 'bombardeo' ? 'air' : o.arm, foe = s.provinces[o.to] && controller(s, o.to);
      if (!foe || !ARMS.includes(arm) || o.arm !== arm || !int(o.n)) return 'Misión no válida.';
      const friendly = foe === c || allied(s, c, foe);
      if (o.t === 'bombardeo' ? friendly : false) return 'No se bombardea a los propios.';
      if (!friendly && !atWar(s, c, foe) && !declared(foe)) return 'Hay que declarar la guerra primero.';
      if (!armReach(s, c, arm, o.to)) return arm === 'air' ? 'Está fuera del alcance de tus aviones.' : 'Tu flota no puede llegar ahí.';
      if (o.n > idleArms(s, c, arm, orders)) return 'No quedan libres para esa misión.';
      if (orders.some(q => q.t === o.t && q.arm === arm && q.to === o.to)) return 'Ya tienen esa misión.';
      break;
    }
    case 'bloqueo':
      if (o.arm !== 'navy' || !int(o.n) || !s.countries[o.target]?.alive || o.target === c) return 'Misión no válida.';
      if (!atWar(s, c, o.target) && !declared(o.target)) return 'Hay que declarar la guerra primero.';
      if (!controlled(s, o.target).some(coastal)) return 'No tiene puertos que bloquear.';
      if (!controlled(s, c).some(coastal)) return 'Sin costa propia la flota no sale.';
      if (o.n > idleArms(s, c, 'navy', orders)) return 'No quedan barcos libres.';
      if (orders.some(q => q.t === 'bloqueo' && q.target === o.target)) return 'Ya está en tus órdenes.';
      break;
    case 'habilidad': {
      if (orders.some(q => q.t === 'habilidad')) return 'Ya está en tus órdenes.';
      if (powerOf(c).target && !o.target) return 'Elige sobre qué país.';
      const e = powerCheck(s, c, powerOf(c).target ? o.target : null); if (e) return e;
      break;
    }
    case 'contratar': { const e = hireCheck(s, c, o.id, o.target, orders); if (e) return e; break; }
    case 'investigar': {
      if (orders.some(q => q.t === 'investigar')) return 'Solo un proyecto a la vez.';
      const e = studyCheck(s, c, o.id); if (e) return e;
      break;
    }
    case 'espiar': {
      if (orders.some(q => q.t === 'espiar')) return 'Solo una operación por turno.';
      const e = opCheck(s, c, o.op, o.target); if (e) return e;
      break;
    }
    case 'negocio': {
      if (orders.some(q => q.t === 'negocio')) return 'Solo un negocio por turno.';
      const e = dealCheck(s, c, o.id); if (e) return e;
      break;
    }
    case 'sancionar': case 'levantar': {
      if (orders.some(q => q.t === o.t && q.target === o.target)) return 'Ya está en tus órdenes.';
      const e = o.t === 'sancionar' ? sanctionCheck(s, c, o.target, orders) : liftCheck(s, c, o.target); if (e) return e;
      break;
    }
    case 'salir': { const e = orders.some(q => q.t === 'salir') ? 'Ya está en tus órdenes.' : leaveCheck(s, c); if (e) return e; break; }
    case 'votar': { const e = orders.some(q => q.t === 'votar') ? 'Ya votaste.' : voteCheck(s, c, o); if (e) return e; break; }
    default: return 'Orden desconocida.';
  }
  const b = budget(s, c, orders), k = orderCost(s, c, o);
  if (o.t === 'mover' || o.t === 'atacar') {
    if (orders.some(q => q.t === 'resistir' && q.prov === o.from)) return 'Esas tropas tienen orden de resistir.';
    const free = s.provinces[o.from].troops - (b.used[o.from] || 0);
    if (o.n > free) return free > 0 ? `Solo quedan ${free} divisiones libres.` : 'No quedan divisiones libres ahí.';
  }
  if (k.money > 0 && k.money > b.money + 1e-9) return 'No alcanza el dinero.';
  if (k.res > 0 && k.res > b.res + 1e-9) return 'No alcanzan los recursos.';
  if (k.cap > 0 && k.cap > b.cap) return 'No queda capacidad industrial este turno.';
  return null;
}

/* Filtra una lista: conserva las órdenes válidas en su orden e informa de las demás */
export function sanitize(s, c, orders) {
  const ok = [], bad = [];
  for (const o of Array.isArray(orders) ? orders : []) {
    const e = checkOrder(s, c, o, ok);
    if (e) bad.push({ order: o, error: e }); else ok.push(o);
  }
  return { ok, bad };
}
