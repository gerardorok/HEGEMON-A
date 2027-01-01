/* Desarrollo: seis áreas en las que invertir y árbol de investigación. */
import { B } from '../datos/balance.js';
import { BRANCHES, TECHS, TECH_LIST } from '../datos/tecnologias.js';
import { AREA, describe } from '../datos/textos.js';
import { rule } from '../datos/reglas.js';
import * as M from '../motor/index.js';
import { bar, coins, enc, fold, icon, pips, turns } from './piezas.js';

const say = mods => describe(mods).map(x => x.text).join(' · ');
export function growthView(u) {
  const { s, me, orders } = u, st = s.countries[me];
  return `<section><h3>Invertir</h3><p class="note">Un nivel por área y turno. Lo que gastas aquí no está en la frontera.</p><div class="inv">${B.areas.map(a => {
    const k = M.investCost(s, me, a), o = { t: 'invertir', area: a }, on = orders.some(x => x.t === 'invertir' && x.area === a), off = on || M.checkOrder(s, me, o, orders);
    return `<button data-act="order" data-o="${enc(o)}" class="${on ? 'done' : ''}" ${!k || off ? 'disabled' : ''}>${icon(a)}<span><b>${AREA[a].name}</b>${pips(st.dev[a] + +on, B.maxLevel)}<small>${on ? 'Sube al terminar el turno' : !k ? 'Al máximo' : off && !/dinero|industr/i.test(off) ? off : AREA[a].does}</small></span>${k && !on ? coins(k) : ''}</button>`;
  }).join('')}</div></section>
  ${rule(s, 'techs').length ? `<section><h3>Investigar</h3>${research(u)}</section>` : ''}`;
}
function research(u) {
  const { s, me, orders } = u, st = s.countries[me], plan = orders.find(o => o.t === 'investigar'), id = plan?.id ?? st.study?.id;
  const time = id && M.studyTime(s, me, id), left = plan ? time : st.study?.left;
  const now = id ? `<div class="now">${icon('ciencia')}<span><b>${TECHS[id].name}</b><small>${say(TECHS[id].mods)}</small>${bar(100 * (1 - left / Math.max(left, TECHS[id].time)))}<small>${plan ? 'Empieza al terminar el turno' : `Lista en ${turns(left)}`}</small></span></div>` : '';
  const tech = t => {
    const has = M.hasTech(s, me, t.id), off = has ? null : M.checkOrder(s, me, { t: 'investigar', id: t.id }, orders);
    return has ? `<div class="tech has"><b>${t.name}</b><small>${say(t.mods)}</small></div>` : `<button class="tech" data-act="order" data-o="${enc({ t: 'investigar', id: t.id })}" ${off ? 'disabled' : ''}><b>${t.name}</b><small>${say(t.mods)}</small><em>${off && !id ? off : `${M.studyCost(s, me, t.id)} dinero · ${turns(M.studyTime(s, me, t.id))}`}</em></button>`;
  };
  const tree = `<div class="tree">${Object.entries(BRANCHES).filter(([b]) => rule(s, 'techs').includes(b)).map(([b, x]) => {
    const [base, one, two] = TECH_LIST.filter(t => t.branch === b), done = M.hasTech(s, me, base.id), pick = [one, two].find(t => M.hasTech(s, me, t.id));
    return `<div><h4>${x.name}</h4>${done ? pick ? tech(base) + tech(pick) : `${tech(base)}<p class="or">Ahora elige uno. El otro se cierra.</p><div class="two">${tech(one)}${tech(two)}</div>` : `${tech(base)}<small class="then">Después: ${one.name} (${say(one.mods)}) o ${two.name} (${say(two.mods)})</small>`}</div>`;
  }).join('')}</div>`;
  return `<p class="note">Un proyecto a la vez. En una partida no da tiempo a todo: elige qué país quieres ser.</p>${now}${id ? fold(u, 'arbol', 'Ver el árbol completo', tree) : tree}`;
}
