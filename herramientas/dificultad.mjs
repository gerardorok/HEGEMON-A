/* ¿Es más difícil cada nivel? Un jugador corriente (invierte rotando, investiga, firma el primer negocio que puede, usa su habilidad,
   acepta tratados, recluta poco y no ataca) juega con varios países y repartos. Uso: node herramientas/dificultad.mjs [nivel] */
import { fork } from 'node:child_process';
import { DIFFICULTIES } from '../src/datos/balance.js';
import { COUNTRY_IDS } from '../src/datos/paises.js';
import { TECH_LIST } from '../src/datos/tecnologias.js';
import { Host } from '../src/partida/anfitrion.js';
import * as M from '../src/motor/index.js';


const dif = process.argv[2], AREAS = ['eco', 'tec', 'dip', 'mil', 'inf', 'int'];
if (!dif) for (const d in DIFFICULTIES) fork(new URL(import.meta.url), [d]);
else {
  let place = 0, ph = 0, wins = 0, n = 0;
  for (const variant of [1, 2, 3]) for (const c of COUNTRY_IDS.filter((_, i) => i % 3 === variant % 3)) {
    const h = Host.create({ humans: [c], difficulty: dif, variant }); let k = 0;
    while (!h.state.over) {
      const s = h.state;
      for (const p of [...s.proposals]) if (p.to === c && s.proposals.includes(p)) h.command(c, { t: 'responder', id: p.id, accept: true });
      for (const t of TECH_LIST) if (h.addOrder(c, { t: 'investigar', id: t.id }).ok) break;
      for (const d of M.dealOffers(s, c)) if (h.addOrder(c, { t: 'negocio', id: d.id }).ok) break;
      h.addOrder(c, { t: 'habilidad', target: M.aliveIds(s).find(x => x !== c && !M.powerCheck(s, c, x)) });
      for (let i = 0; i < 6; i++) if (h.addOrder(c, { t: 'invertir', area: AREAS[(k + i) % 6] }).ok) { k += i + 1; break; }
      if (M.holdsCapital(s, c)) h.addOrder(c, { t: 'reclutar', prov: M.CAPITAL[c], n: 1 });
      h.finish(c); h.resolve();
    }
    const s = h.state; n++; place += M.ranking(s).findIndex(x => x.c === c) + 1 || COUNTRY_IDS.length; ph += M.scoreOf(s, c).total; wins += s.over.winner === c;
  }
  console.log(`${DIFFICULTIES[dif].name.padEnd(13)} puesto medio ${(place / n).toFixed(1)} de ${COUNTRY_IDS.length} · ${(ph / n).toFixed(0)} PH · gana ${wins} de ${n}`);
}
