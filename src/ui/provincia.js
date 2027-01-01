/* Provincia: defenderla, equiparla, construir en ella o atacarla. No calcula reglas: todas las cifras vienen del motor. */
import { B } from '../datos/balance.js';
import { NATIONS } from '../datos/naciones.js';
import { PRODUCT } from '../datos/productos.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { N, ARM, TERRAIN, TAG, STATUS, HOW, TREATY, armText, describe, peaceTerms } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { bar, btn, costText, divs, enc, flag, icon, listOf, moodOf, nf, pc, row } from './piezas.js';
import { worksSection } from './produccion.js';
import { mercName } from '../datos/mercenarios.js';
import { rule } from '../datos/reglas.js';

const capital = t => t.replace(/^./, x => x.toUpperCase());
/* Lo que pesa un mercenario en un combate, dicho en una frase corta */
export const mercWhy = x => (x ? `${mercName(x.id)}${x.k !== 1 ? ` ×${nf(x.k, 2)}` : ''}${x.sail > 1 ? ` desembarca ×${nf(x.sail, 2)}` : ''}` : '');
const brief = st => STATUS[st].name.replace(/^Territorio (.)/, (_, x) => x.toUpperCase());
export function provinceTitle(u) {
  const { s, sel } = u, p = PROVINCES[sel], c = M.controller(s, sel), legal = M.legalStatus(s, sel), st = M.provinceStatus(s, sel);
  return { title: p.name, flag: c, sub: `${legal === 'nacional' ? N(c) : `De ${N(p.origin)}, la controla ${N(c)}`}`, tags: [st !== 'nacional' && brief(st), st === 'disputado' && legal !== 'nacional' && brief(legal), p.tags.includes('capital') && 'Capital'].filter(Boolean) };
}
export function provinceView(u) {
  const { s, me, sel } = u;
  if (!sel) return `<div class="empty">${icon('mundo')}<h2>Toca una provincia</h2><p>Verás a quién pertenece, qué produce y qué puedes hacer con ella.</p></div>`;
  const p = PROVINCES[sel], v = s.provinces[sel], c = M.controller(s, sel), st = M.provinceStatus(s, sel), d = M.defensePower(s, sel), k = M.provinceYield(s, sel);
  const threat = M.NEIGHBORS[sel].filter(n => M.atWar(s, c, M.controller(s, n.id)));
  return `<section class="vital"><div>${icon('tropas')}<b>${v.troops}</b><span>${v.troops === 1 ? 'división' : 'divisiones'}</span></div><div>${icon('escudo')}<b>${nf(d.power, 1)}</b><span>defensa</span></div><div>${icon('dinero')}<b>${nf(p.eco * k, 1)}</b><span>dinero</span></div><div>${icon('recursos')}<b>${nf(p.res * k * B.resYield, 1)}</b><span>${PRODUCT[sel].name}</span></div></section>
  ${KEYS[sel] ? `<p class="key">${icon('llave')}<span><b>Llave del continente:</b> ${KEYS[sel]}</span></p>` : ''}
  ${c === me ? defenseBox(u) + ownActions(u) : foreignActions(u, c) + worksSection(u, sel)}
  <section><h3>Ficha del territorio</h3><div class="facts">
    ${row('Terreno', `${TERRAIN[p.terrain]}, defensa ×${nf(B.terrain[p.terrain], 2)}`)}${row('Industria', p.ind || 'Sin industria')}${row('Fortificación', `${v.fort} de ${B.fort.max}`)}
    ${row('Atrincheramiento', v.entrench ? `+${v.entrench * B.entrench.bonus * 100} %` : 'Ninguno')}${d.militia ? row('Milicia', nf(d.militia, 1)) : ''}${row('Importancia', p.tags.map(t => TAG[t]).join(', ') || 'Sin rasgos especiales')}${threat.length ? row('Enemigos al lado', threat.map(n => PROVINCES[n.id].name).join(', '), 'bad') : ''}
  </div><p class="note">${STATUS[st].does}${v.occupier && v.resistance ? ' <b class="bad">Hay resistencia: falta guarnición.</b>' : ''}</p></section>
  <section><h3>De quién ha sido</h3><ol class="hist"><li>${flag(p.origin)}<b>Inicio</b> ${N(p.origin)}</li>${v.history.map(h => `<li>${flag(h.by)}<b>Turno ${h.turn}</b> ${HOW[h.how]} ${N(h.by)}</li>`).join('')}</ol></section>`;
}

function stepper(from, n, max) {
  return `<div class="stp"><button data-act="step" data-from="${from}" data-d="-1" ${n <= 0 ? 'disabled' : ''} aria-label="Una menos">${icon('menos')}</button><b>${n}</b><button data-act="step" data-from="${from}" data-d="1" ${n >= max ? 'disabled' : ''} aria-label="Una más">${icon('mas')}</button><button class="all" data-act="step" data-from="${from}" data-d="${n >= max ? -999 : 999}">${n >= max ? 'Nada' : 'Todas'}</button></div>`;
}
/* Mismo gesto para atacar y para reforzar: tocas el destino y eliges de dónde salen las tropas */
function composer(u, kind) {
  const src = u.sources(kind);
  if (!src.length) return `<p class="note">${kind === 'atacar' ? 'No tienes provincias vecinas a esta.' : 'No hay tropas propias a su alcance.'}</p>`;
  const cut = u.more ? 99 : 5;
  return `<div class="src">${src.slice(0, cut).map(x => `<div><span>${PROVINCES[x.from].name}<small>${x.free} ${x.free === 1 ? 'libre' : 'libres'}${x.sea ? ' · desembarco' : ''}</small></span>${stepper(x.from, u.draft.parts[x.from] || 0, x.free)}</div>`).join('')}${src.length > cut ? `<button class="b" data-act="more"><span>Ver las ${src.length} provincias</span></button>` : ''}</div>`;
}

/* ───────── Defensa ───────── */
export const holdText = h => (h >= 1 ? 'A salvo' : pc(h));
const grip = h => (h >= B.loss.alert ? 'win' : h >= 0.5 ? 'even' : 'lose');
/* La mejor paz que aceptaría el enemigo, o la que menos le falta */
function bestPeace(u, foe) {
  const { s, me } = u, l = [];
  if (M.occupiedBetween(s, me, foe).length) l.push(me); l.push(null); if (M.occupiedBetween(s, foe, me).length) l.push(foe);
  const all = l.map(winner => ({ winner, err: M.checkCommand(s, me, { t: 'proponer', to: foe, kind: 'paz', terms: { winner } }) })).map(x => ({ ...x, ...(x.err ? { score: -99 } : u.opinion(foe, 'paz', { winner: x.winner })) }));
  return all.find(x => x.score >= 0) ?? all.sort((a, b) => b.score - a.score)[0];
}
export function defenseBox(u) {
  const { s, me, sel, orders } = u, m = M.menace(s, me, sel, orders); if (!m) return '';
  const them = N(m.foe), safe = m.ratio <= 1, big = Math.max(m.power, m.defense), occ = s.provinces[sel].occupier === me, fresh = occ && s.provinces[sel].since >= s.turn - 1;
  const acted = orders.some(o => (o.t === 'resistir' || o.t === 'movilizar') && o.prov === sel || o.t === 'mover' && o.to === sel);
  const say = safe ? `${acted ? 'Con lo que ordenaste, a' : 'A'}unque ${them} ataque con todo lo que tiene al lado (${divs(m.troops)}), no le alcanza. Solo un país que hoy no está en guerra contigo podría sorprenderte.`
    : `${them} tiene ${divs(m.troops)} al lado y puede atacar este mismo turno. Aquí ${m.own ? `habrá ${m.own}` : 'no queda ninguna'}: ${m.lack === 1 ? 'falta 1' : `faltan ${m.lack}`} para estar a salvo.${fresh ? ' Está recién tomada: no tiene milicia ni trincheras.' : ''}`;
  const head = `<div class="fc ${grip(m.hold)}"><div class="pct"><b>${holdText(m.hold)}</b><span>${safe ? 'este turno' : 'de conservarla'}</span></div><p class="risk">${say}</p>
    ${m.factors.mercenario ? `<p class="hired">${icon('m_' + m.factors.mercenario.id)}${capital(mercWhy(m.factors.mercenario))} en tu defensa</p>` : ''}<div class="duel wide"><span>Ataque posible</span>${bar(100 * m.power / big, 'def')}<b>${nf(m.power, 1)}</b><span>Tu defensa</span>${bar(100 * m.defense / big, 'atk')}<b>${nf(m.defense, 1)}</b></div></div>`;
  if (safe) return `<section class="def"><h3>Defensa</h3>${head}</section>`;
  const opts = M.defenseOptions(s, me, sel, orders).filter(o => !(o.k === 'movilizar' && occ) && !(o.k === 'resistir' && m.stand) && !(o.k === 'replegar' && m.hold >= 0.5) && !((o.k === 'air' || o.k === 'navy') && o.off));
  const friend = helper(u, sel);
  const best = opts.filter(o => !o.off && o.k !== 'replegar').sort((a, b) => b.hold - a.hold)[0];
  const TXT = {
    reforzar: o => [o.n ? `Traer ${divs(o.n)}` : 'Traer refuerzos', `Desde ${listOf(o.orders.map(x => `${PROVINCES[x.from].name} (${x.n})`))}`],
    movilizar: o => [`Movilizar ${divs(o.n)} de reserva`, `${costText(M.orderCost(s, me, o.orders[0]))}`],
    resistir: o => ['Resistir a toda costa', `+${B.stand * 100} % de defensa · ${costText(M.orderCost(s, me, o.orders[0]))}. Si cae, nadie se repliega`],
    air: o => [`Cubrir con ${armText('air', o.n)}`, 'La aviación apoya desde el aire. Si el enemigo manda la suya, pueden caer aviones'], navy: o => [`Cubrir con ${armText('navy', o.n)}`, 'La flota apoya desde la costa'],
    replegar: o => ['Replegarse', `Salvas ${divs(o.n)} en ${PROVINCES[o.to].name} y dejas la provincia`]
  };
  const peace = bestPeace(u, m.foe), md = peace.err ? null : moodOf(peace);
  return `<section class="def"><h3>Defensa</h3>${head}<h4>Qué puedes hacer antes del combate</h4><div class="opts">
    ${opts.map(o => { const [t, d] = TXT[o.k](o); return `<button class="b opt ${o === best ? 'main' : ''}" data-act="defend" data-k="${o.k}" ${o.off ? 'disabled' : ''}><span>${t}</span><small>${o.off || d}</small>${o.off || o.k === 'replegar' ? '' : `<em>${holdText(o.hold)}</em>`}</button>`; }).join('')}
    ${friend ? `<button class="b opt" data-act="propose" data-to="${friend.c}" data-kind="tropas" data-p="${sel}"><span>Pedir ${divs(friend.n)} a ${N(friend.c)}</span><small>Llegan ya. Le deberás un favor</small><em class="${friend.mood[1]}">${friend.mood[0]}</em></button>` : ''}
    <button class="b opt" data-act="propose" data-to="${m.foe}" data-kind="paz" data-w="${peace.winner || ''}" ${peace.err ? 'disabled' : ''}><span>Proponer la paz a ${them}</span><small>${peace.err || peaceTerms(peace, me, m.foe)}</small>${md ? `<em class="${md[1]}">${md[0]}</em>` : ''}</button></div></section>`;
}
/* El aliado más dispuesto a mandar tropas a esa provincia */
export function helper(u, prov) {
  const { s, me } = u, l = M.allies(s, me).filter(c => !M.checkCommand(s, me, { t: 'proponer', to: c, kind: 'tropas', terms: { prov } })).map(c => ({ c, n: M.favorAmount(s, c, 'tropas'), ...u.opinion(c, 'tropas', { prov }) })).sort((a, b) => b.score - a.score);
  return l[0] && { ...l[0], mood: moodOf(l[0]) };
}
/* La primera vez, el juego se detiene y lo explica */
export function dangerAlert(u, pid) {
  const { s, me } = u, m = M.menace(s, me, pid, u.orders), occ = s.provinces[pid].occupier === me, name = PROVINCES[pid].name;
  const items = [['Traer refuerzos', 'Mueve divisiones de otras provincias. Llegan antes del combate, y tu rival no los ve venir.'], ['Resistir a toda costa', `Defiende un ${B.stand * 100} % más, pero esas tropas no se mueven y, si pierden, no vuelven.`],
    ...(occ ? [] : [['Movilizar reservistas', `Hasta ${B.levy.max} divisiones al instante, al doble de precio. Los reclutas normales llegan después del combate.`]]), ['Pedir ayuda o negociar', 'Un aliado puede mandarte tropas, y tu aviación y tu flota pueden cubrirla. Una paz a tiempo también cuenta.']];
  return `<header>${flag(m.foe, 'xl')}<h2 id="alerta-t">${N(m.foe)} puede quitarte ${name}</h2><p>Tiene ${divs(m.troops)} al lado y tú ${m.own}. Si no haces nada, la conservas con un ${pc(m.hold)} de probabilidad.</p></header>
  <div class="txt"><h3>Cuatro formas de defender una provincia</h3><ul class="how">${items.map(([t, d]) => `<li><b>${t}</b><small>${d}</small></li>`).join('')}</ul></div>
  <footer>${btn('alertdef', `Defender ${name}`, { cls: 'main', data: { p: pid } })}${btn('alertok', 'Ahora no')}</footer>`.replace('Cuatro formas', occ ? 'Tres formas' : 'Cuatro formas');
}

export function ownActions(u) {
  const { s, me, sel, orders } = u, v = s.provinces[sel], cap = M.budget(s, me, orders), occ = v.occupier === me;
  const try_ = o => M.checkOrder(s, me, o, orders), need = occ ? M.garrisonFor(M.preview(s, me, orders), sel) : 0;
  const rec = n => btn('order', `Reclutar ${n}`, { data: { o: enc({ t: 'reclutar', prov: sel, n }) }, off: try_({ t: 'reclutar', prov: sel, n }), sub: costText(M.orderCost(s, me, { t: 'reclutar', n })) });
  const sum = Object.values(u.draft.parts).reduce((a, n) => a + n, 0), targets = M.NEIGHBORS[sel].filter(n => M.controller(s, n.id) !== me);
  return `${occ ? `<section><h3>Ocupación</h3>${row('Guarnición necesaria', need ? `${need} (tienes ${v.troops})` : 'Ninguna, gracias a Bolívar', v.troops < need ? 'bad' : '')}
    <div class="acts">${btn('order', 'Anexionar', { cls: 'main', data: { o: enc({ t: 'anexionar', prov: sel }) }, off: try_({ t: 'anexionar', prov: sel }), sub: `${M.annexCost(s, me, sel)} dinero · baja tu reputación` })}</div></section>` : worksSection(u, sel)}
  <section><h3>Tropas</h3>${occ ? '' : `<div class="acts">${rec(1)}${rec(Math.max(2, Math.min(5, cap.cap)))}${btn('order', 'Fortificar', { data: { o: enc({ t: 'fortificar', prov: sel }) }, off: try_({ t: 'fortificar', prov: sel }), sub: costText(B.fort) })}</div>${M.menace(s, me, sel, orders) ? '<p class="note">Los reclutas y las obras quedan listos después de los combates de este turno.</p>' : ''}`}
    <h4 class="sub">Traer tropas aquí</h4>${composer(u, 'mover')}${sum ? `<div class="acts">${btn('commit', `Mover ${divs(sum)}`, { cls: 'main', data: { kind: 'mover' } })}</div>` : ''}</section>
  ${targets.length ? `<section><h3>Al otro lado de la frontera</h3><div class="chips">${targets.map(n => `<button class="chip ${M.atWar(s, me, M.controller(s, n.id)) ? 'war' : ''}" data-act="sel" data-p="${n.id}">${flag(M.controller(s, n.id))}${PROVINCES[n.id].name} <b>${s.provinces[n.id].troops}</b></button>`).join('')}</div></section>` : ''}`;
}

/* Porcentaje de éxito, siempre calculado sobre todo lo que ataca ese turno la misma provincia */
const tone = v => (v >= 0.7 ? 'win' : v >= 0.35 ? 'even' : 'lose');
export const joinArms = (orders, to, more = {}) => ({ air: M.assigned(orders.filter(o => o.t === 'apoyo'), 'air', to) + (more.air || 0), navy: M.assigned(orders.filter(o => o.t === 'apoyo'), 'navy', to) + (more.navy || 0) });
/* Aviación y flota que pueden ir a una provincia, con su propio contador */
export const reachArms = (s, me, sel, orders) => M.ARMS.map(arm => ({ arm, free: M.armReach(s, me, arm, sel) ? M.idleArms(s, me, arm, orders) : 0 })).filter(x => x.free > 0);
export function joinParts(orders, to, more = []) {
  const sum = {};
  for (const { from, n } of [...orders.filter(o => o.t === 'atacar' && o.to === to), ...more]) sum[from] = (sum[from] || 0) + n;
  return Object.entries(sum).map(([from, n]) => ({ from, n }));
}

export function foreignActions(u, foe) {
  const { s, me, sel, orders } = u, src = u.sources('atacar'), ally = M.allied(s, me, foe), war = M.atWar(s, me, foe), declared = orders.some(o => o.t === 'guerra' && o.target === foe);
  const talk = `<section><div class="acts">${btn('talk', `Tratar con ${N(foe)}`, { data: { c: foe } })}</div></section>`, v = M.preview(s, me, orders), wings = reachArms(s, me, sel, orders);
  if (ally) return talk + cover(u, foe, wings);
  if (!src.length) return talk + strike(u, foe, v);
  const parts = Object.entries(u.draft.parts).filter(([, n]) => n > 0).map(([from, n]) => ({ from, n })), n = parts.reduce((a, p) => a + p.n, 0);
  const truce = !war && M.warCheck(s, me, foe), treaty = M.rel(s, me, foe).treaty;
  let fc = '', go = '';
  if (n) {
    const hired = M.contract(v, me, foe), team = joinArms(orders, sel, u.draft.arms), f = M.odds(v, me, sel, joinParts(orders, sel, parts), team), sent = f.attack.troops, extra = sent - n, big = Math.max(f.attack.power, f.defense.power), sup = M.attackSupply;
    const why = [f.attack.factors.flanqueo > 1 && `flanqueo ×${nf(f.attack.factors.flanqueo, 2)}`, f.attack.factors.desembarco && 'desembarco penalizado', f.attack.factors.aislado && 'tropas aisladas de la capital', f.surprise && 'sorpresa: sin trincheras', f.sky.atk > 0 && `aire y mar +${nf(f.sky.atk, 1)}`, (team.air || team.navy) && !f.sky.atk && 'su aviación o su flota anula la tuya', orders.some(o => o.t === 'habilidad') && `${NATIONS[me].power.name} en marcha`, mercWhy(f.attack.factors.mercenario), hired && `sin ${mercName(hired.id)} sería ${pc(M.odds(M.without(v, me), me, sel, joinParts(orders, sel, parts), team).odds)}`, f.defense.factors.cruce && 'con San Martín el terreno no lo protege', f.defense.factors.puerta && 'La Pola le abre fuertes y trincheras', f.defense.factors.caracter > 1.05 && `${NATIONS[foe].good.name.toLowerCase()}: defiende ×${nf(f.defense.factors.caracter, 2)}`, f.defense.helpers.length && `apoyo de ${f.defense.helpers.map(N).join(', ')}`].filter(Boolean);
    const pct = pc(f.odds), them = N(foe), after = f.win ? M.aftermath(v, me, sel, joinParts(orders, sel, parts), team) : null;
    const risk = f.win
      ? f.need > f.max ? f.stands ? `Solo falla si ${them} resiste a toda costa.` : f.hold <= f.max ? `Solo falla si ${them} resiste a toda costa y además lleva ahí ${divs(f.hold)} o más este turno. Tiene ${f.max} a su alcance.` : `${them} no tiene a su alcance tropas para impedirlo.` : `Falla si ${them} ${f.stands ? 'resiste a toda costa o ' : ''}lleva ahí ${divs(f.need)} o más este turno. Tiene ${f.max} a su alcance${f.first ? ' y es la frontera que más le aprietas' : ', pero otra frontera le urge más'}.`
      : f.away ? `Solo sale bien si ${them} manda su aviación o su flota a otra misión este turno${f.need > -s.provinces[sel].troops ? ` o retira de ahí ${divs(-f.need)}` : ''}.` : f.hopeless ? 'Ni vacía caería con esta fuerza.' : `Solo sale bien si ${them} retira de ahí ${divs(-f.need)} o más.`;
    fc = `<div class="fc ${tone(f.odds)}"><p class="risk">${risk}</p>
      <div class="duel"><span>Ataque</span>${bar(100 * f.attack.power / big, 'atk')}<b>${nf(f.attack.power, 1)}</b><span>Defensa</span>${bar(100 * f.defense.power / big, 'def')}<b>${nf(f.defense.power, 1)}</b></div>
      <h4>${f.win ? `Si no mueve nada: victoria, quedan ${f.attackersLeft} de ${sent}` : `Si no mueve nada: derrota, vuelven ${f.attackersLeft} de ${sent}`}</h4>
      <p>${why.length ? (why.join(', ') + '. ').replace(/^./, x => x.toUpperCase()) : ''}${extra ? `Cuenta también ${divs(extra)} que ya ordenaste. ` : ''}No hay dados: el porcentaje mide si el rival refuerza a tiempo.</p>${after ? `<div class="after"><span>Conservarla el turno siguiente</span><b class="${grip(after.hold)}">${holdText(after.hold)}</b><p>${after.troops ? `Te quedarían ${divs(after.left)} ahí y ${N(after.foe)} tendría ${after.troops} al lado.` : 'No le quedarían tropas al lado para recuperarla.'}${after.hold < 1 && after.best > after.hold + 0.02 ? ` ${after.extra ? `Con ${after.extra} de refuerzo y resistiendo` : 'Resistiendo a toda costa'}: ${after.best >= 1 ? 'a salvo' : pc(after.best)}.` : ''}</p></div>` : ''}</div>`;
    go = `<div class="go-bar ${tone(f.odds)}"><div class="pct"><b>${pct}</b><span>de éxito</span></div>${btn('commit', war || declared ? 'Ordenar ataque' : treaty ? 'Traicionar y atacar' : 'Declarar la guerra y atacar', { cls: 'war', data: { kind: 'atacar' }, off: truce || null, sub: costText({ res: parts.reduce((a, p) => a + sup(p.n), 0) }), confirm: war || declared ? '' : treaty ? `¿Romper la ${TREATY[treaty]}? Confirmar, ${pct} de éxito` : `¿Guerra con ${them}? Confirmar, ${pct} de éxito` })}</div>`;
  }
  const boost = !orders.some(o => o.t === 'habilidad') && NATIONS[me].power.mods?.attack && !M.checkOrder(s, me, { t: 'habilidad' }, [...orders, { t: 'guerra', target: foe }]) ? btn('order', `Activar ${NATIONS[me].power.name}`, { data: { o: enc({ t: 'habilidad' }) }, sub: `${describe({ attack: NATIONS[me].power.mods.attack })[0].text}, desde este combate · ${costText(M.powerCost(me))}` }) : '';
  const sword = n && (war || declared) && rule(s, 'mercs') && !M.contract(v, me, foe) ? btn('open', 'Contratar a un mercenario', { data: { view: 'defensa', k: 'mercenarios', c: foe }, sub: 'Pelearía ya en este combate' }) : '';
  return `<section><h3>Atacar desde</h3>${composer(u, 'atacar')}${wings.length ? `<h4 class="sub">Con el apoyo de</h4>${arms(u, wings)}` : ''}${(boost && n) || sword ? `<div class="acts">${n ? boost : ''}${sword}</div>` : ''}${fc}${go}</section>${strike(u, foe, v)}${talk}`;
}
const arms = (u, wings) => `<div class="src">${wings.map(x => `<div><span>${ARM[x.arm].name}<small>${x.free} sin misión</small></span>${stepper(x.arm, u.draft.arms[x.arm] || 0, x.free)}</div>`).join('')}</div>`;
/* Bombardeo sin invasión: castiga después de los combates */
export function strike(u, foe, v) {
  const { s, me, sel, orders } = u, n = M.idleArms(s, me, 'air', orders); if (!M.atWar(s, me, foe) || n < 1 || !M.armReach(s, me, 'air', sel)) return '';
  const o = { t: 'bombardeo', arm: 'air', to: sel, n }, k = M.bombardPower(v, me, sel, n);
  return `<section><h3>Bombardear</h3>${btn('order', `Mandar ${armText('air', n)}`, { data: { o: enc(o) }, off: M.checkOrder(s, me, o, orders), sub: k.hit ? `Destruye ${divs(k.kill)}${k.fort ? ', daña la fortificación' : ''} y frena su producción${k.lossA ? ` · pierdes ${k.lossA}` : ''}` : 'Su aviación los frenaría' })}<p class="note">No toma la provincia. Golpea después de los combates de este turno.</p></section>`;
}
/* En casa de un aliado: se le puede cubrir con aviones y barcos */
function cover(u, foe, wings) {
  const { s, me, sel, orders } = u; if (!wings.length || !M.enemies(s, foe).length) return '';
  return `<section><h3>Cubrir a tu aliado</h3><div class="acts">${wings.map(x => { const o = { t: 'apoyo', arm: x.arm, to: sel, n: x.free }; return btn('order', `Mandar ${armText(x.arm, x.free)}`, { data: { o: enc(o) }, off: M.checkOrder(s, me, o, orders), sub: 'Defienden esta provincia este turno' }); }).join('')}</div></section>`;
}
