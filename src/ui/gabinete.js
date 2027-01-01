/* Gabinete: la mesa donde se juega el turno. Asuntos que esperan respuesta, consejos, órdenes dadas y titulares. */
import { B, DIFFICULTIES } from '../datos/balance.js';
import { NATIONS } from '../datos/naciones.js';
import { PROVINCES } from '../datos/provincias.js';
import { TECHS, TECH_LIST } from '../datos/tecnologias.js';
import { N, AREA, DEAL, MOTION, OP, TIPS, TREATY, WORK, armText, describe, headline, powerText } from '../datos/textos.js';
import * as M from '../motor/index.js';
import { pending } from '../ia/asesor.js';
import { btn, coins, costText, divs, enc, flag, icon, low, nd, pc, sd, seg } from './piezas.js';
import { offer } from './tratos.js';
import { summitCard } from './presion.js';
import { holdText, joinArms, joinParts } from './provincia.js';
import { claimText, nearMatter } from './hegemonia.js';
import { MERC_IDS, MERCS, mercName } from '../datos/mercenarios.js';

/* ───────── Asuntos ─────────  del más al menos urgente. go = lo que hace el botón de «siguiente asunto» */
export function matters(u) {
  return (u.memo.asuntos ??= (() => {
    const { s, me, orders } = u, out = [], add = x => out.push(x); if (s.over || !s.countries[me].alive) return out;
    const ordered = t => orders.some(o => o.t === t);
    for (const k of M.claimants(s).filter(k => k.c !== me)) add({ k: 'meta', hot: true, flag: k.c, title: claimText(s, me, k), body: 'Tiene los puntos que necesita. Solo le falta sostenerlos.', acts: btn('alert', 'Cómo frenarlo', { cls: 'main', data: { c: k.c } }), go: { act: 'alert', c: k.c } });
    for (const m of u.dangers) {
      const best = M.defenseOptions(s, me, m.pid, orders).filter(o => !o.off && !['replegar', 'air', 'navy'].includes(o.k)).sort((a, b) => b.hold - a.hold)[0], name = { reforzar: o => `Traer ${divs(o.n)}`, movilizar: o => `Movilizar ${divs(o.n)}`, resistir: () => 'Resistir a toda costa' };
      add({ k: 'peligro', hot: true, flag: m.foe, title: `Puedes perder ${PROVINCES[m.pid].name}`, tag: holdText(m.hold), body: `${N(m.foe)} tiene ${divs(m.troops)} al lado y tú ${m.own}.`, acts: `${best && best.hold > m.hold + 0.02 ? btn('defend', name[best.k](best), { cls: 'main', data: { k: best.k, p: m.pid }, sub: best.hold >= 1 ? 'Quedaría a salvo' : `Subiría a ${holdText(best.hold)}` }) : ''}${btn('sel', 'Ver opciones', { data: { p: m.pid } })}`, go: { act: 'sel', p: m.pid } });
    }
    const near = nearMatter(u); if (near) add({ k: 'meta', ...near, acts: btn('open', 'Mis puntos', { data: { view: 'hegemonia', k: 'puntos' } }) + (near.who ? btn('talk', `Hablar con ${N(near.who)}`, { cls: 'main', data: { c: near.who } }) : ''), go: { act: 'open', view: 'gabinete', k: 'asuntos' } });
    for (const p of s.proposals.filter(p => p.to === me).sort((a, b) => (b.kind === 'ultimatum') - (a.kind === 'ultimatum') || !!s.countries[b.from].human - !!s.countries[a.from].human)) { const o = offer(u, p); add({ k: 'oferta', p, flag: p.from, ...o }); }
    const war = (x, label, o = { t: 'guerra', target: x }) => btn('order', label, { cls: 'war', data: { o: enc(o) }, off: M.checkOrder(s, me, o, orders), confirm: '¿Entrar en guerra? Confirmar' }) + btn('talk', `Ver ${N(x)}`, { data: { c: x } }), set = x => orders.some(o => o.t === 'guerra' && o.target === x), by = n => (n <= s.turn ? 'este turno' : `antes de que acabe el turno ${n}`);
    for (const t of s.threats) if (t.from === me && !set(t.to)) add({ k: 'amenaza', flag: t.to, title: `${N(t.to)} no cedió a tu ultimátum`, body: `Declárale la guerra ${by(t.until)} o pierdes ${B.ultimatum.reputation} de reputación y ${B.ultimatum.standing} de influencia.`, acts: war(t.to, 'Cumplir la amenaza') });
      else if (t.to === me) add({ k: 'amenaza', flag: t.from, title: `${N(t.from)} puede atacarte`, body: `Te negaste a su ultimátum. Tiene que atacar ${by(t.until)} o quedará como fanfarrón.`, acts: btn('tab', 'Revisar la defensa', { cls: 'main', data: { tab: 'defensa' } }) + btn('talk', `Ver ${N(t.from)}`, { data: { c: t.from } }) });
    for (const p of M.plotsOf(s, me)) if (!set(p.target) && !M.atWar(s, me, p.target)) { const x = M.partner(p, me); add({ k: 'complot', flag: x, title: `Acuerdo secreto contra ${N(p.target)}`, body: `${N(x)} espera que ataques ${by(p.until)}. Si va y tú no, la confianza se hunde.`, acts: war(p.target, `Guerra a ${N(p.target)}`) }); }
    if (s.summit && !ordered('votar')) add({ k: 'cumbre', icon: 'mundo', title: `Cumbre: ${low(MOTION[s.summit.motion].name(s.summit.target))}`, card: summitCard(u), body: '', acts: '', go: { act: 'open', view: 'gabinete', k: 'asuntos' } });
    for (const l of M.debtsOf(s, me)) if (l.due <= s.turn + 1) { const b = M.budget(s, me, orders), ok = b.money >= l.pay; add({ k: 'deuda', flag: l.from, title: `Le debes ${l.pay} de dinero a ${N(l.from)}`, body: `Se cobra al terminar ${l.due <= s.turn ? 'este turno' : 'el turno que viene'}. ${ok ? 'Te alcanza con lo que hay en caja.' : `En caja quedan ${nd(b.money)}: si no llega, pierdes ${B.loan.reputation} de reputación.`}`, acts: btn('tab', 'Ver Hacienda', { data: { tab: 'hacienda' } }) }); }
    for (const k of s.calls.filter(k => k.to === me && !orders.some(o => o.t === 'guerra' && o.target === k.against))) { const o = { t: 'guerra', target: k.against }; add({ k: 'llamada', flag: k.by, title: `${N(k.by)} pide que entres en su guerra`, body: `${k.pledged ? 'Se lo prometiste' : 'Es tu aliado'}: contra ${N(k.against)}, antes de que acabe el turno ${k.until}.`, acts: btn('order', `Guerra a ${N(k.against)}`, { cls: 'war', data: { o: enc(o) }, off: M.checkOrder(s, me, o, orders), confirm: '¿Entrar en guerra? Confirmar' }) + btn('talk', `Ver ${N(k.against)}`, { data: { c: k.against } }) }); }
    /* Guerra recién empezada y dinero para un mercenario: se avisa una vez */
    for (const x of M.enemies(s, me)) { const w = M.rel(s, me, x).war, n = w.since >= s.turn - 1 && !M.contract(s, me, x) ? MERC_IDS.filter(id => !M.checkOrder(s, me, { t: 'contratar', id, target: x }, orders)).length : 0; if (n) add({ k: 'mercenario', flag: x, title: `Mercenarios para la guerra con ${N(x)}`, body: `${n === 1 ? 'Hay uno que puedes' : `Hay ${n} que puedes`} pagar. Solo cabe uno por guerra.`, acts: btn('open', 'Ver mercenarios', { cls: 'main', data: { view: 'defensa', k: 'mercenarios', c: x } }), go: { act: 'open', view: 'defensa', k: 'mercenarios', c: x } }); }
    if (DIFFICULTIES[s.config.difficulty].advice) return out;
    /* Sin gabinete que aconseje, al menos se recuerda lo que está parado */
    for (const p of M.controlled(s, me)) if (s.provinces[p].occupier === me && !M.checkOrder(s, me, { t: 'anexionar', prov: p }, orders)) add({ k: 'anexar', icon: 'meta', title: `Ya puedes anexionar ${PROVINCES[p].name}`, body: 'Pasaría a rendir el 80 % y dejaría de costarte dinero.', acts: btn('order', 'Anexionar', { cls: 'main', data: { o: enc({ t: 'anexionar', prov: p }) }, sub: `${M.annexCost(s, me, p)} dinero` }) });
    if (!s.countries[me].study && !ordered('investigar') && TECH_LIST.some(t => !M.checkOrder(s, me, { t: 'investigar', id: t.id }, orders))) add({ k: 'ciencia', icon: 'ciencia', title: 'Nadie está investigando', body: 'Los laboratorios juegan al dominó.', acts: btn('tab', 'Elegir proyecto', { cls: 'main', data: { tab: 'desarrollo' } }) });
    const n = ordered('negocio') ? 0 : M.dealOffers(s, me).filter(d => !M.checkOrder(s, me, { t: 'negocio', id: d.id }, orders)).length; if (n) add({ k: 'negocio', icon: 'negocio', title: n === 1 ? 'Hay un negocio sobre la mesa' : `Hay ${n} negocios sobre la mesa`, body: 'Solo puedes firmar uno, y mañana habrá otros.', acts: btn('tab', 'Ver negocios', { cls: 'main', data: { tab: 'hacienda' } }) });
    return out;
  })());
}
/* Consejos que aún se pueden aplicar con lo que ya está ordenado */
export const advice = u => (u.memo.consejos ??= u.tips?.length ? pending(u.s, u.me, u.tips, u.orders) : []);
function tipText(u, t) {
  const { s, me } = u, o = t.orders[0], P = id => PROVINCES[id].name, sum = t.orders.reduce((a, x) => a + (x.n || 0), 0);
  switch (t.k) {
    case 'anexionar': return ['meta', `Anexionar ${P(o.prov)}`, 'Dejará de costarte dinero y rendirá más del doble.'];
    case 'atacar': return ['ataque', `Atacar ${P(t.prov)}`, `${pc(t.odds)} de éxito contra ${N(t.foe)}.`];
    case 'construir': { const g = M.workGain(s, me, o.prov, o.work); return [{ ext: 'extraer', fab: 'fabrica', pol: 'poligono' }[o.work], `${WORK[o.work].of(o.prov)} en ${P(o.prov)}`, `${o.work === 'ext' ? `${sd(g.res)} recursos` : o.work === 'fab' ? `${sd(g.money)} dinero` : `${sd(g.cap)} industria`} cada turno.`]; }
    case 'investigar': return ['ciencia', `Investigar ${TECHS[o.id].name}`, describe(TECHS[o.id].mods).map(x => x.text).join(', ') + '.'];
    case 'negocio': { const d = M.dealOffers(s, me).find(x => x.id === o.id); return ['negocio', DEAL[o.id].name(d), DEAL[o.id].does(d)]; }
    case 'invertir': return [o.area, `Invertir en ${AREA[o.area].name}`, AREA[o.area].does + '.'];
    case 'habilidad': return ['estrella', `Usar ${NATIONS[me].power.name}`, powerText(me)];
    case 'reclutar': return ['tropas', `Reclutar ${divs(sum)}`, `En ${t.orders.map(x => P(x.prov)).join(' y ')}: tu ejército se queda corto.`];
    case 'mover': return ['mover', `Recolocar ${divs(sum)}`, 'De donde sobran a donde hacen falta.'];
    case 'comprar': return ['comercio', `Comprar ${o.n} recursos`, 'Para no quedarse a medias.'];
    default: return ['comercio', `Vender ${o.n} recursos`, 'Sobran, y ocupan sitio.'];
  }
}
const total = (u, t) => t.orders.map(o => M.orderCost(u.s, u.me, o) || {}).reduce((a, k) => ({ money: a.money + Math.max(0, k.money || 0), res: a.res + Math.max(0, k.res || 0), cap: a.cap + (k.cap || 0) }), { money: 0, res: 0, cap: 0 });

export function cabinetTitle(u) { const n = matters(u).length; return { title: 'Gabinete', sub: `Turno ${u.s.turn}: ${n === 0 ? 'nada urgente sobre la mesa' : n === 1 ? 'un asunto por resolver' : `${n} asuntos por resolver`}` }; }
export function cabinetView(u) {
  const wait = matters(u).length + advice(u).length, view = u.seg.gabinete;
  return seg(u, 'gabinete', [['asuntos', 'Asuntos', wait], ['ordenes', 'Órdenes', u.orders.length], ['titulares', 'Titulares']]) + { asuntos: agenda, ordenes: ordersView, titulares: newsView }[view](u);
}
function agenda(u) {
  const { s, me } = u, all = matters(u), brief = m => ['comercio', 'pacto', 'alianza'].includes(m.p?.kind), list = all.filter(m => !brief(m)), offers = all.filter(brief).sort((a, b) => !!a.off - !!b.off || !!s.countries[b.p.from].human - !!s.countries[a.p.from].human), tips = advice(u), lesson = u.lessons && !s.over && TIPS[s.turn - 1], coach = DIFFICULTIES[s.config.difficulty].advice;
  const card = m => m.card ? `<article class="matter wide" data-k="${m.k}">${icon(m.icon)}<h4>Cumbre continental</h4>${m.card}</article>` : `<article class="matter ${m.hot ? 'hot' : ''}" data-k="${m.k}">${m.flag ? flag(m.flag, 'l') : icon(m.icon)}<div><h4>${m.title}${m.tag ? `<em>${m.tag}</em>` : ''}</h4><p>${m.body}</p></div><div class="acts">${m.acts}</div></article>`;
  const tip = t => { const [i, h, why] = tipText(u, t); return `<li>${icon(i)}<span><b>${h}</b><small>${why}</small>${coins(total(u, t))}</span>${btn('tip', 'Hacerlo', { data: { i: u.tips.indexOf(t) } })}</li>`; };
  /* Tratados que ofrecen otros: una línea por propuesta, porque a veces llegan muchas a la vez */
  const gist = { comercio: c => `Tratado comercial: ${sd(M.tradeValue(s, me, c))} de dinero por turno`, pacto: () => 'Pacto de no agresión', alianza: () => 'Alianza: defensa mutua' }, open = u.folds.has('ofertas'), cut = open || offers.length < 6 ? 99 : 4;
  const offer = ({ p, off }) => `<li>${flag(p.from, 'l')}<button class="to" data-act="talk" data-c="${p.from}"><b>${N(p.from)}</b><small>${off || gist[p.kind](p.from)}</small></button><button class="b" data-act="answer" data-id="${p.id}" data-yes="1" ${off ? 'disabled' : ''}><span>Aceptar</span></button><button class="no" data-act="answer" data-id="${p.id}" aria-label="Rechazar a ${N(p.from)}">${icon('cerrar')}</button></li>`;
  return `${lesson ? `<section class="lesson"><h3>${lesson.title}</h3><p>${lesson.body}</p><div class="acts">${btn('open', 'Llévame', { cls: 'main', data: { view: lesson.go, k: lesson.k || '' } })}${btn('notips', 'No más lecciones')}</div></section>` : ''}
  ${list.length ? `<section><h3>Esperan tu decisión</h3>${list.map(card).join('')}</section>` : ''}
  ${tips.length ? `<section><h3>Tus ministros aconsejan</h3><ul class="tips">${tips.map(tip).join('')}</ul>${tips.length > 1 ? btn('alltips', 'Hacer todo lo que aconsejan', { cls: 'main', sub: 'Podrás cancelar lo que no te convenza en Órdenes' }) : ''}</section>` : ''}
  ${offers.length ? `<section><h3>Te proponen <em>${offers.length === 1 ? '1 tratado' : `${offers.length} tratados`}</em></h3><ul class="offers">${offers.slice(0, cut).map(offer).join('')}</ul>${offers.length > cut ? `<div class="fold"><button data-act="fold" data-k="ofertas">Ver ${offers.length - cut} más</button></div>` : ''}</section>` : ''}
  ${!list.length && !offers.length && !tips.length ? `<section class="empty">${icon('ordenes')}<h2>Mesa despejada</h2><p>${u.orders.length ? 'Ya diste tus órdenes. Termina el turno cuando quieras.' : coach ? 'Tus ministros no tienen nada más que proponer. Abre un ministerio o toca el mapa.' : 'No hay nada pendiente. Abre un ministerio o toca el mapa.'}</p></section>` : ''}`;
}

/* ───────── Órdenes ───────── */
export const orderText = o => ({
  guerra: () => `Declarar la guerra a ${N(o.target)}`, romper: () => `Romper ${TREATY[o.kind]} con ${N(o.target)}`, invertir: () => `Invertir en ${AREA[o.area].name}`,
  reclutar: () => `Reclutar ${o.n} en ${PROVINCES[o.prov].name}`, fortificar: () => `Fortificar ${PROVINCES[o.prov].name}`, comprar: () => `Comprar ${o.n} recursos`, vender: () => `Vender ${o.n} recursos`,
  mover: () => `Mover ${o.n} de ${PROVINCES[o.from].name} a ${PROVINCES[o.to].name}`, atacar: () => `Atacar ${PROVINCES[o.to].name} con ${o.n} desde ${PROVINCES[o.from].name}`, anexionar: () => `Anexionar ${PROVINCES[o.prov].name}`,
  resistir: () => `Resistir a toda costa en ${PROVINCES[o.prov].name}`, equipar: () => `Encargar ${armText(o.arm, o.n)}`, apoyo: () => `${armText(o.arm, o.n)} en apoyo a ${PROVINCES[o.to].name}`, bombardeo: () => `Bombardear ${PROVINCES[o.to].name} con ${armText('air', o.n)}`,
  bloqueo: () => `Bloquear los puertos de ${N(o.target)}`, habilidad: () => `Usar la habilidad nacional${o.target ? ` sobre ${N(o.target)}` : ''}`, investigar: () => `Investigar ${TECHS[o.id].name}`, espiar: () => `${OP[o.op].name} en ${N(o.target)}`, negocio: () => 'Firmar un negocio', movilizar: () => `Movilizar ${divs(o.n)} de reserva en ${PROVINCES[o.prov].name}`,
  construir: () => `${WORK[o.work].of(o.prov)} en ${PROVINCES[o.prov].name}`, sancionar: () => `Sancionar a ${N(o.target)}`, levantar: () => `Levantar las sanciones a ${N(o.target)}`, salir: () => 'Salir de la coalición',
  contratar: () => `Contratar a ${MERCS[o.id].name} contra ${N(o.target)}`, votar: () => `Votar ${o.v > 0 ? 'a favor' : 'en contra'} en la cumbre${o.push ? ', presionando' : ''}`
}[o.t]());
const ORDER_ICON = { guerra: 'ataque', atacar: 'ataque', mover: 'mover', reclutar: 'tropas', fortificar: 'escudo', invertir: 'gobierno', comprar: 'comercio', vender: 'comercio', romper: 'tratado', anexionar: 'meta', resistir: 'escudo', movilizar: 'tropas', equipar: 'industria', apoyo: 'aire', bombardeo: 'aire', bloqueo: 'mar', habilidad: 'estrella', investigar: 'ciencia', espiar: 'int', negocio: 'negocio', sancionar: 'comercio', levantar: 'comercio', salir: 'alianza', votar: 'mundo' };
function ordersView(u) {
  const { s, me, orders } = u, v = M.preview(s, me, orders), WAR = new Set(['guerra', 'atacar', 'bombardeo', 'bloqueo']);
  const text = o => (o.t === 'habilidad' ? `${NATIONS[me].power.name}${o.target ? `: ${N(o.target)}` : ''}` : o.t === 'negocio' ? DEAL[o.id].name(M.dealOffers(s, me).find(x => x.id === o.id)) : orderText(o));
  const pic = o => icon(o.t === 'contratar' ? 'm_' + o.id : o.t === 'apoyo' && o.arm === 'navy' ? 'mar' : o.t === 'construir' ? { ext: 'extraer', fab: 'fabrica', pol: 'poligono' }[o.work] : ORDER_ICON[o.t]);
  if (!orders.length) return `<section class="empty">${icon('ordenes')}<h2>Sin órdenes todavía</h2><p>Lo que decidas en este turno aparecerá aquí. Puedes cancelarlo hasta que termine.</p></section>`;
  return `<section><h3>Se ejecutarán al terminar el turno</h3><div class="ords">${orders.map((o, i) => { const k = [o.t === 'atacar' && `${pc(M.odds(v, me, o.to, joinParts(orders, o.to), joinArms(orders, o.to)).odds)} de éxito`, costText(M.orderCost(s, me, o) || {})].filter(Boolean).join(' · '); return `<div class="${WAR.has(o.t) ? 'war' : ''}">${pic(o)}<span>${text(o)}${k ? `<small>${k}</small>` : ''}</span><button data-act="cancel" data-i="${i}" aria-label="Cancelar: ${text(o)}">${icon('cerrar')}</button></div>`; }).join('')}</div><p class="note">Todos los países actúan a la vez. Primero los mercenarios, las habilidades y los refuerzos, luego los combates, y al final las obras, los bombardeos y los espías.</p></section>`;
}

/* ───────── Titulares ───────── */
const ALWAYS = new Set(['guerra', 'traicion', 'colapso', 'rendicion', 'renacer', 'sigue', 'paz', 'anexion', 'aspirante', 'aspirante_cae', 'final', 'sublevacion', 'inicio', 'secreto', 'meta_baja', 'cumbre', 'coalicion']), OWN = new Set(['avance', 'favor', 'sancion', 'levanta', 'adhesion', 'prestamo', 'ayuda']);
export function relevant(s, me, e) {
  if (e.to && !e.to.includes(me)) return false;
  if (e.who?.includes(me) || ALWAYS.has(e.kind)) return true;
  if (OWN.has(e.kind)) return false;
  const close = c => M.TOUCH[me].includes(c) || M.allied(s, me, c) || M.atWar(s, me, c);
  if (e.kind === 'batalla') return e.win && e.who.some(close);
  return e.imp >= 2 && e.who?.some(close) && !(e.kind === 'tratado' && e.treaty === 'comercio');
}
function newsView(u) {
  const { s, me } = u, last = s.over ? s.turn : s.turn - 1, list = s.log.filter(e => !['oferta', 'llamada', 'convocatoria'].includes(e.kind) && (u.allNews ? !e.to || e.to.includes(me) : relevant(s, me, e))).slice(-120).reverse();
  let turn = null, out = '';
  for (const e of list) { if (e.turn !== turn) { turn = e.turn; out += `${out ? '</section>' : ''}<section class="press"><h3>${turn === s.turn && !s.over ? 'Este turno' : turn === last ? `Turno ${turn}, recién resuelto` : `Turno ${turn}`}</h3>`; } out += article(u, e); }
  return `<section class="which">${btn('allnews', u.allNews ? 'Ver solo lo que te afecta' : 'Ver todo el continente')}</section>${out ? out + '</section>' : '<section><p class="note">Todavía no ha pasado nada. Disfrútalo.</p></section>'}`;
}
function article(u, e) {
  const { s, me } = u, h = headline(e, me), who = [...new Set(e.who ?? [])], other = who.find(c => c !== me && s.countries[c].alive); let see = '';
  if (e.kind === 'cobro' || e.kind === 'negocio') see = '<button data-act="tab" data-tab="hacienda">Ver negocios</button>';
  else if (e.kind === 'secreto' && who[0] === me) see = '<button data-act="open" data-view="hegemonia" data-k="puntos">Ver mis puntos</button>';
  else if (e.kind === 'contrato' && who[0] === me) see = `<button data-act="open" data-view="defensa" data-k="mercenarios" data-c="${who[1]}">Ver a ${mercName(e.merc)}</button>`;
  else if (e.prov) see = `<button data-act="sel" data-p="${e.prov}">${e.kind === 'resistencia' && M.controller(s, e.prov) === me ? 'Reforzar' : e.kind === 'batalla' && e.win && e.defender === me && M.atWar(s, me, M.controller(s, e.prov)) ? 'Contraatacar' : 'Ver en el mapa'}</button>`;
  else if (other) see = `<button data-act="country" data-c="${other}">Ver ${N(other)}</button>`;
  return `<article class="${e.imp > 2 ? 'big' : ''}"><span class="fls">${who.slice(0, 2).map(c => flag(c)).join('') || icon(e.cat)}</span><div><h4>${h.title}</h4><p>${h.body}</p>${see}</div></article>`;
}
