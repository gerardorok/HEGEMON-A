/* Investigación: un proyecto a la vez, con coste, plazo, requisitos y especializaciones que se excluyen. */
import { B } from '../datos/balance.js';
import { TECHS, TECH_LIST } from '../datos/tecnologias.js';
import { BRANCHES } from '../datos/tecnologias.js';
import { rule } from '../datos/reglas.js';
import { sizeOf, emit } from './estado.js';
import { factor } from './modificadores.js';

export const hasTech = (s, c, id) => s.countries[c].techs.includes(id);
export const studyCost = (s, c, id) => Math.round(TECHS[id].cost * sizeOf(c) * factor(s, c, 'research'));
export const studyTime = (s, c, id) => Math.max(1, TECHS[id].time - (s.countries[c].dev.tec >= B.study.fast ? 1 : 0));
export const rivalTech = id => TECH_LIST.find(t => t.branch === TECHS[id].branch && t.id !== id && t.id !== TECHS[id].base)?.id;
export const AREA_NAMES = { eco: 'Economía', mil: 'Ejército', tec: 'Tecnología', inf: 'Infraestructura', dip: 'Diplomacia', int: 'Inteligencia' };
export function studyCheck(s, c, id) {
  const t = TECHS[id], st = s.countries[c]; if (!t) return 'Investigación desconocida.'; if (!rule(s, 'techs').includes(t.branch)) return 'En esta partida no se investiga esta rama.';
  if (hasTech(s, c, id)) return 'Ya la tienes.';
  if (id !== t.base && hasTech(s, c, rivalTech(id))) return `Elegiste ${TECHS[rivalTech(id)].name}: son caminos que se excluyen.`;
  if (id !== t.base && !hasTech(s, c, t.base)) return `Antes hace falta ${TECHS[t.base].name}.`;
  const area = BRANCHES[t.branch].area; if (st.dev[area] < t.level) return `Requiere ${AREA_NAMES[area]} de nivel ${t.level}.`;
  if (st.study) return `Tus científicos están con ${TECHS[st.study.id].name}.`;
  return null;
}
export function startStudy(s, c, id) { s.countries[c].study = { id, left: studyTime(s, c, id) }; }
export function studyTick(s, c) {
  const st = s.countries[c]; if (!st.study) return;
  if (--st.study.left > 0) return;
  st.techs.push(st.study.id); emit(s, 'avance', 'economica', 2, { who: [c], tech: st.study.id }); st.study = null;
}
