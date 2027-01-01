/* Pruebas en un navegador real sobre jugar.html (npm run construir antes).
   1) Los 8 pasos obligatorios del control territorial, hechos con toques sobre la interfaz.
   2) Partidas completas en escritorio y en móvil, tocando botones hasta la pantalla final. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL_ = new URL('../jugar.html', import.meta.url).href, OUT = process.env.CAPTURAS;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(), only = process.argv[2], pages = [];

async function open(w, h, mobile = false, calm = false, url = URL_) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, reducedMotion: calm ? 'reduce' : 'no-preference', deviceScaleFactor: OUT ? 2 : 1 }), p = await ctx.newPage(); p.errs = []; pages.push(p);
  p.on('pageerror', e => p.errs.push(e.stack.split('\n').slice(0, 5).join('\n'))); p.on('console', m => m.type() === 'error' && p.errs.push(m.text()));
  await p.goto(url); await p.waitForFunction(() => window.HEGEMONIA); return p;
}
const shot = (p, n) => OUT && p.screenshot({ path: `${OUT}/${n}.png` });
const state = (p, f, a) => p.evaluate(`(${f})(window.HEGEMONIA, ${JSON.stringify(a ?? null)})`);
async function tapProvince(p, id) {                       // toque real sobre el lienzo
  await state(p, (H, id) => H.map.focus([id, ...H.M.NEIGHBORS[id].filter(n => !n.sea).map(n => n.id)], 1.3, true), id);
  const [x, y] = await state(p, (H, id) => H.map.spotOf(id), id); await p.mouse.click(x, y);
  assert.equal(await state(p, H => H.u.sel), id, 'el toque selecciona la provincia');
}
const pixel = (p, id) => state(p, (H, id) => {           // color dominante de la provincia tal como está pintada
  const m = H.map, risks = m.risks; m.risks = {}; m.draw(performance.now()); m.risks = risks; m.dirty = true; const [x, y] = m.spotOf(id), r = Math.max(8, Math.min(40, H.radius(id) * m.scale * 0.6)), d = m.ctx.getImageData((x - r) * m.dpr, (y - r) * m.dpr, 2 * r * m.dpr, 2 * r * m.dpr).data, n = {};
  for (let i = 0; i < d.length; i += 4) { const k = '#' + [d[i], d[i + 1], d[i + 2]].map(v => v.toString(16).padStart(2, '0')).join(''); n[k] = (n[k] || 0) + 1; }
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0][0];
}, id);
const pickRule = (p, id, v) => p.click(`#editor [data-act=rule][data-id=${id}][data-v='${encodeURIComponent(JSON.stringify(v))}'], #editor [data-act=rule][data-id=${id}][data-v='${JSON.stringify(v)}']`), GROUP_OF = { seconds: 'ritmo', goal: 'victoria' };
const start = async (p, c, { difficulty, ...rules } = {}) => {
  if (difficulty) await p.click(`#niveles [data-k=${difficulty}]`);
  if (Object.keys(rules).length) { await p.click('[data-act=editor]'); for (const k in rules) { const g = p.locator(`.grp-h[data-k=${GROUP_OF[k]}]`); if (await g.getAttribute('aria-expanded') === 'false') await g.click(); await pickRule(p, k, rules[k]); } await p.click('#editor footer .go'); }
  await p.click(`#banderas [data-c=${c}]`); assert.match(await p.innerText('#jugar'), /^Gobernar /); await p.click('#jugar'); await p.waitForTimeout(700);
};

/* Abre un ministerio (y una de sus secciones) si no lo está ya. La clasificación se abre desde la carrera de banderas */
async function visit(p, tab, k) {
  if (!(await state(p, (H, t) => H.u.open && H.u.tab === t, tab))) await p.click(tab === 'hegemonia' ? '.lane .end' : tab === 'nacion' ? '.nation' : `#calle [data-tab=${tab}]`);
  if (k) await p.click(`.seg [data-k=${k}]`);
}
const PCT = '.go-bar .pct b';

async function gate() {
  const p = await open(1360, 820);
  await start(p, 'BRA', { seconds: 0, difficulty: 'normal' });                                                       // 1. seleccionar un país
  assert.equal(await state(p, H => H.u.me), 'BRA'); await shot(p, 'g1-pais');
  const target = await state(p, H => { const { M, u } = H; let best = null; for (const id of Object.keys(u.s.provinces)) { const foe = M.controller(u.s, id); if (foe === u.me || M.warCheck(u.s, u.me, foe)) continue; const parts = M.NEIGHBORS[id].filter(n => !n.sea && M.controller(u.s, n.id) === u.me).map(n => ({ from: n.id, n: u.s.provinces[n.id].troops - 1 })).filter(x => x.n > 0); if (!parts.length) continue; const f = M.forecast(u.s, u.me, id, parts); if (f.win && (!best || f.ratio > best.r)) best = { id, foe, r: f.ratio }; } return best; });
  assert.ok(target, 'hay una conquista posible');
  const grab = () => state(p, (H, t) => { const { M, u } = H, a = M.economyReport(u.s, u.me), b = M.economyReport(u.s, t.foe); return { inc: a.gross, occ: a.occupation, army: a.troops, foeInc: b.gross, foeArmy: b.troops, rep: u.s.countries[u.me].reputation, lost: M.territory(u.s, t.foe, M.HOME[t.foe], M.km2).lostPct, occupied: M.territory(u.s, u.me, M.HOME[u.me], M.km2).occupiedPct, war: M.atWar(u.s, u.me, t.foe), trust: M.rel(u.s, u.me, t.foe).trust }; }, target);
  const before = await grab();
  await tapProvince(p, target.id); const colorBefore = await pixel(p, target.id); await shot(p, 'g3-ataque');
  const said = await state(p, (H, id) => { const { M, u } = H, parts = Object.entries(u.draft.parts).filter(([, n]) => n > 0).map(([from, n]) => ({ from, n })); return Math.round(100 * M.odds(u.s, u.me, id, parts).odds) + ' %'; }, target.id);
  assert.equal(await p.innerText(PCT), said, 'el porcentaje es el del motor'); assert.ok(parseInt(said) >= 70); assert.match(await p.innerText('.fc h4'), /victoria/);
  const go = p.locator('[data-act=commit][data-kind=atacar]'); await go.click(); assert.ok((await go.innerText()).includes(said), 'la confirmación repite el porcentaje'); await go.click();   // 2 y 3: guerra y ataque concreto, con confirmación
  const orders = await state(p, H => H.u.orders.map(o => o.t)); assert.ok(orders.includes('guerra') && orders.includes('atacar'), orders.join());
  await shot(p, 'g3-orden'); await p.click('#terminar');                                             // 4. resolver
  await p.waitForTimeout(650); await shot(p, 'g4-combate'); await p.waitForTimeout(2600);
  if (await state(p, H => H.timer.hold)) await p.click('[data-act=alertok]');                          // explica cómo conservarla
  const v = await state(p, (H, id) => H.u.s.provinces[id], target.id); assert.equal(v.occupier, 'BRA');   // 5. conquistada
  await tapProvince(p, target.id); const colorAfter = await pixel(p, target.id); await shot(p, 'g7-datos');
  assert.notEqual(colorAfter, colorBefore); assert.equal(colorAfter, await state(p, H => H.map.colorOf('BRA')));   // 6. nuevo color en pantalla
  const card = await p.innerText('#hoja'); assert.match(card, /la controla Brasil/); assert.match(card, /Ocupad/i); assert.match(card, /Turno 1/);   // 7. datos
  const after = await grab();                                                                        // 8. consecuencias
  assert.ok(after.occ > 0 && await state(p, (H, t) => { const s = H.M.clone(H.u.s), now = H.M.economyReport(s, t.foe).gross; s.provinces[t.id].occupier = null; return H.M.economyReport(s, t.foe).gross > now; }, target), 'economía: sin esa provincia, gana menos'); assert.ok(after.foeArmy !== before.foeArmy || after.army !== before.army, 'ejércitos');
  assert.ok(after.war && !before.war && after.trust < before.trust, 'diplomacia'); assert.ok(after.lost > before.lost && after.occupied > 0, 'territorio');
  await visit(p, 'hacienda'); assert.match(await p.innerText('#cuerpo'), /Ocupaciones/); await shot(p, 'g8-economia');
  await p.click('#capas'); await p.waitForTimeout(100); await shot(p, 'g8-relaciones'); await p.click('#capas');
  await visit(p, 'hegemonia', 'tabla'); await shot(p, 'g8-mundo');
  /* Y después: un tratado propuesto a mano y la anexión de lo ocupado */
  const friend = await state(p, H => { const { M, u } = H; return M.others(u.me).filter(c => !M.checkCommand(u.s, u.me, { t: 'proponer', to: c, kind: 'comercio' })).map(c => [c, u.opinion(c, 'comercio', {}).score]).sort((a, b) => b[1] - a[1])[0]; });
  assert.ok(friend[1] >= 0, 'alguien aceptaría comerciar'); await visit(p, 'cancilleria', 'todos'); await shot(p, 'g9-cancilleria'); await p.locator(`.lands .who[data-c=${friend[0]}]`).click(); await shot(p, 'g9-diplomacia');
  await p.click('#cuerpo [data-act=propose][data-kind=comercio]'); assert.ok(await state(p, (H, c) => H.M.rel(H.u.s, H.u.me, c).trade, friend[0]), 'el tratado queda firmado');
  /* Refuerza y resiste: mientras haya combates la provincia sigue en disputa y no se puede anexionar */
  let done = false;
  for (let k = 0; k < 6 && !done; k++) {
    await tapProvince(p, target.id); const annex = p.locator('#cuerpo .acts .b', { hasText: 'Anexionar' });
    if (await annex.isEnabled()) { await annex.click(); done = true; }
    else if (await p.locator('#cuerpo .stp .all').count()) { for (let i = 0, n = Math.min(4, await p.locator('#cuerpo .stp .all').count()); i < n; i++) await p.locator('#cuerpo .stp .all').nth(i).click(); await p.click('[data-act=commit][data-kind=mover]'); assert.ok(await state(p, H => H.u.orders.some(o => o.t === 'mover'))); }
    await p.click('#terminar'); await p.waitForTimeout(done ? 2600 : 300);
    assert.equal(await state(p, (H, id) => H.M.controller(H.u.s, id), target.id), 'BRA', 'resiste el contraataque');
  }
  await shot(p, 'g9-frente'); assert.ok(done, 'acaba pudiéndose anexionar');
  const owned = await state(p, (H, id) => H.u.s.provinces[id], target.id); assert.equal(owned.owner, 'BRA'); assert.equal(owned.occupier, null); await tapProvince(p, target.id); assert.match(await p.innerText('#cuerpo'), /Anexionad/i); await shot(p, 'g9-anexion');
  assert.deepEqual(p.errs, []); console.log('✔ 8 pasos territoriales, tratado y anexión:', JSON.stringify({ target, colorBefore, colorAfter, before, after }));
}

/* Juega solo con botones: invierte, acepta ofertas, ataca cuando el pronóstico es de victoria */
async function match(name, w, h, mobile, country, o) {
  const p = await open(w, h, mobile, !mobile), t0 = Date.now(); await start(p, country, { goal: 55, ...o }); let clicks = 0;      // en escritorio, además, con el movimiento reducido
  const tap = async (sel, i = 0) => { const l = p.locator(sel).nth(i); if (await l.count() && await l.isVisible() && await l.isEnabled()) { await l.click({ timeout: 12000 }); clicks++; return true; } return false; };
  while (!(await state(p, H => !!H.u.s.over))) {
    if (await state(p, H => H.timer.hold)) { await p.waitForSelector('#alerta:not([hidden])'); await shot(p, name + '-alerta'); while (await tap('[data-act=alertok]')); assert.equal(await state(p, H => H.timer.hold), false); }
    const turn = await state(p, H => H.u.s.turn);
    /* Gabinete: contesta propuestas y sigue los consejos, si los hay */
    await visit(p, 'gabinete', 'asuntos'); if (turn < 3) await shot(p, `${name}-gabinete${turn}`); while (await tap('#cuerpo [data-act=answer][data-yes]')); 
    if (await p.locator('[data-act=alltips]').count()) { await tap('[data-act=alltips]'); if (turn === 1) { assert.ok(await state(p, H => H.u.orders.length) > 0, 'los consejos se convierten en órdenes'); await shot(p, name + '-aconsejado'); } }
    else {
      /* Sin consejos: construye, investiga, firma un negocio, encarga aviones y usa la habilidad, siempre con sus botones */
      await visit(p, 'produccion'); await tap('.sites article:not(.open) > button'); if (turn === 2) await shot(p, name + '-produccion'); await tap('.work:not(:disabled)');
      if (turn < 4 || turn % 3 === 0) {
        await visit(p, 'desarrollo'); await tap('button.tech:not(:disabled)'); await tap('.inv button:not(:disabled)'); if (turn === 2) await shot(p, name + '-desarrollo');
        await visit(p, 'hacienda'); await tap('.deal .main:not(:disabled)'); if (turn === 2) await shot(p, name + '-hacienda');
        await visit(p, 'defensa'); if (turn % 3 === 0) await tap('.unit .b:not(:disabled)'); if (turn === 2) await shot(p, name + '-defensa');
        await visit(p, 'nacion'); await tap('.power .main:not(:disabled)'); if (turn === 2) await shot(p, name + '-nacion');
      }
    }
    const goal = await state(p, H => { const { M, u } = H; for (const c of M.enemies(u.s, u.me).concat(u.s.turn > 3 && !M.enemies(u.s, u.me).length ? M.TOUCH[u.me] : [])) for (const id of M.controlled(u.s, c)) { if (!M.atWar(u.s, u.me, c) && (M.warCheck(u.s, u.me, c) || M.rel(u.s, u.me, c).treaty)) continue; const parts = M.NEIGHBORS[id].filter(n => !n.sea && M.controller(u.s, n.id) === u.me).map(n => ({ from: n.id, n: u.s.provinces[n.id].troops - 1 })).filter(x => x.n > 0); if (parts.length && M.forecast(u.s, u.me, id, parts).ratio > 1.25) return id; } return null; });
    if (goal) { await tapProvince(p, goal); if (turn > 3) await shot(p, name + '-ataque'); const b = '[data-act=commit][data-kind=atacar]'; await tap(b); await tap(b + '.armed'); }
    if (await p.locator('#siguiente.hot[data-act=sel]').count()) { await tap('#siguiente'); if (turn > 2) await shot(p, name + '-peligro'); await tap('.opt.main'); }
    const cap = await state(p, H => H.M.holdsCapital(H.u.s, H.u.me) ? H.M.CAPITAL[H.u.me] : null); if (cap) { await visit(p, 'gabinete'); await tapProvince(p, cap); await tap('#cuerpo [data-act=order]:not(:disabled)'); }
    if (turn === 6) { await visit(p, 'gabinete', 'ordenes'); await shot(p, name + '-ordenes'); await p.click('.seg [data-k=titulares]'); await shot(p, name + '-titulares'); await visit(p, 'hegemonia', 'tabla'); await shot(p, name + '-mundo'); await p.click('.seg [data-k=puntos]'); assert.match(await p.innerText('#cuerpo'), /Objetivo secreto/); }
    /* La carrera está siempre a la vista: las banderas van en el orden del motor y con sus puntos */
    const { lead, mine } = await state(p, H => { const { M, u } = H, t = M.ranking(u.s), k = r => Math.min(1, r.ph / M.goalOf(u.s, r.c)), l = [...t].sort((a, b) => k(b) - k(a))[0], m = t.find(r => r.c === u.me); return { lead: [l.c, String(l.ph), k(l)], mine: m && String(m.ph) }; }), last = p.locator('#carrera .run').last();
    assert.ok(await last.isVisible()); assert.equal(await last.locator('b').innerText(), lead[1]); if (mine) assert.equal(await p.innerText('.run.me b'), mine);
    if (turn === 9) { await p.mouse.move(2, 300); await shot(p, name + '-carrera'); }
    if (process.env.TRAZA) console.log(turn, Math.round((Date.now() - t0) / 1000), clicks); await tap('#terminar'); if (await state(p, H => H.u.s.turn) === turn && !(await state(p, H => !!H.u.s.over))) throw new Error(`${name}: el turno ${turn} no avanzó`);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(wide <= 0, 'no hay desbordamiento horizontal');
  }
  await p.waitForSelector('#final:not([hidden])', { timeout: 6000 }); await p.waitForTimeout(1500); await shot(p, name + '-final');
  await p.locator('#linea').fill('5'); assert.equal(await p.innerText('#linea-n'), 'Turno 5'); assert.equal(await p.getAttribute('#linea', 'max'), String(await state(p, H => H.u.s.over.turn)));
  const over = await state(p, H => ({ ...H.u.s.over, puesto: H.M.ranking(H.u.s).findIndex(r => r.c === H.u.me) + 1 })); await p.click('[data-act=again]'); assert.ok(await p.isVisible('#jugar'));
  assert.deepEqual(p.errs, []); console.log(`✔ partida ${name}: ${JSON.stringify(over)} · ${clicks} toques en ${Math.round((Date.now() - t0) / 1000)} s`);
}
/* El reloj termina solo el turno, la pausa lo detiene y la partida guardada se recupera */
async function clock() {
  const p = await open(1200, 760); assert.equal(await state(p, H => H.u.s === null), true); await start(p, 'URY', { seconds: 60 }); assert.match(await p.innerText('#pausa b'), /^(1:00|59|58)$/);
  await p.click('#pausa'); const a = await p.innerText('#pausa b'); await p.waitForTimeout(1300); assert.equal(await p.innerText('#pausa b'), a, 'la pausa detiene el reloj'); await p.click('#pausa');
  await state(p, H => { H.timer.left = 1; }); await p.waitForFunction(() => window.HEGEMONIA.u.s.turn === 2, null, { timeout: 5000 });
  await p.reload(); await p.waitForFunction(() => window.HEGEMONIA); assert.match(await p.innerText('#seguir'), /Continuar, turno 2/); await p.click('#seguir'); assert.equal(await state(p, H => H.u.s.turn), 2);
  assert.deepEqual(p.errs, []); console.log('✔ reloj, pausa y guardado');
}
/* Diplomacia avanzada: votar en la cumbre, sancionar, amenazar, convocar una coalición, prestar, pactar en secreto y mediar. Lo que anuncia cada botón es lo que pasa */
async function pressure(name, w, h, mobile) {
  const p = await open(w, h, mobile); await start(p, 'COL', { seconds: 0, difficulty: 'normal' });
  await state(p, H => { const { M, u: { s } } = H; s.turn = 8; s.proposals = []; s.blocs = []; s.summit = { motion: 'fondo', target: null }; Object.assign(s.countries.COL, { money: 300, res: 80, influence: 40 }); s.countries.COL.dev.int = 4;
    s.countries.BRA.reputation = 15; for (const c of ['PER', 'ARG', 'BOL', 'URY', 'PRY', 'ECU']) { Object.assign(M.rel(s, c, 'BRA'), { trust: 5, treaty: null, trade: false }); M.rel(s, c, 'COL').trust = 75; } Object.assign(M.rel(s, 'COL', 'BRA'), { treaty: null, trust: 20 }); M.rel(s, 'COL', 'PER').trust = 85; M.declareWar(s, 'GTM', 'SLV'); s.calls = []; M.rel(s, 'COL', 'GTM').trust = 80; M.rel(s, 'COL', 'SLV').trust = 80;
    s.proposals.push({ id: 7001, from: 'BRA', to: 'COL', kind: 'ultimatum', terms: { want: 'tributo' }, until: 9 }, { id: 7002, from: 'PAN', to: 'COL', kind: 'credito', terms: {}, until: 10 }); });
  const body = () => p.innerText('#cuerpo'), toast = () => p.innerText('#toast'), sure = async l => { await l.click(); if (await l.evaluate(b => b.classList.contains('armed')).catch(() => false)) await l.click(); }, go = async (c, k) => { await visit(p, 'cancilleria', 'todos'); await p.click(`.lands .who[data-c=${c}]`); await p.click(`.seg [data-k=${k}]`); };
  const wide = async () => assert.ok(await p.evaluate(() => { const c = document.getElementById('cuerpo'); return c.scrollWidth <= c.clientWidth; }), 'nada se sale por un lado');
  /* Gabinete: el ultimátum manda, y la cumbre se vota ahí mismo */
  await visit(p, 'gabinete', 'asuntos'); await p.click('.seg [data-k=ordenes]'); await p.click('.seg [data-k=asuntos]'); const text = await body(); assert.match(text, /Ultimátum de Brasil/); assert.match(text, /Exige que le pagues \d+ de dinero/); assert.match(text, /Panamá te ofrece un préstamo/); assert.match(text, /Fondo común/); await wide(); await shot(p, name + '-1-gabinete');
  await p.locator('.matter [data-act=answer][data-id="7001"]:not([data-yes])').click(); assert.match(await toast(), /Te negaste/); assert.equal(await state(p, H => H.u.s.threats.length), 1); assert.match(await body(), /Brasil puede atacarte/);
  const loan = await state(p, H => H.M.loanTerms(H.u.s, 'PAN', 'COL').n), cash = await state(p, H => H.u.s.countries.COL.money); await p.locator('.matter [data-act=answer][data-id="7002"][data-yes]').click(); assert.equal(await state(p, H => H.u.s.countries.COL.money), cash + loan);
  await visit(p, 'cancilleria', 'mundo'); await wide(); const before = +(await p.innerText('.summit .versus span:first-child b')); await p.click('.summit [data-act=vote][data-v="1"]'); const after = +(await p.innerText('.summit .versus span:first-child b')); assert.equal(after - before, 50, 'el voto pesa 10 más la influencia'); await p.click('.summit [data-act=push]'); assert.equal(+(await p.innerText('.summit .versus span:first-child b')), after + 10); await p.click('[data-k=votos]'); await shot(p, name + '-2-mundo');
  assert.match(await body(), /Guatemala[\s\S]*contra[\s\S]*El Salvador/); const med = p.locator('.war2', { hasText: 'Guatemala' }).first(), says = await med.locator('em').innerText(); await med.locator('[data-act=mando]').click(); assert.equal(await state(p, H => H.M.atWar(H.u.s, 'GTM', 'SLV')), says !== 'Aceptaría');
  /* Presión: quién se sumaría es quién se suma */
  await go('BRA', 'presion'); await wide(); await shot(p, name + '-3-presion'); assert.match(await body(), /Hay motivo: no mancha tu reputación/); await sure(p.locator('#cuerpo [data-act=order]', { hasText: 'Sancionarlo' })); assert.ok(await state(p, H => H.u.orders.some(o => o.t === 'sancionar' && o.target === 'BRA')));
  const call = p.locator('#cuerpo [data-act=mando]', { hasText: 'Convocar' }), list = await p.locator('#cuerpo section', { has: p.locator('[data-act=mando]', { hasText: 'Convocar' }) }).locator('.chip').evaluateAll(l => l.map(b => b.dataset.c)); assert.ok(list.length, 'alguien se sumaría'); await call.click(); assert.match(await toast(), /Nace «Pacto del Tinto»/); assert.deepEqual(await state(p, H => H.M.blocOf(H.u.s, 'COL').members.filter(c => c !== 'COL').sort()), list.sort());
  await shot(p, name + '-4-coalicion');
  await go('VEN', 'presion'); const ask = p.locator('#cuerpo [data-act=propose][data-kind=ultimatum]').first(), mood = await p.locator('#cuerpo .ask').first().locator('em').innerText(); await sure(ask); assert.equal(await state(p, H => H.u.s.threats.some(t => t.from === 'COL')), mood !== 'Cedería', 'lo que dice el botón es lo que pasa');
  /* Trato: acuerdo secreto y préstamo. Ficha: cómo piensa */
  await go('PER', 'trato'); if (await p.locator('#presa').count()) { await p.selectOption('#presa', { index: 0 }); const says = await p.locator('.ask', { has: p.locator('[data-kind=secreto]') }).locator('em').innerText(); await p.click('[data-kind=secreto]'); assert.equal(await state(p, H => H.u.s.plots.length), says === 'Aceptaría' ? 1 : 0); } await wide(); await shot(p, name + '-5-trato');
  await p.click('.seg [data-k=ficha]'); assert.match(await body(), /Cómo piensa[\s\S]*Temperamento: memorioso[\s\S]*Historia entre los dos/); await wide(); await p.locator('#cuerpo h3', { hasText: 'Cómo piensa' }).scrollIntoViewIfNeeded(); await shot(p, name + '-6-ficha');
  await p.click('#terminar'); await p.waitForTimeout(500); for (let i = 0; i < 4 && await p.isVisible('#alerta'); i++) await p.click('#alerta footer button:last-child');
  assert.ok(await state(p, H => H.M.sanctions(H.u.s, 'COL', 'BRA'))); await visit(p, 'gabinete', 'titulares'); assert.match(await body(), /La cumbre (aprueba|rechaza): fondo común/); await visit(p, 'hacienda'); assert.match(await body(), /Le debes a Panamá/); await wide(); await shot(p, name + '-7-hacienda');
  assert.deepEqual(p.errs, []); console.log(`✔ presión (${name})`);
}
/* Un rival llega a la meta: alerta que detiene el reloj, franja con la cuenta atrás, aviso de último turno, y se puede frenar */
async function alarm(name, w, h, mobile) {
  const p = await open(w, h, mobile); await start(p, 'COL', { seconds: 60, difficulty: 'normal' });
  const rig = c => state(p, (H, c) => { const s = H.u.s; s.config.margin = 32; for (const k of H.M.others(c)) s.countries[k].dev.tec = 0; Object.assign(s.countries[c], { influence: 900, reputation: 60 }); s.countries[c].dev.tec = 5; s.countries[c].dev.eco = 5; s.countries[c].baseIncome = 1; }, c);
  const next = async () => { if (await p.isVisible('#alerta')) throw new Error('queda abierta: ' + await p.innerText('#alerta-t')); await p.click('#terminar'); if (await state(p, H => H.timer.hold)) await p.waitForSelector('#alerta:not([hidden])'); };
  const calm = async () => { while (await p.isVisible('#alerta')) await p.click('[data-act=alertok]'); };      // detrás puede venir el aviso de una provincia en peligro
  const read = () => p.innerText('#alerta-caja');
  await rig('CHL'); await next();
  assert.match(await read(), /Chile llegó a \d+ puntos/); assert.match(await read(), /este turno y el siguiente con 102 o más, gana/); assert.match(await read(), /Vanguardia tecnológica/);
  const sums = () => state(p, () => { const t = document.querySelector('#alerta-caja'), n = [...t.querySelectorAll('li i')].reduce((a, i) => a + +i.textContent.replace('−', '-'), 0); return [n, +t.innerText.match(/(\d+) puntos/)[1]]; });
  let [listed, total] = await sums(); assert.equal(listed, total, 'la lista suma lo que dice el título'); await shot(p, name + '-1');
  const left = await state(p, H => H.timer.left); await p.waitForTimeout(900); assert.equal(await state(p, H => H.timer.left), left, 'el reloj espera mientras se lee');
  await p.keyboard.press('t'); assert.equal(await state(p, H => H.u.s.turn), 2, 'no se puede terminar el turno con la alerta abierta');
  await p.click('[data-act=alertgo]'); assert.ok(await p.isHidden('#alerta')); assert.match(await p.innerText('#hoja'), /Chile/); assert.match(await p.innerText('#aviso-meta'), /Chile gana en 2 turnos/); await shot(p, name + '-2');
  await p.waitForTimeout(500); assert.ok(await state(p, H => H.timer.left) < left, 'al cerrar, el reloj sigue');
  await p.click('#aviso-meta'); assert.ok(await p.isVisible('#alerta')); await p.keyboard.press('Escape'); assert.ok(await p.isHidden('#alerta'), 'la franja vuelve a abrir la alerta');
  /* Sus rivales lo frenarían antes: con tregua y sin coaliciones llega al último turno */
  await rig('CHL'); await state(p, H => { const s = H.u.s; s.blocs = []; for (const k of H.M.others('CHL')) { const r = H.M.rel(s, k, 'CHL'); r.war = null; r.truceUntil = 9; } }); await next(); assert.match(await read(), /Último turno para frenar a Chile/); await p.click('[data-act=alertok]'); assert.match(await p.innerText('#aviso-meta'), /al terminar este turno/); await shot(p, name + '-3');
  await state(p, H => { const c = H.u.s.countries.CHL; c.influence = 0; c.dev.tec = 0; c.baseIncome = 999; }); await next();   // lo frenan
  assert.equal(await state(p, H => !!H.u.s.over), false); assert.ok(await p.isHidden('#aviso-meta')); assert.match(await p.innerText('#toast'), /Chile baja de la meta/);
  await rig('COL'); await next(); assert.match(await read(), /Llegaste a \d+ puntos/); [listed, total] = await sums(); assert.equal(listed, total, 'también cuando hay puntos en contra'); assert.ok(await p.isHidden('[data-act=alertgo]')); await shot(p, name + '-4'); await calm(); assert.match(await p.innerText('#aviso-meta'), /Ganas en 2 turnos si aguantas/);
  await rig('COL'); await next(); assert.match(await read(), /Aguanta este turno y ganas/); await calm();
  await rig('COL'); await p.click('#terminar'); await p.waitForSelector('#final:not([hidden])', { timeout: 6000 }); assert.match(await p.innerText('#final-texto'), /Colombia alcanza la hegemonía/);
  await onward(p, name);
  assert.deepEqual(p.errs, []); console.log(`✔ alerta de hegemonía (${name})`);
}
/* Después de ganar: seguir sin meta, recargar en medio, cerrar la partida desde el menú y retomarla */
async function onward(p, name) {
  await p.waitForTimeout(700); await shot(p, name + '-5-final'); assert.match(await p.innerText('#final-texto'), /¿Seguir\? Sin meta de puntos/); const turn = await state(p, H => H.u.s.over.turn + 1);
  await p.reload(); await p.waitForFunction(() => window.HEGEMONIA); assert.match(await p.innerText('#seguir'), new RegExp('Seguir la partida, turno ' + turn), 'la victoria queda guardada'); await p.click('#seguir'); assert.equal(await state(p, H => H.u.s.over), null);
  assert.match(await p.innerText('.run.me b'), new RegExp('^' + await state(p, H => H.M.controlled(H.u.s, H.u.me).length) + '$'), 'la carrera cuenta provincias');
  const end = async () => { await p.click('#terminar'); if (await state(p, H => H.timer.hold)) { await p.waitForSelector('#alerta:not([hidden])'); while (await p.isVisible('#alerta')) await p.locator('#alerta footer button').last().click(); } };
  for (let i = 0; i < 3; i++) await end(); assert.equal(await state(p, H => H.u.s.turn), turn + 3); assert.equal(await state(p, H => H.u.s.over), null); assert.ok(await p.isHidden('#aviso-meta'));
  await visit(p, 'hegemonia'); assert.match(await p.innerText('#cuerpo'), /de 138 provincias/); assert.match(await p.innerText('#cuerpo'), /Quedan \d+ países además del tuyo/); await shot(p, name + '-6-sin-meta');
  await p.click('[data-act=menu]'); await shot(p, name + '-7-menu'); await p.click('#cerrar'); await p.waitForSelector('#final:not([hidden])'); assert.match(await p.innerText('#final-texto'), /Colombia baja el telón/); await p.waitForTimeout(500); await shot(p, name + '-8-retiro');
  assert.ok(await p.evaluate(() => { const r = document.querySelector('#sigue').getBoundingClientRect(); return r.bottom <= innerHeight && r.top > 0; }), 'el botón de seguir se ve entero sin desplazarse'); await p.click('#sigue'); assert.equal(await state(p, H => H.u.s.turn), turn + 3, 'se retoma donde estaba'); await end(); assert.equal(await state(p, H => H.u.s.turn), turn + 4);
}
/* Tomar una provincia, ver que peligra, defenderla con un toque y conservarla. Y si se pierde otra, saber por qué */
async function siege(name, w, h, mobile) {
  const p = await open(w, h, mobile), Z = 'ven-zulia'; await start(p, 'COL', { seconds: 60, difficulty: 'normal' });
  const text = v => (v >= 1 ? 'A salvo' : Math.round(100 * v) + ' %'), hold = id => state(p, (H, id) => H.M.menace(H.u.s, H.u.me, id, H.u.orders)?.hold ?? 1, id);
  await tapProvince(p, Z);
  const after = await state(p, (H, id) => H.M.aftermath(H.u.s, H.u.me, id, Object.entries(H.u.draft.parts).filter(([, n]) => n).map(([from, n]) => ({ from, n }))), Z);
  assert.ok(after.hold < 0.5 && after.best > after.hold); assert.equal(await p.innerText('.after b'), text(after.hold), 'antes de atacar ya se sabe si se podrá conservar'); await shot(p, name + '-1-antes');
  const go = p.locator('[data-act=commit][data-kind=atacar]'); await go.click(); await go.click(); await p.click('#terminar');
  await p.waitForSelector('#alerta:not([hidden])'); assert.match(await p.innerText('#alerta-caja'), /Venezuela puede quitarte Zulia/); assert.equal(await state(p, H => H.timer.hold), true, 'el reloj espera'); await shot(p, name + '-2-alerta');
  await p.click('[data-act=alertdef]'); assert.ok(await p.isHidden('#alerta')); assert.equal(await state(p, H => H.u.sel), Z);
  assert.equal(await p.innerText('.def .pct b'), text(after.hold), 'se cumple lo anunciado antes de atacar'); assert.equal(await state(p, H => H.map.risks['ven-zulia']), text(after.hold), 'el mapa lo marca');
  assert.ok(await state(p, () => { const r = document.querySelector('.def .pct b').getClientRects(); return r.length === 1 && r[0].height < 60; }), 'el porcentaje cabe en una línea');
  await p.waitForTimeout(700); await shot(p, name + '-4-defensa');
  const promised = await p.innerText('.opt[data-k=reforzar] em'); await p.click('.opt[data-k=reforzar]');
  assert.equal(await p.innerText('.def .pct b'), promised, 'la acción deja lo que prometía'); assert.ok(promised === 'A salvo' || parseInt(promised) > 100 * after.hold);
  /* Si no basta, la opción recomendada se encadena con la siguiente hasta quedar a salvo */
  for (let i = 0; i < 4 && (await p.innerText('.def .pct b')) !== 'A salvo'; i++) { const say = await p.innerText('.opt.main em'); await p.click('.opt.main'); assert.equal(await p.innerText('.def .pct b'), say); }
  assert.equal(await p.innerText('.def .pct b'), 'A salvo'); assert.ok(await state(p, H => !('ven-zulia' in H.map.risks))); await shot(p, name + '-5-salvo');
  /* El botón junto a «Terminar turno» lleva a la siguiente provincia en peligro, y Gabinete la defiende de un toque */
  if (await p.locator('#siguiente.hot').count()) { const next = await p.getAttribute('#siguiente', 'data-p'); await visit(p, 'gabinete', 'asuntos'); assert.match(await p.innerText('.matter.hot'), /Puedes perder/); await shot(p, name + '-3-gabinete'); if (await p.locator('#siguiente.hot').count()) await p.click('#siguiente'); assert.equal(await state(p, H => H.u.sel), next); await p.click('.opt[data-k=resistir]'); assert.ok(await state(p, (H, id) => H.u.orders.some(o => o.t === 'resistir' && o.prov === id), next)); await visit(p, 'gabinete', 'ordenes'); assert.match(await p.innerText('#cuerpo'), /Resistir a toda costa en/); }
  await p.click('#terminar'); await p.waitForTimeout(1200); assert.ok(await p.isHidden('#alerta'), 'la explicación sale una sola vez'); assert.equal(await state(p, H => H.M.controller(H.u.s, 'ven-zulia')), 'COL', 'Zulia sigue siendo tuya');
  /* Una derrota segura: explica cuánto faltó */
  await state(p, H => { const v = H.u.s.provinces; v['col-santander'].troops = 0; v['ven-andes'].troops = 30; H.u.s.countries.VEN.res = 80; H.u.host.orders.COL = []; });
  await tapProvince(p, 'col-santander'); assert.ok(await hold('col-santander') < 0.5); assert.ok(await p.isVisible('.opt[data-k=movilizar]')); await shot(p, name + '-6-perdida'); await p.click('#terminar'); await p.waitForTimeout(600);
  assert.equal(await state(p, H => H.M.controller(H.u.s, 'col-santander')), 'VEN'); await visit(p, 'gabinete', 'titulares'); await shot(p, name + '-7-titulares'); const why = await p.locator('#cuerpo').textContent(); assert.match(why, /Perdiste Los Santanderes/); assert.match(why, /defendías con [\d,]+: falt(ó|aron) \d+ divisi/); assert.match(why, /Contraatacar/);
  assert.deepEqual(p.errs, []); console.log(`✔ defensa (${name})`);
}
/* Aliados y servicios: pedir tropas, dinero y apoyo en la guerra, ver la confianza, espiar sabiendo el resultado, y volar en apoyo de un ataque */
async function allies(name, w, h, mobile) {
  const p = await open(w, h, mobile); await start(p, 'COL', { seconds: 0, difficulty: 'normal' });
  await state(p, H => { const { M, u: { s } } = H; s.turn = 5; s.proposals = []; for (const x of ['PER', 'BRA']) { M.sign(s, 'COL', x, 'alianza'); Object.assign(M.rel(s, 'COL', x), { trust: 90, since: 1, asked: {} }); } M.declareWar(s, 'COL', 'VEN'); s.calls = []; Object.assign(s.countries.COL, { money: 300, res: 60, ready: 0 }); s.countries.COL.dev.int = 4; s.countries.PER.money = 80; H.u.country = 'PER'; });
  const go = async (c, k) => { await visit(p, 'cancilleria', 'todos'); await p.click(`.lands .who[data-c=${c}]`); await p.click(`.seg [data-k=${k}]`); };
  await go('PER', 'trato'); assert.match(await p.innerText('#cuerpo'), /Hermandad/); await p.click('[data-k=porque]'); assert.match(await p.innerText('.fold'), /Turnos cumpliendo lo firmado/); await shot(p, name + '-1-confianza');
  const before = await state(p, H => H.u.s.countries.COL.money), n = await state(p, H => H.M.favorAmount(H.u.s, 'PER', 'dinero'));
  await p.click('#cuerpo [data-act=propose][data-kind=dinero]'); assert.match(await p.innerText('#toast'), /Le debes un favor/); assert.equal(await state(p, H => H.u.s.countries.COL.money), before + n); assert.match(await p.innerText('#cuerpo'), /Le debes 1 favor/); await shot(p, name + '-2-favor');
  await go('BRA', 'trato'); const join = p.locator('[data-act=propose][data-kind=guerra][data-a=VEN]'); assert.match(await join.innerText(), /Que entre en la guerra contra Venezuela/); const mood = await p.locator('.ask', { has: join }).locator('em').innerText(); await join.click();
  const calls = await state(p, H => H.u.s.calls.filter(k => k.to === 'BRA' && k.pledged).length); assert.equal(calls, mood === 'Aceptaría' ? 1 : 0, 'lo que dice el botón es lo que pasa'); if (calls) assert.match(await p.innerText('#cuerpo'), /Prometió entrar en la guerra/);
  /* Tropas pedidas desde la propia defensa */
  await state(p, H => { H.u.s.provinces['ven-zulia'].troops = 14; H.M.rel(H.u.s, 'COL', 'PER').asked = {}; H.M.rel(H.u.s, 'COL', 'BRA').asked = {}; H.map.setState(H.u.s, 'COL'); }); await tapProvince(p, 'col-guajira'); const had = await state(p, H => H.u.s.provinces['col-guajira'].troops); const plea = p.locator('.opt[data-kind=tropas]'); assert.match(await plea.innerText(), /Pedir \d+ divisi/); await shot(p, name + '-3-tropas');
  if (/Aceptaría/.test(await plea.innerText())) { await plea.click(); assert.ok(await state(p, H => H.u.s.provinces['col-guajira'].troops) > had, 'las tropas llegan ahí'); }
  /* Espionaje: el resultado anunciado es el que ocurre */
  await go('VEN', 'espionaje'); const op = p.locator('.op', { hasText: 'Informe secreto' }); assert.match(await op.innerText(), /Saldrá bien y sin huellas/); await op.locator('.b').click(); await shot(p, name + '-4-espia'); assert.ok(await state(p, H => H.u.orders.some(o => o.t === 'espiar')));
  /* Ataque con aviación */
  await state(p, H => { H.u.s.provinces['ven-zulia'].troops = 5; H.map.setState(H.u.s, 'COL'); }); await tapProvince(p, 'ven-zulia'); const pct = () => p.innerText('.fc .duel b'), alone = parseFloat((await pct()).replace(',', '.')); await p.click('.stp .all[data-from=air]'); assert.ok(parseFloat((await pct()).replace(',', '.')) > alone, 'la aviación suma'); await shot(p, name + '-5-aire');
  await p.click('[data-act=commit][data-kind=atacar]'); assert.ok(await state(p, H => H.u.orders.some(o => o.t === 'apoyo' && o.arm === 'air'))); await visit(p, 'gabinete', 'ordenes'); assert.match(await p.innerText('#cuerpo'), /en apoyo a Zulia/); assert.match(await p.innerText('#cuerpo'), /Informe secreto en Venezuela/); await shot(p, name + '-6-ordenes');
  await p.click('#terminar'); await p.waitForTimeout(1300); while (await state(p, H => H.timer.hold)) await p.click('[data-act=alertok]'); if (calls) assert.ok(await state(p, H => H.M.atWar(H.u.s, 'BRA', 'VEN')), 'Brasil cumple su promesa');
  await go('VEN', 'espionaje'); assert.match(await p.innerText('#cuerpo'), /Lo que sabes/); assert.match(await p.innerText('#cuerpo'), /Objetivo secreto/); await shot(p, name + '-7-informe');
  assert.deepEqual(p.errs, []); console.log(`✔ aliados, espías y aviación (${name})${calls ? ', con promesa cumplida' : ''}`);
}
/* Producir: elegir provincia en el panel o en el mapa, ver lo que da cada obra, construirla y cobrarla. Y las banderas, en su sitio */
async function works(name, w, h, mobile) {
  const p = await open(w, h, mobile); assert.equal(await p.locator('#banderas .fl').count(), 25);
  assert.ok(await state(p, () => [...document.querySelectorAll('#banderas .fl')].every(f => getComputedStyle(f).backgroundImage.startsWith('url("data:image/svg'))), 'cada país tiene su bandera'); await p.waitForFunction(() => Object.keys(window.HEGEMONIA.map.flags).length === 25);
  await p.click('#banderas [data-c=BRA]'); await shot(p, name + '-0-inicio'); await start(p, 'COL', { seconds: 0, difficulty: 'principiante' }); await state(p, H => { Object.assign(H.u.s.countries.COL, { money: 90, res: 30 }); });
  await visit(p, 'produccion'); await p.click('.sites [data-p=col-antioquia]'); await shot(p, name + '-1-panel'); assert.match(await p.innerText('.sites .open'), /Café/);
  const fab = p.locator('.sites .open .work.fab'), says = +(await fab.locator('strong').innerText()).match(/\+([\d,]+) dinero/)[1].replace(',', '.'); await fab.click();
  assert.equal(await state(p, H => H.u.orders.filter(o => o.t === 'construir' && o.prov === 'col-antioquia' && o.work === 'fab').length), 1); assert.equal(await p.locator('.sites .open .slot.plan').count(), 1, 'el hueco se ve reservado');
  if (mobile) await p.click('[data-act=close]'); else { /* en el mapa, con Producción abierta, tocar una provincia propia abre sus obras */
    const [x, y] = await state(p, H => { H.map.focus(['col-llanos'], 2, true); return H.map.spotOf('col-llanos'); }); await p.mouse.click(x, y); assert.equal(await state(p, H => H.u.build), 'col-llanos'); await p.waitForTimeout(100); await shot(p, name + '-2-mapa'); await p.locator('.sites .open .work.ext').click(); }
  const before = await state(p, H => H.M.economyReport(H.u.s, 'COL')); await p.click('#terminar'); await p.waitForTimeout(500); while (await state(p, H => H.timer.hold)) await p.click('[data-act=alertok]');
  const after = await state(p, H => ({ ...H.M.economyReport(H.u.s, 'COL'), built: H.u.s.provinces['col-antioquia'].works })); assert.deepEqual(after.built, ['fab']); assert.ok(after.made > before.made && Math.abs(after.made - says) < 1.5, `la fábrica da lo anunciado: ${says} y ${after.made}`);
  await visit(p, 'produccion'); assert.ok(await p.locator('.slot.fab').count() >= 1); await shot(p, name + '-3-construido');
  /* Banderas donde se habla de países */
  for (const [t, k, sel, n] of [['hegemonia', 'tabla', '.rank .fl', 20], ['cancilleria', 'todos', '.lands .fl', 20], ['defensa', null, '.rank .fl', 5]]) { await visit(p, t, k); assert.ok(await p.locator('#cuerpo ' + sel).count() >= n, 'banderas en ' + t); }
  /* Todo se puede tocar con el dedo y leer: 13 px como mínimo y blancos de 40 */
  for (const t of ['gabinete', 'produccion', 'hacienda', 'desarrollo', 'defensa', 'cancilleria', 'hegemonia', 'nacion']) {
    await visit(p, t); const bad = await state(p, () => { const out = [], seen = e => e.checkVisibility() && e.getBoundingClientRect().width; for (const e of document.querySelectorAll('#hoja *, #barra *, #pie *, #calle *')) { if (!seen(e)) continue; const cs = getComputedStyle(e); if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(cs.fontSize) < 13) out.push('letra ' + e.outerHTML.slice(0, 90)); if (e.tagName === 'BUTTON' && !e.matches('.lnk,.run,.press button') && e.getBoundingClientRect().height < 40) out.push('alto ' + e.outerHTML.slice(0, 90)); } return [...new Set(out)].slice(0, 6); });
    assert.deepEqual(bad, [], t); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('cuerpo').scrollWidth <= document.getElementById('cuerpo').clientWidth), 'sin desplazamiento lateral en ' + t);
  }
  assert.deepEqual(p.errs, []); console.log(`✔ obras y banderas (${name})`);
}
/* Si algo falla, cómo estaba la partida en ese momento */
async function autopsy(k) {
  for (const p of pages) { const at = await state(p, H => ({ turno: H.u.s?.turn, fin: H.u.s?.over, vivo: H.u.s?.countries[H.u.me]?.alive, panel: H.u.open && H.u.tab, volver: H.u.back, alerta: H.timer.hold, foco: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.outerHTML.slice(0, 120) })).catch(() => null); console.log('  estado:', JSON.stringify(at), p.errs.slice(0, 2).join(' | ')); }
  await shot(pages.at(-1), 'fallo-' + k)?.catch?.(() => {});
}
/* Editor de partidas: elegir una lista, cambiar reglas, guardar, compartir por código, volver a entrar y jugarla */
async function editor(name, w, h, mobile) {
  const p = await open(w, h, mobile), fits = async where => assert.ok(await p.evaluate(() => { const r = document.querySelector('#inicio').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#inicio *')].every(e => !e.offsetParent || e.closest('#banderas') || e.getBoundingClientRect().right <= r.right + 1); }), 'nada se sale: ' + where);
  await p.click('#modos [data-k=fria]'); assert.match(await p.innerText('#modo-nota'), /declarar la guerra: No/); await p.locator('#partida').scrollIntoViewIfNeeded(); await shot(p, name + '-1-modos'); await fits('inicio');
  await p.click('[data-act=editor]'); await shot(p, name + '-2-editor'); await p.click('[data-act=resetrules]'); assert.match(await p.innerText('#editor header'), /La partida clásica/);
  const group = g => p.click(`.grp-h[data-k=${g}]`);
  for (const g of ['ritmo', 'victoria', 'objetivos', 'guerra', 'diplomacia', 'desarrollo', 'rivales']) { if (await p.getAttribute(`.grp-h[data-k=${g}]`, 'aria-expanded') === 'false') await group(g); const small = await p.evaluate(() => [...document.querySelectorAll('#editor button, #editor select, #editor input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.outerHTML.slice(0, 80))); assert.deepEqual(small, [], 'todo se puede tocar'); await p.locator(`.grp-h[data-k=${g}]`).scrollIntoViewIfNeeded(); await shot(p, `${name}-3-${g}`); await fits(g); await group(g); }
  await group('victoria'); await pickRule(p, 'victory', 'dominio'); await pickRule(p, 'share', 0.3); await pickRule(p, 'limit', 30); assert.equal(await p.locator('#editor [data-id=goal]').count(), 0, 'sin puntos no hay meta de puntos'); await group('victoria');
  await group('ritmo'); await pickRule(p, 'seconds', 0); await group('ritmo'); await group('rivales'); await p.click('[data-k=paises]'); await p.selectOption('[data-nation=BRA][data-k=role]', 'extremo'); await p.selectOption('[data-nation=VEN][data-k=role]', 'neutral'); await p.selectOption('[data-nation=BRA][data-k=personality]', 'comercial'); await p.locator('[data-nation=BRA]').first().scrollIntoViewIfNeeded(); await shot(p, name + '-4-paises'); await group('rivales');
  await p.fill('#ed-nombre', 'La de los viernes'); await p.click('[data-act=saverules]'); await p.click('[data-act=code]'); const code = await p.inputValue('#ed-codigo'); assert.match(code, /^HG1\./); await p.locator('#ed-codigo').scrollIntoViewIfNeeded(); await shot(p, name + '-5-guardar'); await fits('guardar');
  await p.click('#editor footer .go'); assert.match(await p.innerText('#modos .on'), /La de los viernes/); await p.reload(); await p.waitForFunction(() => window.HEGEMONIA); assert.match(await p.innerText('#modos .on'), /La de los viernes/, 'la elección se recuerda');
  await p.click('#modos [data-k=clasica]'); await p.click('[data-act=editor]'); await p.fill('#ed-pegar', 'HG1.estropeado'); await p.click('[data-act=paste]'); assert.match(await p.innerText('#editor header'), /La partida clásica/, 'un código estropeado no cambia nada'); await p.fill('#ed-pegar', code); await p.click('[data-act=paste]'); assert.match(await p.innerText('#editor header'), /5 cambios/); await p.click('#editor footer .go');
  await p.click('#banderas [data-c=COL]'); await p.click('#jugar'); await p.waitForTimeout(500);
  const got = await state(p, H => { const { s } = H.u, a = c => s.countries[c].ai; return { v: s.config.rules.victory, limit: s.config.rules.limit, sec: s.config.seconds, bra: [a('BRA').difficulty, a('BRA').personality], ven: a('VEN').active, goal: H.M.goalOf(s, 'COL') }; }); assert.deepEqual(got, { v: 'dominio', limit: 30, sec: 0, bra: ['extremo', 'comercial'], ven: false, goal: 30 });
  await shot(p, name + '-6-partida'); await visit(p, 'hegemonia'); assert.match(await p.innerText('#cuerpo'), /30 %\ntu meta/); await p.click('#cuerpo [data-k=reglas]'); await p.locator('#cuerpo [data-k=reglas]').scrollIntoViewIfNeeded(); await shot(p, name + '-7-reglas');
  await p.click('#terminar'); await p.waitForTimeout(300); assert.equal(await state(p, H => H.u.s.turn), 2); assert.deepEqual(p.errs, []); console.log(`✔ editor ${name}`);
}
/* Mercenarios: declarar una guerra, contratar desde el propio ataque, ver subir el porcentaje y despedirlo con la paz */
async function hirelings(name, w, h, mobile) {
  const p = await open(w, h, mobile), Z = 'ven-zulia', body = () => p.innerText('#cuerpo'), wide = async () => assert.ok(await p.evaluate(() => { const c = document.getElementById('cuerpo'); return c.scrollWidth <= c.clientWidth; }), 'nada se sale por un lado'); await start(p, 'COL', { seconds: 0, difficulty: 'normal' });
  await visit(p, 'defensa', 'mercenarios'); assert.match(await body(), /hoy no tienes ninguna/); assert.equal(await p.locator('.merc').count(), 16); assert.equal(await p.locator('.merc .b').count(), 0, 'en paz no hay botones muertos'); await wide(); await shot(p, name + '-1-paz');
  await state(p, H => { H.u.s.countries.COL.money = 72; H.u.s.provinces['ven-zulia'].troops = 3; H.u.s.provinces['col-santander'].troops = 9; });
  await visit(p, 'cancilleria', 'todos'); await p.click('.lands .who[data-c=VEN]'); await p.locator('#cuerpo [data-act=order]', { hasText: 'Declarar la guerra' }).click(); await p.locator('#cuerpo [data-act=order]', { hasText: '¿Guerra? Confirmar' }).click(); assert.ok(await state(p, H => H.u.orders.some(o => o.t === 'guerra' && o.target === 'VEN')));
  /* Un ataque pequeño: el terreno de Rambo */
  const draft = async () => { await tapProvince(p, Z); for (const b of await p.locator('#cuerpo .src [data-act=step].all').all()) { if ((await b.innerText()) === 'Todas') await b.click(); await b.click(); } for (let i = 0; i < 3; i++) await p.click('#cuerpo [data-act=step][data-from=col-santander][data-d="1"]', { timeout: 3000 }); return parseInt(await p.innerText(PCT)); };
  const before = await draft(); await p.locator('#cuerpo [data-act=open]', { hasText: 'Contratar a un mercenario' }).click(); assert.match(await body(), /Guerra con Venezuela/); assert.match(await body(), /Disponibles hoy/); assert.match(await body(), /Te faltan 13 de dinero/); assert.match(await p.locator('.merc', { hasText: 'Rambo' }).innerText(), /Tu ataque a Zulia: de \d+ % a \d+ %/, 'antes de pagar se ve lo que cambia'); await wide(); await shot(p, name + '-2-lista');
  await p.click('.merc [data-act=order][data-id=rambo]'); assert.match(await body(), /Rambo/); assert.match(await body(), /Contratado: pelea contra Venezuela desde este turno/); assert.equal(await state(p, H => H.M.budget(H.u.s, 'COL', H.u.orders).money), 12); assert.equal(await p.evaluate(() => document.getElementById('cuerpo').scrollTop), 0); await shot(p, name + '-3-contratado');
  const now = await draft(); assert.ok(now > before, `con Rambo sube: ${before} → ${now}`); assert.match(await body(), /Rambo ×2,00/); assert.match(await body(), /sin Rambo sería \d+ %/); await p.waitForTimeout(600); await shot(p, name + '-4-ataque');
  const sold = await state(p, H => H.M.odds(H.M.preview(H.u.s, 'COL', H.u.orders), 'COL', 'ven-zulia', [{ from: 'col-santander', n: 3 }]).odds); assert.equal(now, Math.round(100 * sold)); await p.click('[data-act=commit][data-kind=atacar]');
  await visit(p, 'gabinete', 'ordenes'); assert.match(await body(), /Contratar a Rambo contra Venezuela/); await p.click('#terminar'); await p.waitForTimeout(1200); if (await state(p, H => H.timer.hold)) await p.click('[data-act=alertok]');
  assert.deepEqual(await state(p, H => H.M.hires(H.u.s, 'COL').map(m => [m.id, m.foe])), [['rambo', 'VEN']]); await visit(p, 'gabinete', 'titulares'); assert.match(await body(), /Contratas a Rambo/); await shot(p, name + '-5-titular');
  await p.locator('#cuerpo [data-act=open][data-k=mercenarios]').first().click(); assert.match(await body(), /Pelea contra Venezuela desde el turno 1/); await p.click('#cuerpo [data-act=fold][data-k=mercenarios]'); assert.equal(await p.locator('.merc').count(), 17); await p.click('#cuerpo [data-act=fold][data-k=mercenarios]');
  await state(p, H => { H.M.sign(H.u.s, 'COL', 'VEN', 'paz', { winner: null }); }); await visit(p, 'gabinete', 'titulares'); assert.match(await body(), /Rambo se va/); await visit(p, 'defensa', 'mercenarios'); assert.match(await body(), /hoy no tienes ninguna/);
  assert.deepEqual(p.errs, []); console.log(`✔ mercenarios (${name})`);
}
/* En línea: dos navegadores contra el servidor de verdad. Crear sala, invitar, elegir país, hablar, jugar un turno, negociar, cortarse y volver, y abandonar */
async function online(name, A, B) {
  const app = await serve({ port: 0, host: '127.0.0.1' }), url = `http://127.0.0.1:${app.port}/`;
  try {
    const a = await open(...A, true, url), wide = async (p, id = 'cuerpo') => assert.ok(await p.evaluate(id => { const c = document.getElementById(id); return c.scrollWidth <= c.clientWidth + 1; }, id), `nada se sale por un lado en ${id}`), text = (p, q) => p.innerText(q), wait = async (p, f) => { for (let i = 0; i < 300; i++) { if (await state(p, f).catch(() => false)) return; await p.waitForTimeout(50); } assert.fail(`no llegó: ${f}`); };
    await p_(a); async function p_(p) { await p.waitForSelector('#quien:not([hidden])'); }
    await a.click('[data-act=whom][data-k=linea]'); await wide(a, 'eleccion'); await shot(a, name + '-1-portal'); await a.click('#jugar'); assert.match(await text(a, '#toast'), /cómo te llamas/); await a.fill('#ln-nombre', 'Ana'); await a.click('#niveles [data-k=normal]'); await a.click('#banderas [data-c=COL]'); assert.match(await text(a, '#jugar'), /Crear la sala/); await a.click('[data-act=openness][data-v="1"]'); assert.equal(await a.inputValue('#ln-nombre'), 'Ana', 'lo escrito se conserva'); await a.click('#jugar'); await a.waitForSelector('.invite');
    const code = (await text(a, '.invite span>b')).trim(); assert.match(code, /^[A-Z0-9]{5}$/); 
    /* La segunda persona llega por la invitación */
    const b = await open(...B, true, `${url}?sala=${code}`); await p_(b); assert.equal(await b.inputValue('#ln-codigo'), code); assert.match(await text(b, '#salas-lista'), /Sala de Ana\n1 persona de 12 · Normal · Clásica · 3 min por turno/); await wide(b, 'eleccion'); await shot(b, name + '-2-invitado'); await b.fill('#ln-nombre', 'Beto'); await b.click('#red [data-act=entercode]'); await b.waitForSelector('.invite');
    await a.waitForFunction(() => document.querySelectorAll('.folk li').length === 2); assert.match(await text(a, '#jugar'), /Falta el país de Beto/); assert.ok(await a.isDisabled('#jugar')); assert.match(await text(b, '#jugar'), /Elige tu país/); await b.click('#jugar'); await b.waitForTimeout(500); assert.ok(await b.evaluate(() => document.getElementById('dificultad').inert)); assert.match(await text(b, '#niveles .on'), /Normal/, 've la dificultad de la sala');
    await b.click('#banderas [data-c=COL]'); assert.match(await text(b, '#toast'), /ya lleva Colombia/); await b.click('#banderas [data-c=VEN]'); assert.match(await text(b, '#jugar'), /Ana da la salida/); await a.waitForFunction(() => !document.getElementById('jugar').disabled); await a.click('#niveles [data-k=principiante]'); await b.waitForFunction(() => /Principiante/.test(document.querySelector('#niveles .on').textContent));
    await b.fill('#dice', 'Hola, <i>vecina</i>'); await b.press('#dice', 'Enter'); await a.waitForFunction(() => /Hola, <i>vecina<.i>/.test(document.getElementById('charla').textContent)); assert.equal(await a.locator('#charla i').count(), 0, 'un mensaje no es código'); await wide(a, 'eleccion'); await shot(a, name + '-3-sala'); await b.evaluate(() => document.getElementById('eleccion').scrollTo(0, 0)); await shot(b, name + '-4-sala-movil');
    await a.click('#jugar'); for (const p of [a, b]) await wait(p, H => H.u.s?.config.humans.length === 2 && document.body.dataset.screen === 'juego'); assert.deepEqual([await state(a, H => H.u.me), await state(b, H => H.u.me)], ['COL', 'VEN']); await a.waitForTimeout(600); await shot(a, name + '-5-partida');
    /* Órdenes, terminar, arrepentirse y cerrar el turno entre los dos */
    await a.click('#gente'); assert.match(await text(a, '#cuerpo'), /Beto\nVenezuela · pensando/); await wide(a); await shot(a, name + '-6-panel');
    await b.click('#terminar'); await wait(a, () => /Venezuela · terminó su turno/.test(document.getElementById('cuerpo').textContent)); await wait(b, () => /Falta 1/.test(document.getElementById('terminar').textContent)); await shot(b, name + '-7-espera'); await b.click('#terminar'); await b.waitForFunction(() => /Terminar turno/.test(document.getElementById('terminar').textContent));
    await visit(a, 'desarrollo'); await a.locator('#cuerpo [data-act=order]:not([disabled])').first().click(); const given = await state(a, H => H.u.orders); assert.equal(given.length, 1); await b.click('#terminar'); await a.click('#terminar'); for (const p of [a, b]) await wait(p, H => H.u.s.turn === 2); assert.deepEqual(app.rooms.get(code).host.lastPlan.COL, given, 'el servidor cumplió lo que se ordenó aquí');
    for (const p of [a, b]) { await p.waitForTimeout(1200); if (await state(p, H => H.timer.hold)) await p.click('[data-act=alertok]'); }
    assert.equal(await state(a, H => H.M.stateHash({ ...H.u.s, countries: 0, relations: 0, log: 0, proposals: 0, calls: 0, plots: 0, threats: 0, config: 0 })), await state(b, H => H.M.stateHash({ ...H.u.s, countries: 0, relations: 0, log: 0, proposals: 0, calls: 0, plots: 0, threats: 0, config: 0 })), 'los dos ven el mismo mapa');
    /* Una propuesta entre personas */
    await visit(a, 'cancilleria', 'todos'); await a.click('.lands .who[data-c=VEN]'); await a.waitForTimeout(300); assert.match(await text(a, '#cabeza'), /Gobierna Beto/); await shot(a, name + '-8-trato'); assert.match(await text(a, '#cuerpo'), /Lo decide Beto/); await a.locator('#cuerpo [data-act=propose][data-kind=comercio]').first().click(); await a.waitForFunction(() => /La decide Beto/.test(document.getElementById('toast').textContent));
    await wait(b, H => H.u.s.proposals.some(p => p.from === 'COL')); await visit(b, 'gabinete', 'asuntos'); await shot(b, name + '-9-propuesta'); await b.click(`#cuerpo [data-act=answer][data-yes="1"][data-id="${await state(b, H => H.u.s.proposals.find(p => p.from === 'COL').id)}"]`); await wait(a, H => H.M.rel(H.u.s, 'COL', 'VEN').trade);
    /* Mensaje sin leer, recarga y vuelta */
    for (const p of [a, b]) if (await state(p, H => H.u.open && innerWidth < 900)) await p.click('[data-act=close]'); if (B[0] >= 900) await visit(b, 'gabinete', 'asuntos'); await a.click('#gente'); await a.fill('#dice', 'Solo entre tú y yo'); await a.press('#dice', 'Enter'); await b.waitForFunction(() => !document.querySelector('#gente em').hidden); await shot(b, name + '-10-aviso'); await b.click('#gente'); assert.match(await text(b, '#charla'), /Solo entre tú y yo/); assert.ok(await b.evaluate(() => document.querySelector('#gente em').hidden)); await wide(b); await shot(b, name + '-11-panel-movil');
    await b.reload(); await b.waitForFunction(() => window.HEGEMONIA?.u.s?.turn === 2); assert.equal(await state(b, H => H.u.me), 'VEN', 'al recargar se vuelve a la partida'); await b.context().setOffline(true); for (const l of app.rooms.get(code).seats) assert.ok(l); await b.context().setOffline(false);
    /* Salir al inicio y volver; después, abandonar */
    await b.click('[data-act=menu]'); await shot(b, name + '-12-menu'); await b.click('[data-act=quit]'); assert.match(await text(b, '#seguir'), new RegExp(code)); await b.click('#seguir'); await wait(b, H => H.u.s?.turn === 2 && document.body.dataset.screen === 'juego'); await b.click('[data-act=menu]'); await b.click('#abandonar'); await b.click('#abandonar'); await b.waitForFunction(() => document.body.dataset.screen === 'inicio'); await wait(a, H => !!H.u.s.countries.VEN.ai); assert.match(await text(a, '#charla'), /Beto dejó la partida/); await a.click('#terminar'); await wait(a, H => H.u.s.turn === 3);
    /* Sin conexión se avisa, y al volver sigue */
    await app.close(); await a.waitForFunction(() => document.body.classList.contains('corte')); await shot(a, name + '-13-corte');
    a.errs = a.errs.filter(x => !/Failed to load resource|ERR_/.test(x)); b.errs = b.errs.filter(x => !/Failed to load resource|ERR_/.test(x)); assert.deepEqual([...a.errs, ...b.errs], []); console.log(`✔ en línea (${name})`);
  } finally { await app.close().catch(() => {}); }
}
const jobs = { linea: () => online('linea', [1366, 768, false], [360, 740, true]), lineamovil: () => online('linea-movil', [390, 800, true], [1024, 700, false]), mercenarios: () => hirelings('mercenarios-pc', 1366, 768, false), mercenariosmovil: () => hirelings('mercenarios-movil', 360, 740, true),  editor: () => editor('editor-pc', 1366, 800, false), editormovil: () => editor('editor-movil', 360, 740, true), presion: () => pressure('presion-pc', 1360, 820, false), presionmovil: () => pressure('presion-movil', 360, 740, true), obras: () => works('obras-pc', 1360, 820, false), obrasmovil: () => works('obras-movil', 390, 800, true), aliados: () => allies('aliados-pc', 1360, 820, false), aliadosmovil: () => allies('aliados-movil', 390, 800, true), defensa: () => siege('defensa-pc', 1360, 820, false), defensamovil: () => siege('defensa-movil', 390, 800, true), alerta: () => alarm('alerta-pc', 1360, 820, false), alertamovil: () => alarm('alerta-movil', 390, 800, true), pasos: gate, reloj: clock, escritorio: () => match('pc', 1360, 820, false, 'ARG', { seconds: 0, difficulty: 'normal' }), movil: () => match('movil', 390, 800, true, 'PER', { seconds: 0, difficulty: 'principiante' }), pequeno: () => match('pequeno', 1000, 700, false, 'ECU', { seconds: 0, difficulty: 'experto' }) };
const res = await Promise.allSettled(Object.entries(jobs).filter(([k]) => !only || only.split(',').includes(k)).map(([k, f]) => f().catch(async e => { console.log(`✖ ${k}: ${e.stack}`); await autopsy(k); throw e; })));
await browser.close(); process.exit(res.some(r => r.status === 'rejected') ? 1 : 0);
