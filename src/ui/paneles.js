/* Paneles: convierten el estado en HTML. No calculan reglas: todas las cifras vienen del motor. */
import { B } from '../datos/balance.js';
import { COUNTRIES, COUNTRY_LIST } from '../datos/paises.js';
import { NATIONS } from '../datos/naciones.js';
import { TECHS } from '../datos/tecnologias.js';
import { PROVINCES, KEYS } from '../datos/provincias.js';
import { N, AREA, ARM, DEAL, OP, REQUEST, TERRAIN, TAG, STATUS, HOW, OBJECTIVE, STOP, TREATY, TIPS, armText, describe, headline, peaceTerms, powerText, secretText } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { bar, btn, costText, divs, enc, flag, icon, listOf, mood, nd, nf, pc, pips, row, seg, sg, turns } from './piezas.js';
export { pc };
export { countryView } from './pais.js';
export { governmentView } from './gobierno.js';

/* ───────── Barra superior ───────── */
export function topBar(u) {
  const { s, me } = u, b = M.budget(s, me, u.orders), r = M.economyReport(s, me), cap = M.capacity(s, me);
  return `<button class="who" data-act="home" aria-label="Centrar en ${N(me)}">${flag(me)}<span>${N(me)}</span></button>
  <div class="st" title="Dinero disponible tras tus órdenes e ingreso neto por turno">${icon('dinero')}<b>${nf(b.money)}</b><small class="${r.net < 0 ? 'bad' : ''}">${sg(r.net)}</small></div>
  <div class="st" title="Recursos disponibles y producción por turno">${icon('recursos')}<b>${nf(b.res)}</b><small>${sg(r.res)}</small></div>
  <div class="st" title="Capacidad industrial libre este turno">${icon('industria')}<b>${b.cap}</b><small>/${cap}</small></div>
  <div class="st turn" title="Turno actual"><span>Turno</span><b>${s.turn}</b><small class="m">turno</small></div>`;
}

/* ───────── Provincia ───────── */
export function provinceView(u) {
  const { s, me, sel } = u;
  if (!sel) return `<div class="empty">${icon('mundo')}<h2>Toca una provincia</h2><p>Verás a quién pertenece, qué produce y qué puedes hacer con ella.</p></div>`;
  const p = PROVINCES[sel], v = s.provinces[sel], c = M.controller(s, sel), st = M.provinceStatus(s, sel), legal = M.legalStatus(s, sel);
  const yieldNow = p.eco * M.provinceYield(s, sel), d = M.defensePower(s, sel);
  const threat = M.NEIGHBORS[sel].filter(n => M.atWar(s, c, M.controller(s, n.id)));
  return `<header class="ph" style="--c:${COUNTRIES[c].color}"><h2>${p.name}</h2>
    <p>${legal === 'nacional' ? `${N(c)}` : `Origen: ${N(p.origin)} · la controla ${N(c)}`}</p>
    <span class="tag ${st}">${STATUS[st].name}</span>${st === 'disputado' && legal !== 'nacional' ? `<span class="tag ${legal}">${STATUS[legal].name}</span>` : ''}</header>
  ${KEYS[sel] ? `<p class="key">${icon('llave')}<span><b>Llave del continente:</b> ${KEYS[sel]}</span></p>` : ''}
  ${c === me ? defenseBox(u) + ownActions(u) : foreignActions(u, c)}
  <section><h3>Datos del territorio</h3><div class="facts">
    ${row('Economía', `${nf(yieldNow, 1)} de ${p.eco} por turno`)}${row('Recursos', `${p.resKind}, ${nf(p.res * M.provinceYield(s, sel) * B.resYield, 1)} por turno`)}
    ${row('Industria', p.ind || 'Sin industria')}${row('Infraestructura', `Fortificación ${v.fort} de ${B.fort.max}`)}
    ${row('Terreno', `${TERRAIN[p.terrain]}, defensa ×${nf(B.terrain[p.terrain], 2)}`)}${row('Presencia militar', `${v.troops} ${v.troops === 1 ? 'división' : 'divisiones'}${d.militia ? ` + milicia ${nf(d.militia, 1)}` : ''}`)}
    ${row('Poder defensivo', nf(d.power, 1))}${row('Atrincheramiento', v.entrench ? `+${v.entrench * B.entrench.bonus * 100} %` : 'Ninguno')}
    ${row('Importancia', p.tags.map(t => TAG[t]).join(', ') || 'Sin rasgos especiales')}${threat.length ? row('Enemigos al lado', threat.map(n => PROVINCES[n.id].name).join(', '), 'bad') : ''}
  </div><p class="note">${STATUS[st].does}${v.occupier && v.resistance ? ' <b class="bad">Hay resistencia: falta guarnición.</b>' : ''}</p></section>
  <section><h3>Historial de control</h3><ol class="hist"><li><b>Inicio</b> ${flag(p.origin)} ${N(p.origin)}</li>${v.history.map(h => `<li><b>Turno ${h.turn}</b> ${flag(h.by)} ${HOW[h.how]} ${N(h.by)}</li>`).join('')}</ol></section>`;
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
  const all = l.map(winner => ({ winner, err: M.checkCommand(s, me, { t: 'proponer', to: foe, kind: 'paz', terms: { winner } }) })).map(x => ({ ...x, score: x.err ? -99 : u.opinion(foe, 'paz', { winner: x.winner }).score }));
  return all.find(x => x.score >= 0) ?? all.sort((a, b) => b.score - a.score)[0];
}
function defenseBox(u) {
  const { s, me, sel, orders } = u, m = M.menace(s, me, sel, orders); if (!m) return '';
  const them = N(m.foe), safe = m.ratio <= 1, big = Math.max(m.power, m.defense), occ = s.provinces[sel].occupier === me, fresh = occ && s.provinces[sel].since >= s.turn - 1;
  const acted = orders.some(o => (o.t === 'resistir' || o.t === 'movilizar') && o.prov === sel || o.t === 'mover' && o.to === sel);
  const say = safe ? `${acted ? 'Con lo que ordenaste, a' : 'A'}unque ${them} ataque con todo lo que tiene al lado (${divs(m.troops)}), no le alcanza. Solo un país que hoy no está en guerra contigo podría sorprenderte.`
    : `${them} tiene ${divs(m.troops)} al lado y puede atacar este mismo turno. Aquí ${m.own ? `habrá ${m.own}` : 'no queda ninguna'}: ${m.lack === 1 ? 'falta 1' : `faltan ${m.lack}`} para estar a salvo.${fresh ? ' Está recién tomada: no tiene milicia ni trincheras.' : ''}`;
  const head = `<div class="fc ${grip(m.hold)}"><div class="pct"><b>${holdText(m.hold)}</b><span>${safe ? 'este turno' : 'de conservarla'}</span></div><p class="risk">${say}</p>
    <div class="duel wide"><span>Ataque posible</span>${bar(100 * m.power / big, 'def')}<b>${nf(m.power, 1)}</b><span>Tu defensa</span>${bar(100 * m.defense / big, 'atk')}<b>${nf(m.defense, 1)}</b></div></div>`;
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
  const peace = bestPeace(u, m.foe), md = peace.err ? null : mood(peace.score);
  return `<section class="def"><h3>Defensa</h3>${head}<h4>Qué puedes hacer antes del combate</h4><div class="opts">
    ${opts.map(o => { const [t, d] = TXT[o.k](o); return `<button class="b opt ${o === best ? 'main' : ''}" data-act="defend" data-k="${o.k}" ${o.off ? 'disabled' : ''}><span>${t}</span><small>${o.off || d}</small>${o.off || o.k === 'replegar' ? '' : `<em>${holdText(o.hold)}</em>`}</button>`; }).join('')}
    ${friend ? `<button class="b opt" data-act="propose" data-to="${friend.c}" data-kind="tropas" data-p="${sel}"><span>Pedir ${divs(friend.n)} a ${N(friend.c)}</span><small>Llegan ya. Le deberás un favor</small><em class="${friend.mood[1]}">${friend.mood[0]}</em></button>` : ''}
    <button class="b opt" data-act="propose" data-to="${m.foe}" data-kind="paz" data-w="${peace.winner || ''}" ${peace.err ? 'disabled' : ''}><span>Proponer la paz a ${them}</span><small>${peace.err || peaceTerms(peace, me, m.foe)}</small>${md ? `<em class="${md[1]}">${md[0]}</em>` : ''}</button></div></section>`;
}
/* El aliado más dispuesto a mandar tropas a esa provincia */
function helper(u, prov) {
  const { s, me } = u, l = M.allies(s, me).filter(c => !M.checkCommand(s, me, { t: 'proponer', to: c, kind: 'tropas', terms: { prov } })).map(c => ({ c, n: M.favorAmount(s, c, 'tropas'), score: u.opinion(c, 'tropas', { prov }).score })).sort((a, b) => b.score - a.score);
  return l[0] && { ...l[0], mood: mood(l[0].score) };
}
/* Lista de provincias en peligro, en lo alto de los titulares */
function dangerCard(u) {
  const l = u.dangers; if (!l?.length || u.s.over) return '';
  return `<article class="danger"><h4>${l.length === 1 ? 'Puedes perder una provincia' : `Puedes perder ${l.length} provincias`} este turno</h4><p>${l.length === 1 ? 'Toca' : 'Toca una'} para ver cómo conservarla.</p><div class="dl">${l.slice(0, 5).map(m => `<button data-act="sel" data-p="${m.pid}"><span>${PROVINCES[m.pid].name}<small>${N(m.foe)}: ${m.troops} al lado</small></span><b>${holdText(m.hold)}</b></button>`).join('')}</div>${l.length > 5 ? `<p>Y ${l.length - 5} más.</p>` : ''}</article>`;
}
/* Aviso junto al botón de terminar turno */
export function dangerStrip(u, m) {
  return `${icon('escudo')}<span><b>En peligro: ${PROVINCES[m.pid].name}</b><small>${holdText(m.hold)} de conservarla${u.dangers.length > 1 ? ` · y ${u.dangers.length - 1} más` : ''}</small></span><em>Defender</em>`;
}
/* La primera vez, el juego se detiene y lo explica */
export function dangerAlert(u, pid) {
  const { s, me } = u, m = M.menace(s, me, pid, u.orders), occ = s.provinces[pid].occupier === me, name = PROVINCES[pid].name;
  const items = [['Traer refuerzos', 'Mueve divisiones de otras provincias. Llegan antes del combate, y tu rival no los ve venir.'], ['Resistir a toda costa', `Defiende un ${B.stand * 100} % más, pero esas tropas no se mueven y, si pierden, no vuelven.`],
    ...(occ ? [] : [['Movilizar reservistas', `Hasta ${B.levy.max} divisiones al instante, al doble de precio. Los reclutas normales llegan después del combate.`]]), ['Pedir ayuda o negociar', 'Un aliado puede mandarte tropas, y tu aviación y tu flota pueden cubrirla. Una paz a tiempo también cuenta.']];
  return `<header style="--c:${COUNTRIES[m.foe].color}"><h2 id="alerta-t">${N(m.foe)} puede quitarte ${name}</h2><p>Tiene ${divs(m.troops)} al lado y tú ${m.own}. Si no haces nada, la conservas con un ${pc(m.hold)} de probabilidad.</p></header>
  <div class="txt"><h3>Cuatro formas de defender una provincia</h3><ul class="how">${items.map(([t, d]) => `<li><b>${t}</b><small>${d}</small></li>`).join('')}</ul></div>
  <footer>${btn('alertdef', `Defender ${name}`, { cls: 'main', data: { p: pid } })}${btn('alertok', 'Ahora no')}</footer>`.replace('Cuatro formas', occ ? 'Tres formas' : 'Cuatro formas');
}

function ownActions(u) {
  const { s, me, sel, orders } = u, v = s.provinces[sel], cap = M.budget(s, me, orders), occ = v.occupier === me;
  const try_ = o => M.checkOrder(s, me, o, orders);
  const rec = n => btn('order', `Reclutar ${n}`, { data: { o: enc({ t: 'reclutar', prov: sel, n }) }, off: try_({ t: 'reclutar', prov: sel, n }), sub: costText(M.orderCost(s, me, { t: 'reclutar', n })) });
  const sum = Object.values(u.draft.parts).reduce((a, n) => a + n, 0);
  const targets = M.NEIGHBORS[sel].filter(n => M.controller(s, n.id) !== me);
  const annexWhy = occ ? try_({ t: 'anexionar', prov: sel }) : null;
  return `<section>${occ ? `<h3>Ocupación</h3>${row('Guarnición necesaria', `${M.garrisonNeed(sel)} (tienes ${v.troops})`, v.troops < M.garrisonNeed(sel) ? 'bad' : '')}
    <div class="acts">${btn('order', 'Anexionar', { cls: 'main', data: { o: enc({ t: 'anexionar', prov: sel }) }, off: annexWhy, sub: `${M.annexCost(s, me, sel)} dinero · baja tu reputación` })}</div>`
    : `<div class="acts">${rec(1)}${rec(Math.max(2, Math.min(5, cap.cap)))}${btn('order', 'Fortificar', { data: { o: enc({ t: 'fortificar', prov: sel }) }, off: try_({ t: 'fortificar', prov: sel }), sub: costText(B.fort) })}</div>${M.menace(s, me, sel, orders) ? '<p class="note">Los reclutas y las obras quedan listos después de los combates de este turno.</p>' : ''}`}</section>
  <section><h3>Traer tropas aquí</h3>${composer(u, 'mover')}${sum ? `<div class="acts">${btn('commit', `Mover ${sum} ${sum === 1 ? 'división' : 'divisiones'}`, { cls: 'main', data: { kind: 'mover' } })}</div>` : ''}</section>
  ${targets.length ? `<section><h3>Provincias extranjeras vecinas</h3><div class="chips">${targets.map(n => `<button class="chip ${M.atWar(s, me, M.controller(s, n.id)) ? 'war' : ''}" data-act="sel" data-p="${n.id}">${flag(M.controller(s, n.id))}${PROVINCES[n.id].name} <b>${s.provinces[n.id].troops}</b></button>`).join('')}</div></section>` : ''}`;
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

function foreignActions(u, foe) {
  const { s, me, sel, orders } = u, src = u.sources('atacar'), ally = M.allied(s, me, foe), war = M.atWar(s, me, foe), declared = orders.some(o => o.t === 'guerra' && o.target === foe);
  const talk = `<section><div class="acts">${btn('talk', `Tratar con ${N(foe)}`, { data: { c: foe } })}</div></section>`, v = M.preview(s, me, orders), wings = reachArms(s, me, sel, orders);
  if (ally) return talk + cover(u, foe, wings);
  if (!src.length) return talk + strike(u, foe, v);
  const parts = Object.entries(u.draft.parts).filter(([, n]) => n > 0).map(([from, n]) => ({ from, n })), n = parts.reduce((a, p) => a + p.n, 0);
  const truce = !war && M.warCheck(s, me, foe), treaty = M.rel(s, me, foe).treaty;
  let fc = '';
  if (n) {
    const team = joinArms(orders, sel, u.draft.arms), f = M.odds(v, me, sel, joinParts(orders, sel, parts), team), sent = f.attack.troops, extra = sent - n, big = Math.max(f.attack.power, f.defense.power), sup = M.attackSupply;
    const why = [f.attack.factors.flanqueo > 1 && `flanqueo ×${nf(f.attack.factors.flanqueo, 2)}`, f.attack.factors.desembarco && 'desembarco penalizado', f.attack.factors.aislado && 'tropas aisladas de la capital', f.surprise && 'sorpresa: sin trincheras', f.sky.atk > 0 && `aire y mar +${nf(f.sky.atk, 1)}`, (team.air || team.navy) && !f.sky.atk && 'su aviación o su flota anula la tuya', v !== s && `${NATIONS[me].power.name} en marcha`, f.defense.factors.caracter > 1.05 && `${NATIONS[foe].good.name.toLowerCase()}: defiende ×${nf(f.defense.factors.caracter, 2)}`, f.defense.helpers.length && `apoyo de ${f.defense.helpers.map(N).join(', ')}`].filter(Boolean);
    const pct = pc(f.odds), them = N(foe), after = f.win ? M.aftermath(v, me, sel, joinParts(orders, sel, parts), team) : null;
    const risk = f.win
      ? f.need > f.max ? f.stands ? `Solo falla si ${them} resiste a toda costa.` : `${them} no tiene a su alcance tropas para impedirlo.` : `Falla si ${them} ${f.stands ? 'resiste a toda costa o ' : ''}lleva ahí ${divs(f.need)} o más este turno. Tiene ${f.max} a su alcance${f.first ? ' y es la frontera que más le aprietas' : ', pero otra frontera le urge más'}.`
      : f.away ? `Solo sale bien si ${them} manda su aviación o su flota a otra misión este turno${f.need > -s.provinces[sel].troops ? ` o retira de ahí ${divs(-f.need)}` : ''}.` : f.hopeless ? 'Ni vacía caería con esta fuerza.' : `Solo sale bien si ${them} retira de ahí ${divs(-f.need)} o más.`;
    fc = `<div class="fc ${tone(f.odds)}"><div class="pct"><b>${pct}</b><span>de éxito</span></div><p class="risk">${risk}</p>
      <div class="duel"><span>Ataque</span>${bar(100 * f.attack.power / big, 'atk')}<b>${nf(f.attack.power, 1)}</b><span>Defensa</span>${bar(100 * f.defense.power / big, 'def')}<b>${nf(f.defense.power, 1)}</b></div>
      <h4>${f.win ? `Si no mueve nada: victoria, quedan ${f.attackersLeft} de ${sent}` : `Si no mueve nada: derrota, vuelven ${f.attackersLeft} de ${sent}`}</h4>
      <p>${why.length ? (why.join(', ') + '. ').replace(/^./, x => x.toUpperCase()) : ''}${extra ? `Cuenta también ${divs(extra)} que ya ordenaste. ` : ''}No hay dados: el porcentaje mide si el rival refuerza a tiempo.</p>${after ? `<div class="after"><span>Conservarla el turno siguiente</span><b class="${grip(after.hold)}">${holdText(after.hold)}</b><p>${after.troops ? `Te quedarían ${divs(after.left)} ahí y ${N(after.foe)} tendría ${after.troops} al lado.` : 'No le quedarían tropas al lado para recuperarla.'}${after.hold < 1 && after.best > after.hold + 0.02 ? ` ${after.extra ? `Con ${after.extra} de refuerzo y resistiendo` : 'Resistiendo a toda costa'}: ${after.best >= 1 ? 'a salvo' : pc(after.best)}.` : ''}</p></div>` : ''}</div>
      <div class="acts">${btn('commit', war || declared ? 'Ordenar ataque' : treaty ? 'Traicionar y atacar' : 'Declarar la guerra y atacar', { cls: 'war', data: { kind: 'atacar' }, off: truce || null, sub: `${parts.reduce((a, p) => a + sup(p.n), 0)} recursos`, confirm: war || declared ? '' : treaty ? `¿Romper la ${TREATY[treaty]}? Confirmar, ${pct} de éxito` : `¿Guerra con ${them}? Confirmar, ${pct} de éxito` })}</div>`;
  }
  const boost = !orders.some(o => o.t === 'habilidad') && NATIONS[me].power.mods?.attack && !M.checkOrder(s, me, { t: 'habilidad' }, [...orders, { t: 'guerra', target: foe }]) ? btn('order', `Activar ${NATIONS[me].power.name}`, { data: { o: enc({ t: 'habilidad' }) }, sub: `${describe({ attack: NATIONS[me].power.mods.attack })[0].text}, desde este combate · ${costText(M.powerCost(me))}` }) : '';
  return `<section><h3>Atacar desde</h3>${composer(u, 'atacar')}${wings.length ? `<h4 class="sub">Con el apoyo de</h4>${arms(u, wings)}` : ''}${boost && n ? `<div class="acts">${boost}</div>` : ''}${fc}</section>${strike(u, foe, v)}${talk}`;
}
const arms = (u, wings) => `<div class="src">${wings.map(x => `<div><span>${ARM[x.arm].name}<small>${x.free} sin misión</small></span>${stepper(x.arm, u.draft.arms[x.arm] || 0, x.free)}</div>`).join('')}</div>`;
/* Bombardeo sin invasión: castiga después de los combates */
function strike(u, foe, v) {
  const { s, me, sel, orders } = u, n = M.idleArms(s, me, 'air', orders); if (!M.atWar(s, me, foe) || n < 1 || !M.armReach(s, me, 'air', sel)) return '';
  const o = { t: 'bombardeo', arm: 'air', to: sel, n }, k = M.bombardPower(v, me, sel, n);
  return `<section><h3>Bombardear</h3>${btn('order', `Mandar ${armText('air', n)}`, { data: { o: enc(o) }, off: M.checkOrder(s, me, o, orders), sub: k.hit ? `Destruye ${divs(k.kill)}${k.fort ? ', daña la fortificación' : ''} y frena su producción${k.lossA ? ` · pierdes ${k.lossA}` : ''}` : 'Su aviación los frenaría' })}<p class="note">No toma la provincia. Golpea después de los combates de este turno.</p></section>`;
}
/* En casa de un aliado: se le puede cubrir con aviones y barcos */
function cover(u, foe, wings) {
  const { s, me, sel, orders } = u; if (!wings.length || !M.enemies(s, foe).length) return '';
  return `<section><h3>Cubrir a tu aliado</h3><div class="acts">${wings.map(x => { const o = { t: 'apoyo', arm: x.arm, to: sel, n: x.free }; return btn('order', `Mandar ${armText(x.arm, x.free)}`, { data: { o: enc(o) }, off: M.checkOrder(s, me, o, orders), sub: 'Defienden esta provincia este turno' }); }).join('')}</div></section>`;
}

/* ───────── Mundo ───────── */
const relMark = (s, me, c) => { const r = M.rel(s, me, c); return r.war ? '<em class="war">Guerra</em>' : r.treaty ? `<em class="ok">${r.treaty === 'alianza' ? 'Aliado' : 'Pacto'}</em>` : ''; };
/* Lo que cada país ganó o perdió en el último turno */
const trend = (s, c) => { const a = s.scores[s.turn - 1]?.[c], b = s.scores[s.turn - 2]?.[c]; return a === undefined || b === undefined ? 0 : a - b; };
const move = d => (d ? `<small class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</small>` : '<small></small>');
/* Quién va ganando: siempre a la vista. Los cinco primeros y tú */
export function podium(u) {
  const { s, me } = u, table = M.ranking(s), goal = M.goalOf(s), mine = table.findIndex(r => r.c === me), show = table.slice(0, 5).map((r, i) => ({ ...r, i })); if (mine > 4) show.push({ ...table[mine], i: mine });
  return `<header><h2>Quién va ganando</h2><button data-act="open" data-view="mundo" data-k="tabla">Meta: ${goal} PH</button></header><div>${show.map(r => `<button data-act="country" data-c="${r.c}" class="${r.c === me ? 'me' : ''} ${r.i > (mine > 3 ? 2 : 3) && r.c !== me ? 'extra' : ''} ${r.ph >= goal ? 'top' : ''}"><span>${r.i + 1}</span>${flag(r.c)}<b>${r.c === me ? 'Tú' : N(r.c)}</b><u class="${r.c === me ? '' : M.atWar(s, me, r.c) ? 'war' : M.allied(s, me, r.c) ? 'ok' : ''}"></u><i class="track"><i style="width:${Math.min(100, 100 * r.ph / goal)}%"></i></i><strong>${r.ph}</strong>${move(trend(s, r.c))}</button>`).join('')}</div>`;
}
export function worldView(u) {
  return seg(u, 'mundo', [['tabla', 'Clasificación'], ['objetivos', 'Mis puntos']]) + (u.seg.mundo === 'tabla' ? standings(u) : objectives(u));
}
function standings(u) {
  const { s, me } = u, table = M.ranking(s), goal = M.goalOf(s), top = table[0], heat = M.pressure(s, top.c), falls = s.turn > B.fall.from;
  return `<section><h3>${top.c === me ? 'Vas en cabeza' : `${N(top.c)} va en cabeza`}: ${top.ph} de ${goal} PH</h3>${bar(100 * top.ph / goal, 'gold')}
    <p class="note">Gana quien llegue a ${goal} y los sostenga ${B.hold} turnos. No hay límite de turnos${falls ? ': la meta baja 1 punto cada turno' : `; desde el turno ${B.fall.from + 1} la meta empieza a bajar`}.</p>
    ${heat > 0.05 ? `<p class="lead1">${top.c === me ? `Ir primero tiene un precio: quien no es tu aliado confía en ti hasta ${nf(heat * B.pressure.trust)} puntos menos y se lo piensa menos antes de atacarte. Cuida tus alianzas.` : `Ir primero tiene un precio: quien no es su aliado confía hasta ${nf(heat * B.pressure.trust)} puntos menos en ese gobierno, y declararle la guerra mancha ${pc(heat)} menos.`}</p>` : ''}
  ${M.claimants(s).map(k => `<p class="offer"><b>${claimText(s, me, k)}.</b> ${k.c === me ? 'Todos miran tu frontera.' : `<button class="lnk" data-act="alert" data-c="${k.c}">Cómo frenarlo</button>`}</p>`).join('')}</section>
  <section><div class="rank wide">${table.map((r, i) => `<button data-act="country" data-c="${r.c}" class="${r.c === me ? 'me' : ''}"><span>${i + 1}</span>${flag(r.c)}<b>${N(r.c)}</b>${r.c === me ? '' : relMark(s, me, r.c)}${move(trend(s, r.c))}<i>${r.ph}</i></button>`).join('')}</div></section>`;
}
function objectives(u) {
  const { s, me } = u, sc = M.scoreOf(s, me), goal = M.goalOf(s), obj = sc.parts.filter(p => p.tier !== undefined), x = s.countries[me].secret, k = M.secretProgress(s, me);
  return `<section><h3>Tus puntos de hegemonía: ${sc.total} de ${goal}</h3>${bar(100 * sc.total / goal, 'gold')}<p class="note">Los puntos se ganan y se pierden. El objetivo secreto, una vez cumplido, es para siempre.</p>
  <div class="obj"><div class="sec"><b>Objetivo secreto</b><span class="pts">${x.done ? B.secret : 0} PH</span><small>${secretText(x)}</small><small>${k ? `Llevas <b>${nd(k[0])}</b> de ${nd(k[1])}. Vale ${B.secret} PH.` : `<b>Cumplido</b> en el turno ${x.done}.`}</small></div>
  ${obj.map(p => { const o = OBJECTIVE[p.k], d = B.objectives[p.k]; return `<div><b>${o.name}</b><span class="pts">${p.pts} PH</span><small>${o.does}</small><div class="tiers">${d.tiers.map((t, i) => `<i class="${p.tier > i ? 'on' : ''}"><b>${o.fmt(t)}</b> ${d.pts[i]} PH</i>`).join('')}</div><small>Ahora: <b>${o.fmt(p.v)}</b></small></div>`; }).join('')}
  ${Object.entries(M.leaders(s)).map(([k, l]) => `<div class="lead"><b>${OBJECTIVE['lider_' + k].name}</b><span class="pts">${B.leaders[k]} PH</span><small>${l.id ? `La tiene ${l.id === me ? 'tu país' : N(l.id)}` : 'Vacante por empate'}</small></div>`).join('')}
  ${sc.parts.filter(p => p.k === 'perdidas').map(p => `<div class="lead bad"><b>${OBJECTIVE.perdidas.name}</b><span class="pts">${nf(p.pts)} PH</span></div>`).join('')}</div></section>`;
}

/* ───────── Alerta de hegemonía ───────── */
const turnsLeft = (s, k) => Math.max(1, k.left);
const claimText = (s, me, k) => { const l = turnsLeft(s, k), when = l === 1 ? 'al terminar este turno' : `en ${l} turnos`; return k.c === me ? `Ganas ${when} si aguantas` : `${N(k.c)} gana ${when}`; };
/* Franja fija mientras alguien esté en la meta: manda el rival más cercano a ganar */
export function claimBanner(u) {
  const l = M.claimants(u.s), rivals = l.filter(k => k.c !== u.me), k = rivals[0] ?? l[0];
  if (!k || u.s.over) return null;
  return { c: k.c, mine: k.c === u.me, last: turnsLeft(u.s, k) === 1, html: `${icon(k.c === u.me ? 'estrella' : 'critica')}<b>${claimText(u.s, u.me, k)}</b>${l.length > 1 ? `<small>${l.length - 1 === 1 ? 'y otro más está en la meta' : `y ${l.length - 1} más están en la meta`}</small>` : ''}<span>${k.c === u.me ? 'Qué te sostiene' : 'Cómo frenarlo'}</span>` };
}
export function claimAlert(u, c) {
  const { s, me } = u, goal = M.goalOf(s), k = M.claimants(s).find(x => x.c === c), sc = M.scoreOf(s, c), mine = c === me, name = N(c), last = turnsLeft(s, k) === 1, over = sc.total - goal + 1;
  const src = sc.parts.filter(p => p.pts).sort((a, b) => b.pts - a.pts), pts = n => `${n} ${n === 1 ? 'punto' : 'puntos'}`;
  /* Lo que perdería al bajar un escalón en cada objetivo */
  const drop = p => (p.tier ? p.pts - (B.objectives[p.k].pts[p.tier - 2] ?? 0) : p.pts);
  return `<header style="--c:${COUNTRIES[c].color}"><h2 id="alerta-t">${mine ? (last ? 'Aguanta este turno y ganas' : `Llegaste a ${sc.total} puntos`) : last ? `Último turno para frenar a ${name}` : `${name} llegó a ${sc.total} puntos`}</h2>
    <p>${mine ? (last ? `Tienes ${pts(sc.total)}. Si terminas este turno con ${goal} o más, la partida es tuya.` : `Si terminas este turno y el siguiente con ${goal} o más, ganas la partida.`) : last ? `Tiene ${pts(sc.total)}. Si termina este turno con ${goal} o más, gana la partida.` : `Si termina este turno y el siguiente con ${goal} o más, gana la partida.`}</p></header>
  <div class="txt"><p>${mine ? `Te sobran ${pts(over - 1)} sobre la meta. Perder una provincia tuya cuesta ${B.lost.province}; la capital, ${B.lost.province + B.lost.capital}.` : `Hay que quitarle <b>${pts(over)}</b>. Ocuparle una provincia suya le resta ${B.lost.province}; la capital, ${B.lost.province + B.lost.capital}. Como va primero, declararle la guerra apenas mancha tu reputación, y puedes pedir a tus aliados que entren contigo.`}</p>
  <h3>${mine ? 'Lo que te sostiene' : 'De dónde salen sus puntos'}</h3>
  <ul>${src.map(p => `<li><b>${OBJECTIVE[p.k].name}</b><i class="${p.pts < 0 ? 'bad' : ''}">${nf(p.pts)}</i>${mine || p.pts < 0 ? '' : `<small>${STOP[p.k]}${drop(p) >= over ? ` <em>Basta con esto.</em>` : ''}</small>`}</li>`).join('')}</ul></div>
  <footer>${mine ? '' : btn('alertgo', `Ver ${name}`, { cls: 'main', data: { c } })}${btn('alertok', 'Entendido', { cls: mine ? 'main' : '' })}</footer>`;
}

/* ───────── Órdenes ───────── */
export const orderText = o => ({
  guerra: () => `Declarar la guerra a ${N(o.target)}`, romper: () => `Romper ${TREATY[o.kind]} con ${N(o.target)}`, invertir: () => `Invertir en ${AREA[o.area].name}`,
  reclutar: () => `Reclutar ${o.n} en ${PROVINCES[o.prov].name}`, fortificar: () => `Fortificar ${PROVINCES[o.prov].name}`, comprar: () => `Comprar ${o.n} recursos`, vender: () => `Vender ${o.n} recursos`,
  mover: () => `Mover ${o.n} de ${PROVINCES[o.from].name} a ${PROVINCES[o.to].name}`, atacar: () => `Atacar ${PROVINCES[o.to].name} con ${o.n} desde ${PROVINCES[o.from].name}`, anexionar: () => `Anexionar ${PROVINCES[o.prov].name}`,
  resistir: () => `Resistir a toda costa en ${PROVINCES[o.prov].name}`, equipar: () => `Encargar ${armText(o.arm, o.n)}`, apoyo: () => `${armText(o.arm, o.n)} en apoyo a ${PROVINCES[o.to].name}`, bombardeo: () => `Bombardear ${PROVINCES[o.to].name} con ${armText('air', o.n)}`,
  bloqueo: () => `Bloquear los puertos de ${N(o.target)}`, habilidad: () => `Usar la habilidad nacional${o.target ? ` sobre ${N(o.target)}` : ''}`, investigar: () => `Investigar ${TECHS[o.id].name}`, espiar: () => `${OP[o.op].name} en ${N(o.target)}`, negocio: () => 'Firmar un negocio', movilizar: () => `Movilizar ${divs(o.n)} de reserva en ${PROVINCES[o.prov].name}`
}[o.t]());
const ORDER_ICON = { guerra: 'ataque', atacar: 'ataque', mover: 'mover', reclutar: 'tropas', fortificar: 'escudo', invertir: 'gobierno', comprar: 'comercio', vender: 'comercio', romper: 'tratado', anexionar: 'meta', resistir: 'escudo', movilizar: 'tropas', equipar: 'industria', apoyo: 'aire', bombardeo: 'aire', bloqueo: 'mar', habilidad: 'estrella', investigar: 'ciencia', espiar: 'int', negocio: 'negocio' };
export function ordersView(u) {
  const { s, me, orders } = u, v = M.preview(s, me, orders), WAR = new Set(['guerra', 'atacar', 'bombardeo', 'bloqueo']);
  const text = o => (o.t === 'habilidad' ? `${NATIONS[me].power.name}${o.target ? `: ${N(o.target)}` : ''}` : o.t === 'negocio' ? DEAL[o.id].name(M.dealOffers(s, me).find(x => x.id === o.id)) : orderText(o));
  if (!orders.length) return `<div class="empty">${icon('ordenes')}<h2>Sin órdenes todavía</h2><p>Lo que decidas en este turno aparecerá aquí. Puedes cancelarlo hasta que termine.</p></div>`;
  return `<section><h3>Se ejecutarán al terminar el turno</h3><div class="ords">${orders.map((o, i) => { const k = [o.t === 'atacar' && `${pc(M.odds(v, me, o.to, joinParts(orders, o.to), joinArms(orders, o.to)).odds)} de éxito`, costText(M.orderCost(s, me, o) || {})].filter(Boolean).join(' · '); return `<div class="${WAR.has(o.t) ? 'war' : ''}">${icon(o.t === 'apoyo' && o.arm === 'navy' ? 'mar' : ORDER_ICON[o.t])}<span>${text(o)}${k ? `<small>${k}</small>` : ''}</span><button data-act="cancel" data-i="${i}" aria-label="Cancelar: ${text(o)}">${icon('cerrar')}</button></div>`; }).join('')}</div><p class="note">Todos los países actúan a la vez. Primero las habilidades y los refuerzos, luego los combates, y al final bombardeos, bloqueos y espías.</p></section>`;
}

/* ───────── Avisos ───────── */
const ALWAYS = new Set(['guerra', 'traicion', 'colapso', 'renacer', 'paz', 'anexion', 'aspirante', 'aspirante_cae', 'final', 'sublevacion', 'inicio', 'secreto', 'meta_baja']);
export function relevant(s, me, e) {
  if (e.to && !e.to.includes(me)) return false;
  if (e.who?.includes(me) || ALWAYS.has(e.kind)) return true;
  if (e.kind === 'avance' || e.kind === 'favor') return false;
  const close = c => M.TOUCH[me].includes(c) || M.allied(s, me, c) || M.atWar(s, me, c);
  if (e.kind === 'batalla') return e.win && e.who.some(close);
  return e.imp >= 2 && e.who?.some(close) && !(e.kind === 'tratado' && e.treaty === 'comercio');
}
const IMP = ['', 'Baja', 'Media', 'Alta'];
export function newsView(u) {
  const { s, me } = u, last = s.over ? s.turn : s.turn - 1;
  const list = s.log.filter(e => (u.allNews ? !e.to || e.to.includes(me) : relevant(s, me, e))).slice(-140).reverse();
  let turn = null, out = '';
  const tip = u.tips && !s.over && TIPS[s.turn - 1];
  out += dangerCard(u);
  if (tip) out += `<article class="tip"><h4>${tip.title}</h4><p>${tip.body}</p><div class="na"><button data-act="open" data-view="${tip.go}" data-k="${tip.k || ''}">Abrir</button><button data-act="notips">No más consejos</button></div></article>`;
  /* Lo que espera respuesta va siempre primero */
  const open = e => (e.kind === 'oferta' ? s.proposals.some(p => p.id === e.proposal) : e.kind === 'llamada' && s.calls.some(k => k.to === me && k.by === e.by && k.against === e.against) && !u.orders.some(o => o.t === 'guerra' && o.target === e.against));
  const waiting = s.over ? [] : list.filter(open);
  if (waiting.length) out += `<h3>Esperan tu respuesta</h3>${waiting.map(e => article(u, e, true)).join('')}`;
  for (const e of list) {
    if (waiting.includes(e)) continue;
    if (e.turn !== turn) { turn = e.turn; out += `<h3>${turn === s.turn && !s.over ? 'Este turno' : turn === last ? `Turno ${turn}, recién resuelto` : `Turno ${turn}`}</h3>`; }
    out += article(u, e, false);
  }
  return out || '<p class="note">Todavía no ha pasado nada. Disfrútalo.</p>';
}

const who0 = e => e.who?.[0];
function article(u, e, pending) {
  const { s, me } = u, h = headline(e, me), acts = [], see = [];
  if (pending && e.kind === 'oferta') acts.push(`<button class="yes" data-act="answer" data-id="${e.proposal}" data-yes="1">Aceptar</button><button data-act="answer" data-id="${e.proposal}">Rechazar</button>`);
  if (pending && e.kind === 'llamada') acts.push(`<button class="yes" data-act="order" data-o="${enc({ t: 'guerra', target: e.against })}">Acudir: guerra a ${N(e.against)}</button>`);
  if (e.kind === 'cobro' || e.kind === 'negocio') see.push('<button data-act="open" data-view="gobierno" data-k="dinero">Ver negocios</button>');
  if (e.kind === 'secreto' && who0(e) === me) see.push('<button data-act="open" data-view="mundo" data-k="objetivos">Ver mis puntos</button>');
  const who = [...new Set(e.who ?? [])], other = who.find(c => c !== me && s.countries[c].alive);
  if (see.length) ; else if (e.prov) see.push(`<button data-act="sel" data-p="${e.prov}">${e.kind === 'resistencia' && M.controller(s, e.prov) === me ? 'Reforzar' : e.kind === 'batalla' && e.win && e.defender === me && M.atWar(s, me, M.controller(s, e.prov)) ? 'Contraatacar' : 'Ver en el mapa'}</button>`);
  else if (other) see.push(`<button data-act="country" data-c="${other}">Ver país</button>`);
  return `<article class="${e.cat}">${icon(e.cat)}<div><h4>${h.title}</h4><p>${h.body}</p><div class="na">${acts.join('')}</div><div class="nm">${who.slice(0, 3).map(flag).join('')}<span>Importancia ${IMP[e.imp].toLowerCase()}</span>${see.join('')}</div></div></article>`;
}

/* ───────── Ficha de elección de país ───────── */
export function pickCard(s, c) {
  const k = COUNTRIES[c], r = M.economyReport(s, c), max = f => Math.max(...COUNTRY_LIST.map(x => f(x.id)));
  const meter = (n, v, m, t) => `<div class="mt"><span>${n}</span>${bar(100 * v / m, 'ink')}<b>${t}</b></div>`;
  const touch = M.TOUCH[c].length, sea = M.HOME[c].some(p => M.NEIGHBORS[p].some(n => n.sea));
  const keys = M.HOME[c].filter(p => KEYS[p]).map(p => KEYS[p]);
  const n = NATIONS[c], fx = m => describe(m).map(x => x.text).join(', ');
  return `<h2>${flag(c)}${k.name}</h2><p class="motto">«${k.motto}»</p><p class="blurb">${k.blurb}</p>
  <div class="kit"><p><b>${n.spec}</b></p><p class="ok"><b>${n.good.name}:</b> ${fx(n.good.mods)}</p><p class="bad"><b>${n.bad.name}:</b> ${fx(n.bad.mods)}</p><p class="ab"><b>Habilidad, ${n.power.name}:</b> ${powerText(c)}</p></div>
  ${meter('Ingresos', r.gross, max(x => M.economyReport(s, x).gross), nf(r.gross))}${meter('Ejército', M.mightOf(s, c), max(x => M.mightOf(s, x)), nf(M.mightOf(s, c)))}${meter('Provincias', M.HOME[c].length, 14, M.HOME[c].length)}
  <div class="devs">${B.areas.map(a => `<div>${icon(a)}<span>${AREA[a].name}</span>${pips(k.dev[a], B.maxLevel)}</div>`).join('')}</div>
  <p class="note">${touch} ${touch === 1 ? 'país' : 'países'} al alcance · ${sea ? 'con rutas marítimas' : 'sin salida al mar'}${keys.length ? ` · guarda la llave «${keys.join('», «')}»` : ''}</p>`;
}
