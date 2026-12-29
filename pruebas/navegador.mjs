/* Pruebas en un navegador real sobre jugar.html (npm run construir antes).
   1) Los 8 pasos obligatorios del control territorial, hechos con toques sobre la interfaz.
   2) Partidas completas en escritorio y en móvil, tocando botones hasta la pantalla final. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL_ = new URL('../jugar.html', import.meta.url).href, OUT = process.env.CAPTURAS;
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(), only = process.argv[2];

async function open(w, h, mobile = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: OUT ? 2 : 1 }), p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.stack.split('\n').slice(0, 5).join('\n'))); p.on('console', m => m.type() === 'error' && p.errs.push(m.text()));
  await p.goto(URL_); await p.waitForFunction(() => window.HEGEMONIA); return p;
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
const start = async (p, c, o = {}) => { for (const k in o) { if (!(await p.locator('#op-' + k).isVisible())) await p.click('summary'); await p.selectOption('#op-' + k, String(o[k])); } await p.selectOption('#pais', c); await p.click('#jugar'); await p.waitForTimeout(700); };

async function gate() {
  const p = await open(1360, 820);
  await start(p, 'BRA', { seconds: 0 });                                                       // 1. seleccionar un país
  assert.equal(await state(p, H => H.u.me), 'BRA'); await shot(p, 'g1-pais');
  const target = await state(p, H => { const { M, u } = H; let best = null; for (const id of Object.keys(u.s.provinces)) { const foe = M.controller(u.s, id); if (foe === u.me || M.warCheck(u.s, u.me, foe)) continue; const parts = M.NEIGHBORS[id].filter(n => !n.sea && M.controller(u.s, n.id) === u.me).map(n => ({ from: n.id, n: u.s.provinces[n.id].troops - 1 })).filter(x => x.n > 0); if (!parts.length) continue; const f = M.forecast(u.s, u.me, id, parts); if (f.win && (!best || f.ratio > best.r)) best = { id, foe, r: f.ratio }; } return best; });
  assert.ok(target, 'hay una conquista posible');
  const grab = () => state(p, (H, t) => { const { M, u } = H, a = M.economyReport(u.s, u.me), b = M.economyReport(u.s, t.foe); return { inc: a.gross, occ: a.occupation, army: a.troops, foeInc: b.gross, foeArmy: b.troops, rep: u.s.countries[u.me].reputation, lost: M.territory(u.s, t.foe, M.HOME[t.foe], M.km2).lostPct, occupied: M.territory(u.s, u.me, M.HOME[u.me], M.km2).occupiedPct, war: M.atWar(u.s, u.me, t.foe), trust: M.rel(u.s, u.me, t.foe).trust }; }, target);
  const before = await grab();
  await tapProvince(p, target.id); const colorBefore = await pixel(p, target.id); await shot(p, 'g3-ataque');
  const said = await state(p, (H, id) => { const { M, u } = H, parts = Object.entries(u.draft.parts).filter(([, n]) => n > 0).map(([from, n]) => ({ from, n })); return Math.round(100 * M.odds(u.s, u.me, id, parts).odds) + ' %'; }, target.id);
  assert.equal(await p.innerText('.fc .pct b'), said, 'el porcentaje es el del motor'); assert.ok(parseInt(said) >= 70); assert.match(await p.innerText('.fc h4'), /victoria/);
  const go = p.locator('[data-act=commit][data-kind=atacar]'); await go.click(); assert.ok((await go.innerText()).includes(said), 'la confirmación repite el porcentaje'); await go.click();   // 2 y 3: guerra y ataque concreto, con confirmación
  const orders = await state(p, H => H.u.orders.map(o => o.t)); assert.ok(orders.includes('guerra') && orders.includes('atacar'), orders.join());
  await shot(p, 'g3-orden'); await p.click('#terminar');                                             // 4. resolver
  await p.waitForTimeout(650); await shot(p, 'g4-combate'); await p.waitForTimeout(2600);
  if (await state(p, H => H.timer.hold)) await p.click('[data-act=alertok]');                          // explica cómo conservarla
  const v = await state(p, (H, id) => H.u.s.provinces[id], target.id); assert.equal(v.occupier, 'BRA');   // 5. conquistada
  await tapProvince(p, target.id); const colorAfter = await pixel(p, target.id); await shot(p, 'g7-datos');
  assert.notEqual(colorAfter, colorBefore); assert.equal(colorAfter, await state(p, H => H.map.colorOf('BRA')));   // 6. nuevo color en pantalla
  const card = await p.innerText('#cuerpo'); assert.match(card, /la controla Brasil/); assert.match(card, /Ocupad/i); assert.match(card, /Turno 1/);   // 7. datos
  const after = await grab();                                                                        // 8. consecuencias
  assert.ok(after.occ > 0 && after.foeInc < before.foeInc, 'economía'); assert.ok(after.foeArmy !== before.foeArmy || after.army !== before.army, 'ejércitos');
  assert.ok(after.war && !before.war && after.trust < before.trust, 'diplomacia'); assert.ok(after.lost > before.lost && after.occupied > 0, 'territorio');
  await p.click('[data-tab=gobierno]'); await p.click('.seg [data-k=dinero]'); assert.match(await p.innerText('#cuerpo'), /Ocupaciones/); await shot(p, 'g8-economia');
  await p.click('#capas'); await p.waitForTimeout(100); await shot(p, 'g8-relaciones'); await p.click('#capas');
  await p.click('[data-tab=mundo]'); await shot(p, 'g8-mundo');
  /* Y después: un tratado propuesto a mano y la anexión de lo ocupado */
  const friend = await state(p, H => { const { M, u } = H; return M.others(u.me).filter(c => !M.checkCommand(u.s, u.me, { t: 'proponer', to: c, kind: 'comercio' })).map(c => [c, u.opinion(c, 'comercio', {}).score]).sort((a, b) => b[1] - a[1])[0]; });
  assert.ok(friend[1] >= 0, 'alguien aceptaría comerciar'); await p.locator(`#cuerpo .rank [data-c=${friend[0]}]`).click(); await shot(p, 'g9-diplomacia');
  await p.click('[data-act=propose][data-kind=comercio]'); assert.ok(await state(p, (H, c) => H.M.rel(H.u.s, H.u.me, c).trade, friend[0]), 'el tratado queda firmado');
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
  const owned = await state(p, (H, id) => H.u.s.provinces[id], target.id); assert.equal(owned.owner, 'BRA'); assert.equal(owned.occupier, null); assert.match(await p.innerText('#cuerpo'), /Anexionad/i); await shot(p, 'g9-anexion');
  assert.deepEqual(p.errs, []); console.log('✔ 8 pasos territoriales, tratado y anexión:', JSON.stringify({ target, colorBefore, colorAfter, before, after }));
}

/* Juega solo con botones: invierte, acepta ofertas, ataca cuando el pronóstico es de victoria */
async function match(name, w, h, mobile, country, o) {
  const p = await open(w, h, mobile); await start(p, country, { goal: 55, ...o }); let clicks = 0;
  const tap = async (sel, i = 0) => { const l = p.locator(sel).nth(i); if (await l.count() && await l.isVisible() && await l.isEnabled()) { await l.click({ timeout: 12000 }); clicks++; return true; } return false; };
  while (!(await state(p, H => !!H.u.s.over))) {
    if (await state(p, H => H.timer.hold)) { await p.waitForSelector('#alerta:not([hidden])'); await shot(p, name + '-alerta'); while (await tap('[data-act=alertok]')); assert.equal(await state(p, H => H.timer.hold), false); }
    const turn = await state(p, H => H.u.s.turn);
    if (mobile) { if (await p.innerText('#n-avisos')) { await tap('#ticker'); await shot(p, name + '-avisos'); await tap('#avisos .yes'); if (await p.evaluate(() => document.body.classList.contains('leyendo'))) await tap('.ah .x'); } } else await tap('#avisos .yes');
    if (!(await p.evaluate(() => document.body.classList.contains('abierto') && document.querySelector('[data-tab=gobierno]').classList.contains('on')))) await tap('#pestanas [data-tab=gobierno]');
    if (turn === 1) await shot(p, name + '-gobierno');
    /* Gabinete: investiga, firma un negocio, encarga aviones y usa la habilidad, siempre con sus botones */
    if (turn < 4 || turn % 3 === 0) {
      await tap('.seg [data-k=desarrollo]'); await tap('button.tech:not(:disabled)');
      await tap('.seg [data-k=dinero]'); await tap('.deal .main:not(:disabled)'); if (turn === 2) await shot(p, name + '-dinero');
      await tap('.seg [data-k=fuerzas]'); if (turn % 3 === 0) await tap('.unit .b:not(:disabled)'); if (turn === 2) await shot(p, name + '-fuerzas');
      await tap('.seg [data-k=nacion]'); await tap('.power .main:not(:disabled)'); if (turn === 2) await shot(p, name + '-nacion'); await tap('.seg [data-k=desarrollo]');
    }
    await tap('.inv .main:not(:disabled)');
    const goal = await state(p, H => { const { M, u } = H; for (const c of M.enemies(u.s, u.me).concat(u.s.turn > 3 && !M.enemies(u.s, u.me).length ? M.TOUCH[u.me] : [])) for (const id of M.controlled(u.s, c)) { if (!M.atWar(u.s, u.me, c) && (M.warCheck(u.s, u.me, c) || M.rel(u.s, u.me, c).treaty)) continue; const parts = M.NEIGHBORS[id].filter(n => !n.sea && M.controller(u.s, n.id) === u.me).map(n => ({ from: n.id, n: u.s.provinces[n.id].troops - 1 })).filter(x => x.n > 0); if (parts.length && M.forecast(u.s, u.me, id, parts).ratio > 1.25) return id; } return null; });
    if (goal) { await tapProvince(p, goal); if (turn > 3) await shot(p, name + '-ataque'); const b = '[data-act=commit][data-kind=atacar]'; await tap(b); await tap(b + '.armed'); }
    if (await tap('#peligro')) { if (turn > 2) await shot(p, name + '-peligro'); await tap('.opt.main'); }
    const cap = await state(p, H => H.M.holdsCapital(H.u.s, H.u.me) ? H.M.CAPITAL[H.u.me] : null); if (cap) { await tapProvince(p, cap); await tap('[data-act=order]:not(:disabled)'); }
    if (turn === 6) { await tap('#pestanas [data-tab=ordenes]'); await shot(p, name + '-ordenes'); await tap('#pestanas [data-tab=mundo]'); await shot(p, name + '-mundo'); await tap('.seg [data-k=objetivos]'); assert.match(await p.innerText('#cuerpo'), /Objetivo secreto/); }
    /* La clasificación está siempre a la vista, y es la del motor */
    const lead = await state(p, H => { const r = H.M.ranking(H.u.s)[0]; return [r.c === H.u.me, String(r.ph)]; }); assert.ok(await p.isVisible('#podio')); assert.ok((await p.locator('#podio > div > button').first().innerText()).includes(lead[1]));
    await tap('#terminar'); if (await state(p, H => H.u.s.turn) === turn && !(await state(p, H => !!H.u.s.over))) throw new Error(`${name}: el turno ${turn} no avanzó`);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(wide <= 0, 'no hay desbordamiento horizontal');
  }
  await p.waitForSelector('#final:not([hidden])', { timeout: 6000 }); await p.waitForTimeout(1500); await shot(p, name + '-final');
  await p.locator('#linea').fill('5'); assert.equal(await p.innerText('#linea-n'), 'Turno 5'); assert.equal(await p.getAttribute('#linea', 'max'), String(await state(p, H => H.u.s.over.turn)));
  const over = await state(p, H => ({ ...H.u.s.over, puesto: H.M.ranking(H.u.s).findIndex(r => r.c === H.u.me) + 1 })); await p.click('[data-act=again]'); assert.ok(await p.isVisible('#jugar'));
  assert.deepEqual(p.errs, []); console.log(`✔ partida ${name}: ${JSON.stringify(over)} · ${clicks} toques`);
}
/* El reloj termina solo el turno, la pausa lo detiene y la partida guardada se recupera */
async function clock() {
  const p = await open(1200, 760); assert.equal(await state(p, H => H.u.s === null), true); await start(p, 'URY', { seconds: 60 }); assert.match(await p.innerText('#reloj b'), /^(1:00|59|58)$/);
  await p.click('#pausa'); const a = await p.innerText('#reloj b'); await p.waitForTimeout(1300); assert.equal(await p.innerText('#reloj b'), a, 'la pausa detiene el reloj'); await p.click('#pausa');
  await state(p, H => { H.timer.left = 1; }); await p.waitForFunction(() => window.HEGEMONIA.u.s.turn === 2, null, { timeout: 5000 });
  await p.reload(); await p.waitForFunction(() => window.HEGEMONIA); assert.match(await p.innerText('#seguir'), /Uruguay, turno 2/); await p.click('#seguir'); assert.equal(await state(p, H => H.u.s.turn), 2);
  assert.deepEqual(p.errs, []); console.log('✔ reloj, pausa y guardado');
}
/* Un rival llega a la meta: alerta que detiene el reloj, franja con la cuenta atrás, aviso de último turno, y se puede frenar */
async function alarm(name, w, h, mobile) {
  const p = await open(w, h, mobile); await start(p, 'COL', { seconds: 60 });
  const rig = c => state(p, (H, c) => { const s = H.u.s; for (const k of H.M.others(c)) s.countries[k].dev.tec = 0; Object.assign(s.countries[c], { influence: 900, reputation: 60 }); s.countries[c].dev.tec = 5; s.countries[c].dev.eco = 5; s.countries[c].baseIncome = 1; }, c);
  const next = async () => { if (await p.isVisible('#alerta')) throw new Error('queda abierta: ' + await p.innerText('#alerta-t')); await p.click('#terminar'); if (await state(p, H => H.timer.hold)) await p.waitForSelector('#alerta:not([hidden])'); };
  const calm = async () => { while (await p.isVisible('#alerta')) await p.click('[data-act=alertok]'); };      // detrás puede venir el aviso de una provincia en peligro
  const read = () => p.innerText('#alerta-caja');
  await rig('CHL'); await next();
  assert.match(await read(), /Chile llegó a \d+ puntos/); assert.match(await read(), /este turno y el siguiente con 70 o más, gana/); assert.match(await read(), /Vanguardia tecnológica/);
  const sums = () => state(p, () => { const t = document.querySelector('#alerta-caja'), n = [...t.querySelectorAll('li i')].reduce((a, i) => a + +i.textContent.replace('−', '-'), 0); return [n, +t.innerText.match(/(\d+) puntos/)[1]]; });
  let [listed, total] = await sums(); assert.equal(listed, total, 'la lista suma lo que dice el título'); await shot(p, name + '-1');
  const left = await state(p, H => H.timer.left); await p.waitForTimeout(900); assert.equal(await state(p, H => H.timer.left), left, 'el reloj espera mientras se lee');
  await p.keyboard.press('t'); assert.equal(await state(p, H => H.u.s.turn), 2, 'no se puede terminar el turno con la alerta abierta');
  await p.click('[data-act=alertgo]'); assert.ok(await p.isHidden('#alerta')); assert.match(await p.innerText('#cuerpo'), /Chile/); assert.match(await p.innerText('#aviso-meta'), /Chile gana en 2 turnos/); await shot(p, name + '-2');
  await p.waitForTimeout(500); assert.ok(await state(p, H => H.timer.left) < left, 'al cerrar, el reloj sigue');
  await p.click('#aviso-meta'); assert.ok(await p.isVisible('#alerta')); await p.keyboard.press('Escape'); assert.ok(await p.isHidden('#alerta'), 'la franja vuelve a abrir la alerta');
  await rig('CHL'); await next(); assert.match(await read(), /Último turno para frenar a Chile/); await p.click('[data-act=alertok]'); assert.match(await p.innerText('#aviso-meta'), /al terminar este turno/); await shot(p, name + '-3');
  await state(p, H => { const c = H.u.s.countries.CHL; c.influence = 0; c.dev.tec = 0; c.baseIncome = 999; }); await next();   // lo frenan
  assert.equal(await state(p, H => !!H.u.s.over), false); assert.ok(await p.isHidden('#aviso-meta')); assert.match(await p.innerText('#toast'), /Chile baja de la meta/);
  await rig('COL'); await next(); assert.match(await read(), /Llegaste a \d+ puntos/); [listed, total] = await sums(); assert.equal(listed, total, 'también cuando hay puntos en contra'); assert.ok(await p.isHidden('[data-act=alertgo]')); await shot(p, name + '-4'); await calm(); assert.match(await p.innerText('#aviso-meta'), /Ganas en 2 turnos si aguantas/);
  await rig('COL'); await next(); assert.match(await read(), /Aguanta este turno y ganas/); await calm();
  await rig('COL'); await p.click('#terminar'); await p.waitForSelector('#final:not([hidden])', { timeout: 6000 }); assert.match(await p.innerText('#final-texto'), /Colombia alcanza la hegemonía/);
  assert.deepEqual(p.errs, []); console.log(`✔ alerta de hegemonía (${name})`);
}
/* Tomar una provincia, ver que peligra, defenderla con un toque y conservarla. Y si se pierde otra, saber por qué */
async function siege(name, w, h, mobile) {
  const p = await open(w, h, mobile), Z = 'ven-zulia'; await start(p, 'COL', { seconds: 60 });
  const text = v => (v >= 1 ? 'A salvo' : Math.round(100 * v) + ' %'), hold = id => state(p, (H, id) => H.M.menace(H.u.s, H.u.me, id, H.u.orders)?.hold ?? 1, id);
  await tapProvince(p, Z);
  const after = await state(p, (H, id) => H.M.aftermath(H.u.s, H.u.me, id, Object.entries(H.u.draft.parts).filter(([, n]) => n).map(([from, n]) => ({ from, n }))), Z);
  assert.ok(after.hold < 0.5 && after.best > after.hold); assert.equal(await p.innerText('.after b'), text(after.hold), 'antes de atacar ya se sabe si se podrá conservar'); await shot(p, name + '-1-antes');
  const go = p.locator('[data-act=commit][data-kind=atacar]'); await go.click(); await go.click(); await p.click('#terminar');
  await p.waitForSelector('#alerta:not([hidden])'); assert.match(await p.innerText('#alerta-caja'), /Venezuela puede quitarte Zulia/); assert.equal(await state(p, H => H.timer.hold), true, 'el reloj espera'); await shot(p, name + '-2-alerta');
  await p.click('[data-act=alertdef]'); assert.ok(await p.isHidden('#alerta')); assert.equal(await state(p, H => H.u.sel), Z);
  assert.equal(await p.innerText('.def .pct b'), text(after.hold), 'se cumple lo anunciado antes de atacar'); assert.equal(await state(p, H => H.map.risks['ven-zulia']), text(after.hold), 'el mapa lo marca');
  assert.ok(await state(p, () => { const r = document.querySelector('.def .pct b').getClientRects(); return r.length === 1 && r[0].height < 60; }), 'el porcentaje cabe en una línea');
  if (mobile) await p.click('#ticker'); assert.match(await p.innerText('#avisos .danger'), /Puedes perder/); await shot(p, name + '-3-titulares'); if (mobile) await p.click('.ah .x');
  await p.waitForTimeout(700); await shot(p, name + '-4-defensa');
  const promised = await p.innerText('.opt[data-k=reforzar] em'); await p.click('.opt[data-k=reforzar]');
  assert.equal(await p.innerText('.def .pct b'), promised, 'la acción deja lo que prometía'); assert.ok(promised === 'A salvo' || parseInt(promised) > 100 * after.hold);
  /* Si no basta, la opción recomendada se encadena con la siguiente hasta quedar a salvo */
  for (let i = 0; i < 4 && (await p.innerText('.def .pct b')) !== 'A salvo'; i++) { const say = await p.innerText('.opt.main em'); await p.click('.opt.main'); assert.equal(await p.innerText('.def .pct b'), say); }
  assert.equal(await p.innerText('.def .pct b'), 'A salvo'); assert.ok(await state(p, H => !('ven-zulia' in H.map.risks))); await shot(p, name + '-5-salvo');
  /* La franja lleva a la siguiente provincia en peligro */
  if (await p.isVisible('#peligro')) { const next = await p.getAttribute('#peligro', 'data-p'); await p.click('#peligro'); assert.equal(await state(p, H => H.u.sel), next); await p.click('.opt[data-k=resistir]'); assert.ok(await state(p, (H, id) => H.u.orders.some(o => o.t === 'resistir' && o.prov === id), next)); await p.click('#pestanas [data-tab=ordenes]'); assert.match(await p.innerText('#cuerpo'), /Resistir a toda costa en/); }
  await p.click('#terminar'); await p.waitForTimeout(1200); assert.ok(await p.isHidden('#alerta'), 'la explicación sale una sola vez'); assert.equal(await state(p, H => H.M.controller(H.u.s, 'ven-zulia')), 'COL', 'Zulia sigue siendo tuya');
  /* Una derrota segura: explica cuánto faltó */
  await state(p, H => { const v = H.u.s.provinces; v['col-santander'].troops = 0; v['ven-andes'].troops = 30; H.u.s.countries.VEN.res = 80; H.u.host.orders.COL = []; });
  await tapProvince(p, 'col-santander'); assert.ok(await hold('col-santander') < 0.5); assert.ok(await p.isVisible('.opt[data-k=movilizar]')); await shot(p, name + '-6-perdida'); await p.click('#terminar'); await p.waitForTimeout(600);
  assert.equal(await state(p, H => H.M.controller(H.u.s, 'col-santander')), 'VEN'); const why = await state(p, () => document.querySelector('#avisos-lista').textContent); assert.match(why, /Perdiste Los Santanderes/); assert.match(why, /defendías con [\d,]+: falt(ó|aron) \d+ divisi/); assert.match(why, /Contraatacar/);
  assert.deepEqual(p.errs, []); console.log(`✔ defensa (${name})`);
}
/* Aliados y servicios: pedir tropas, dinero y apoyo en la guerra, ver la confianza, espiar sabiendo el resultado, y volar en apoyo de un ataque */
async function allies(name, w, h, mobile) {
  const p = await open(w, h, mobile); await start(p, 'COL', { seconds: 0 });
  await state(p, H => { const { M, u: { s } } = H; s.turn = 5; s.proposals = []; for (const x of ['PER', 'BRA']) { M.sign(s, 'COL', x, 'alianza'); Object.assign(M.rel(s, 'COL', x), { trust: 90, since: 1, asked: {} }); } M.declareWar(s, 'COL', 'VEN'); s.calls = []; Object.assign(s.countries.COL, { money: 300, res: 60, ready: 0 }); s.countries.COL.dev.int = 4; s.countries.PER.money = 80; H.u.country = 'PER'; });
  const go = async (c, k) => { await state(p, (H, c) => { H.u.country = c; }, c); if (!(await p.evaluate(() => document.querySelector('[data-tab=pais]').classList.contains('on') && document.body.classList.contains('abierto')))) await p.click('#pestanas [data-tab=pais]'); await p.click(`.seg [data-k=${k}]`); };
  await go('PER', 'trato'); assert.match(await p.innerText('#cuerpo'), /Hermandad/); await p.click('[data-k=porque]'); assert.match(await p.innerText('.fold'), /Turnos cumpliendo lo firmado/); await shot(p, name + '-1-confianza');
  const before = await state(p, H => H.u.s.countries.COL.money), n = await state(p, H => H.M.favorAmount(H.u.s, 'PER', 'dinero'));
  await p.click('[data-act=propose][data-kind=dinero]'); assert.match(await p.innerText('#toast'), /Le debes un favor/); assert.equal(await state(p, H => H.u.s.countries.COL.money), before + n); assert.match(await p.innerText('#cuerpo'), /Le debes 1 favor/); await shot(p, name + '-2-favor');
  await go('BRA', 'trato'); const join = p.locator('[data-act=propose][data-kind=guerra][data-a=VEN]'); assert.match(await join.innerText(), /Que entre en la guerra contra Venezuela/); const mood = await p.locator('.ask', { has: join }).locator('em').innerText(); await join.click();
  const calls = await state(p, H => H.u.s.calls.filter(k => k.to === 'BRA' && k.pledged).length); assert.equal(calls, mood === 'Aceptaría' ? 1 : 0, 'lo que dice el botón es lo que pasa'); if (calls) assert.match(await p.innerText('#cuerpo'), /Prometió entrar en la guerra/);
  /* Tropas pedidas desde la propia defensa */
  await state(p, H => { H.u.s.provinces['ven-zulia'].troops = 14; H.M.rel(H.u.s, 'COL', 'PER').asked = {}; H.M.rel(H.u.s, 'COL', 'BRA').asked = {}; H.map.setState(H.u.s, 'COL'); }); await tapProvince(p, 'col-guajira'); const had = await state(p, H => H.u.s.provinces['col-guajira'].troops); const plea = p.locator('.opt[data-kind=tropas]'); assert.match(await plea.innerText(), /Pedir \d+ divisi/); await shot(p, name + '-3-tropas');
  if (/Aceptaría/.test(await plea.innerText())) { await plea.click(); assert.ok(await state(p, H => H.u.s.provinces['col-guajira'].troops) > had, 'las tropas llegan ahí'); }
  /* Espionaje: el resultado anunciado es el que ocurre */
  await go('VEN', 'espionaje'); const op = p.locator('.op', { hasText: 'Informe secreto' }); assert.match(await op.innerText(), /Saldrá bien y sin huellas/); await op.locator('.b').click(); await shot(p, name + '-4-espia'); assert.ok(await state(p, H => H.u.orders.some(o => o.t === 'espiar')));
  /* Ataque con aviación */
  await state(p, H => { H.u.s.provinces['ven-zulia'].troops = 5; H.map.setState(H.u.s, 'COL'); }); await tapProvince(p, 'ven-zulia'); const pct = () => p.innerText('.fc .duel b'), alone = parseFloat((await pct()).replace(',', '.')); await p.click('.stp .all[data-from=air]'); assert.ok(parseFloat((await pct()).replace(',', '.')) > alone, 'la aviación suma'); await shot(p, name + '-5-aire');
  await p.click('[data-act=commit][data-kind=atacar]'); assert.ok(await state(p, H => H.u.orders.some(o => o.t === 'apoyo' && o.arm === 'air'))); await p.click('#pestanas [data-tab=ordenes]'); assert.match(await p.innerText('#cuerpo'), /en apoyo a Zulia/); assert.match(await p.innerText('#cuerpo'), /Informe secreto en Venezuela/); await shot(p, name + '-6-ordenes');
  await p.click('#terminar'); await p.waitForTimeout(1300); while (await state(p, H => H.timer.hold)) await p.click('[data-act=alertok]'); if (calls) assert.ok(await state(p, H => H.M.atWar(H.u.s, 'BRA', 'VEN')), 'Brasil cumple su promesa');
  await go('VEN', 'espionaje'); assert.match(await p.innerText('#cuerpo'), /Lo que sabes/); assert.match(await p.innerText('#cuerpo'), /Objetivo secreto/); await shot(p, name + '-7-informe');
  assert.deepEqual(p.errs, []); console.log(`✔ aliados, espías y aviación (${name})${calls ? ', con promesa cumplida' : ''}`);
}
const jobs = { aliados: () => allies('aliados-pc', 1360, 820, false), aliadosmovil: () => allies('aliados-movil', 390, 800, true), defensa: () => siege('defensa-pc', 1360, 820, false), defensamovil: () => siege('defensa-movil', 390, 800, true), alerta: () => alarm('alerta-pc', 1360, 820, false), alertamovil: () => alarm('alerta-movil', 390, 800, true), pasos: gate, reloj: clock, escritorio: () => match('pc', 1360, 820, false, 'ARG', {}), movil: () => match('movil', 390, 800, true, 'PER', { difficulty: 'principiante' }), pequeno: () => match('pequeno', 1000, 700, false, 'ECU', { difficulty: 'extremo' }) };
const res = await Promise.allSettled(Object.entries(jobs).filter(([k]) => !only || only.split(',').includes(k)).map(([k, f]) => f().catch(e => { console.log(`✖ ${k}: ${e.stack}`); throw e; })));
await browser.close(); process.exit(res.some(r => r.status === 'rejected') ? 1 : 0);
