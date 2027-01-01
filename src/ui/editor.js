/* Editor de partidas: se dibuja entero a partir de datos/reglas.js. No sabe qué hace cada regla, solo cómo se elige. */
import { DIFFICULTIES, PERSONALITIES } from '../datos/balance.js';
import { COUNTRY_IDS } from '../datos/paises.js';
import { N, OBJECTIVE } from '../datos/textos.js';
import { GROUPS, MODES, RULES, RULE_IDS, clean, full, hintOf, nameOf, optionsOf, shown, warnings } from '../datos/reglas.js';
import { personalityFor } from '../motor/index.js';
import { btn, enc, flag, icon, listOf } from './piezas.js';

const label = (id, [v, t]) => (id === 'goals' ? OBJECTIVE[v].name : t), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* Valor de una regla dicho con palabras */
export function valueText(id, cfg) {
  const R = RULES[id], v = cfg[id], all = optionsOf(id, cfg);
  if (R.type === 'si') return v ? 'Sí' : 'No';
  if (R.type === 'varios') return v.length === all.length ? 'Todos' : v.length ? v.length > 3 ? `${v.length} de ${all.length}` : listOf(all.filter(o => v.includes(o[0])).map(o => label(id, o))) : 'Ninguno';
  return String(label(id, all.find(o => o[0] === v) ?? [v, v]));
}
/* Lo que una partida cambia respecto a la clásica: [nombre, valor, grupo] */
export function changes(setup) {
  const cfg = full(clean(setup)), out = RULE_IDS.filter(id => id in setup && shown(id, cfg)).map(id => [nameOf(id, cfg), valueText(id, cfg), RULES[id].group]), n = Object.keys(cfg.countries).length;
  if (n) out.push(['Países con ajustes propios', String(n), 'rivales']); return out;
}
export const changeList = setup => changes(setup).map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`).join('');

/* ───────── Pantalla de inicio: elegir partida ───────── */
export function modePicker(now, saved) {
  const chip = (act, k, name, on) => `<button role="radio" class="chip ${on ? 'on' : ''}" aria-checked="${on}" data-act="${act}" data-k="${k}">${name}</button>`, own = now.mode === 'propia';
  return [...MODES.map(m => chip('mode', m.id, m.name, now.mode === m.id)), ...saved.map(x => chip('saved', x.name, x.name, now.mode === '=' + x.name)), own ? chip('mode', 'propia', 'La tuya, sin guardar', true) : ''].join('');
}
export function modeNote(now) {
  const m = MODES.find(x => x.id === now.mode), list = changes(now.setup);
  return `<p>${m ? m.does : list.length ? 'Tus reglas.' : 'Igual que la clásica.'}</p>${list.length ? `<p class="note">${list.slice(0, 6).map(([k, v]) => `${k}: <b>${v}</b>`).join(' · ')}${list.length > 6 ? ` · y ${list.length - 6} más` : ''}</p>` : ''}`;
}

/* ───────── Editor ───────── */
function field(id, cfg) {
  const R = RULES[id], v = cfg[id], hint = hintOf(id, cfg), name = nameOf(id, cfg);
  if (R.type === 'si') return `<button class="sw" role="switch" aria-checked="${v}" data-act="rule" data-id="${id}" data-v="${enc(!v)}"><span><b>${name}</b>${hint ? `<small>${hint}</small>` : ''}</span><i></i></button>`;
  const many = R.type === 'varios', on = o => (many ? v.includes(o) : v === o), next = o => (many ? (on(o) ? v.filter(x => x !== o) : [...v, o]) : o);
  return `<div class="fld"><b id="r-${id}">${name}</b>${hint ? `<small>${hint}</small>` : ''}<div class="picks" role="${many ? 'group' : 'radiogroup'}" aria-labelledby="r-${id}">${optionsOf(id, cfg).map(o => `<button ${many ? `aria-pressed="${on(o[0])}"` : `role="radio" aria-checked="${on(o[0])}"`} class="${on(o[0]) ? 'on' : ''}" data-act="rule" data-id="${id}" data-v="${enc(next(o[0]))}">${label(id, o)}</button>`).join('')}</div></div>`;
}
/* Cada país: qué papel tiene, con qué dificultad juega y qué temperamento gobierna */
function nations(ed, cfg) {
  const open = ed.open.has('paises'), n = Object.keys(cfg.countries).filter(c => c !== ed.me).length, opt = (v, t, now) => `<option value="${v}" ${v === now ? 'selected' : ''}>${t}</option>`;
  const line = c => {
    const k = cfg.countries[c] ?? {}, own = personalityFor(c, cfg.variant);
    return `<div class="nat ${cfg.countries[c] ? 'on' : ''}"><span>${flag(c)}<b>${N(c)}</b></span><select data-nation="${c}" data-k="role" aria-label="Papel de ${N(c)}">${opt('', 'Como los demás', k.role || k.difficulty || '')}${Object.entries(DIFFICULTIES).map(([d, x]) => opt(d, x.name, k.role || k.difficulty || '')).join('')}${opt('neutral', 'Neutral', k.role || '')}</select>
      <select data-nation="${c}" data-k="personality" aria-label="Temperamento de ${N(c)}">${opt('', PERSONALITIES[own].name, k.personality || '')}${Object.entries(PERSONALITIES).filter(([p]) => p !== own).map(([p, x]) => opt(p, x.name, k.personality || '')).join('')}</select></div>`;
  };
  return `<div class="fold"><button data-act="group" data-k="paises" aria-expanded="${open}">País por país${n ? ` (${n} con ajustes)` : ''}</button>${open ? `<p class="note">Primero, cómo juega; después, qué temperamento gobierna. Un país neutral solo se defiende. ${N(ed.me)} lo llevas tú.</p>${[...COUNTRY_IDS].filter(c => c !== ed.me).sort((a, b) => N(a).localeCompare(N(b))).map(line).join('')}` : ''}</div>`;
}
export function editorView(ed) {
  const cfg = full(ed.setup), diff = changes(ed.setup), bad = warnings(cfg);
  const group = ([g, name, pic]) => {
    const ids = RULE_IDS.filter(id => RULES[id].group === g && shown(id, cfg)), list = diff.filter(x => x[2] === g), open = ed.open.has(g); if (!ids.length) return '';
    return `<section class="grp ${open ? 'open' : ''}"><button class="grp-h" data-act="group" data-k="${g}" aria-expanded="${open}">${icon(pic)}<span><b>${name}</b><small>${list.length ? list.map(([k, v]) => `${k}: ${v.toLowerCase()}`).join(' · ') : 'Como en la clásica'}</small></span></button>${open ? `<div class="grp-b">${ids.map(id => field(id, cfg)).join('')}${g === 'rivales' ? nations(ed, cfg) : ''}</div>` : ''}</section>`;
  };
  return `<header><button data-act="closeeditor" aria-label="Volver">${icon('volver')}</button><div><h2>Reglas de la partida</h2><p>${diff.length ? `${diff.length} ${diff.length === 1 ? 'cambio' : 'cambios'} sobre la clásica` : 'La partida clásica, por ahora'}</p></div>${diff.length ? '<button class="reset" data-act="resetrules">Quitar cambios</button>' : ''}</header>
  <div class="ed-b">${GROUPS.map(group).join('')}
    <section class="keep"><h3>Guardar</h3><div class="line"><input id="ed-nombre" maxlength="28" placeholder="Ponle un nombre" aria-label="Nombre de la partida" value="${ed.name}"><button class="b main" data-act="saverules"><span>Guardar</span></button></div>
      ${ed.saved.length ? `<ul>${ed.saved.map(x => `<li><button data-act="loadrules" data-k="${x.name}" class="${same(clean(x.setup), clean(ed.setup)) ? 'on' : ''}"><b>${x.name}</b><small>${(n => `${n} ${n === 1 ? 'cambio' : 'cambios'}`)(changes(x.setup).length)}</small></button><button data-act="droprules" data-k="${x.name}" data-confirm="¿Borrar?" class="del" aria-label="Borrar ${x.name}"><span>Borrar</span></button></li>`).join('')}</ul>` : ''}
      <h3>Compartir</h3><p class="note">Un código con todas tus reglas. Quien lo pegue aquí juega la misma partida.</p>${btn('code', ed.code ? 'Copiar otra vez' : 'Crear código')}${ed.code ? `<textarea id="ed-codigo" readonly rows="3" aria-label="Código de la partida">${ed.code}</textarea>` : ''}
      <div class="line"><input id="ed-pegar" placeholder="Pega un código" aria-label="Código recibido" autocomplete="off"><button class="b" data-act="paste"><span>Cargar</span></button></div></section></div>
  <footer>${bad.map(t => `<p class="warn">${t}</p>`).join('')}<button class="b go" data-act="closeeditor"><span>Usar estas reglas</span></button></footer>`;
}
