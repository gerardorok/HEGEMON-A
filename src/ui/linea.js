/* Jugar con otras personas: elegir o crear sala en el inicio, y el panel «Sala» durante la partida. Solo dibuja; las salas las lleva el servidor. */
import { DIFFICULTIES } from '../datos/balance.js';
import { MODES, clean, full } from '../datos/reglas.js';
import { N } from '../datos/textos.js';
import { valueText } from './editor.js';
import { esc, flag, listOf } from './piezas.js';

const people = n => `${n} ${n === 1 ? 'persona' : 'personas'}`, same = (a, b) => JSON.stringify(clean(a)) === JSON.stringify(clean(b));
export const pace = setup => `${valueText('seconds', full(setup))} por turno`;
/* Qué partida es, con sus palabras: la sala siempre fija el reloj, así que eso no la convierte en otra */
export const modeOf = setup => { const { seconds, ...rest } = setup; return MODES.find(m => same(m.setup, setup) || same({ ...m.setup, seconds: undefined }, rest)); };
const kind = (x, m = modeOf(x.setup)) => `${DIFFICULTIES[x.difficulty].name} · ${m ? m.name : 'Reglas propias'} · ${pace(x.setup)}`;

/* ───────── Inicio ───────── */
export const withWhom = mode => [['solo', 'Contra la máquina'], ['linea', 'Con otras personas']].map(([k, t]) => `<button role="radio" aria-checked="${k === mode}" class="${k === mode ? 'on' : ''}" data-act="whom" data-k="${k}">${t}</button>`).join('');
export const roomList = list => list.length ? list.map(x => `<button class="sl" data-act="entersala" data-k="${esc(x.code)}"><span><b>Sala de ${esc(x.name)}</b><small>${people(x.people)} de ${x.seats} · ${kind(x)}</small></span>${x.countries.slice(0, 4).map(c => flag(c)).join('')}<em>Entrar</em></button>`).join('') : '<p class="note">No hay ninguna abierta ahora. Crea una y comparte el código.</p>';
export function portal(net) {
  return `<label class="in"><b>Tu nombre</b><input id="ln-nombre" maxlength="18" autocomplete="nickname" placeholder="Cómo te verán los demás" value="${esc(net.name)}"></label>
  <h3>Entrar en una sala</h3><div class="line"><input id="ln-codigo" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="Código" aria-label="Código de la sala" value="${esc(net.code)}"><button class="b main" data-act="entercode"><span>Entrar</span></button></div>
  <div id="salas-lista">${roomList(net.rooms)}</div>
  <h3>O crear la tuya</h3><div class="two" role="radiogroup" aria-label="Quién puede entrar">${[[false, 'Privada'], [true, 'Pública']].map(([v, t]) => `<button role="radio" aria-checked="${v === net.open}" class="${v === net.open ? 'on' : ''}" data-act="openness" data-v="${v ? 1 : ''}">${t}</button>`).join('')}</div>
  <p class="note">${net.open ? 'Aparece en la lista y entra cualquiera.' : 'Entra quien tenga el código.'} Caben 12. La máquina lleva el resto de países. Usa el país, la dificultad y las reglas que elijas aquí abajo.</p>`;
}
const STATE = { lobby: x => (x.c ? N(x.c) : 'Eligiendo país') };
export function folk(room, { mute = new Set() } = {}) {
  const mine = room.me, boss = room.people.find(x => x.id === mine)?.boss;
  return `<ul class="folk">${room.people.map(x => {
    const say = !room.playing ? STATE.lobby(x) : x.out ? `${N(x.c)} salió del mapa` : !x.on ? `${N(x.c)} · sin conexión, gobierna un regente` : room.over ? N(x.c) : `${N(x.c)} · ${x.done ? 'terminó su turno' : 'pensando'}`, off = !x.on ? 'off' : x.done && room.playing && !room.over ? 'ok' : '';
    const tool = x.id === mine ? '' : !room.playing && boss ? `<button class="lnk" data-act="kick" data-id="${x.id}" data-confirm="¿Sacar?"><span>Sacar</span></button>` : `<button class="lnk" data-act="mute" data-id="${x.id}" aria-pressed="${mute.has(x.id)}"><span>${mute.has(x.id) ? 'Escuchar' : 'Silenciar'}</span></button>`;
    return `<li class="${off}">${x.c ? flag(x.c, 'l') : '<i class="fl l none"></i>'}<span><b>${esc(x.name)}${x.id === mine ? ' (tú)' : ''}</b><small>${say}${x.boss ? ' · lleva la sala' : ''}</small></span>${tool}</li>`;
  }).join('')}</ul>`;
}
export const talk = (room, mute = new Set()) => { const l = room.chat.filter(m => !mute.has(m.from)), to = id => room.people.find(x => x.id === id)?.name ?? 'alguien que se fue'; return l.length ? l.map(m => (m.from ? `<p class="${m.from === room.me ? 'mine' : ''} ${m.to ? 'priv' : ''}"><b>${m.from === room.me ? m.to ? `Tú, a ${esc(to(m.to))}` : 'Tú' : esc(m.name)}${m.to && m.from !== room.me ? ', solo a ti' : ''}</b> ${esc(m.text)}</p>` : `<p class="sys">${esc(m.text)}</p>`)).join('') : '<p class="note">Nadie ha dicho nada. Así empiezan las guerras.</p>'; };
const speak = (room, say, to) => `<form class="line" id="habla" autocomplete="off">${room.people.length > 2 ? `<select id="para" aria-label="A quién le escribes"><option value="">A todos</option>${room.people.filter(x => x.id !== room.me).map(x => `<option value="${x.id}" ${+to === x.id ? 'selected' : ''}>Solo a ${esc(x.name)}</option>`).join('')}</select>` : ''}<div><input id="dice" maxlength="240" enterkeyhint="send" placeholder="Escribe un mensaje" aria-label="Mensaje" value="${esc(say)}"><button class="b main"><span>Enviar</span></button></div></form>`;
/* Sala de espera: la gente, el código para invitar y los mensajes */
export function waiting(room, u) {
  return `<div class="invite"><span><small>Código</small><b>${esc(room.code)}</b></span><button class="b main" data-act="invite"><span>Copiar invitación</span></button></div><p class="note">${room.open ? 'Sala pública: aparece en la lista.' : 'Sala privada: entra quien tenga el código.'} ${pace(room.setup)}, y se cierra antes si todos terminan.${room.people.find(x => x.id === room.me)?.boss ? '' : ' La dificultad y las reglas las elige quien lleva la sala.'}</p>
  <h3>En la sala</h3><div id="gente-lista">${folk(room, u)}</div><h3>Mensajes</h3><div id="charla" class="talk" role="log">${talk(room, u.mute)}</div>${speak(room, u.say, u.to)}<button class="b" data-act="leaveroom"><span>Salir de la sala</span></button>`;
}
/* El botón grande del inicio, según con quién se juegue */
export function mainButton(net, me) {
  const r = net.room; if (net.mode !== 'linea') return { act: 'play', text: `Gobernar ${N(me)}` }; if (!r) return { act: 'newroom', text: 'Crear la sala' };
  if (!r.people.find(x => x.id === r.me)?.c) return { act: 'pickland', text: 'Elige tu país' };
  const boss = r.people.find(x => x.boss), late = r.people.filter(x => !x.c).map(x => x.name); if (boss.id !== r.me) return { act: 'startroom', text: `${boss.name} da la salida`, off: true };
  return { act: 'startroom', text: late.length ? `${late.length > 2 ? `Faltan ${late.length} países` : `Falta el país de ${listOf(late)}`}` : 'Empezar', off: !!late.length };
}

/* ───────── Panel durante la partida ───────── */
export const roomTitle = u => { const r = u.room, l = r.people.filter(x => !x.out); return { title: 'Sala', sub: r.over ? 'La partida terminó' : `${l.filter(x => x.done || !x.on).length} de ${l.length} listos para cerrar el turno` }; };
export const roomView = u => `<section><h3>Mensajes</h3><div id="charla" class="talk" role="log">${talk(u.room, u.mute)}</div>${speak(u.room, u.say, u.to)}</section><section><h3>Jugadores</h3><div id="gente-lista">${folk(u.room, u)}</div><p class="note">El turno se cierra cuando terminan todos o cuando se acaba el tiempo. Si alguien se desconecta, un regente defiende su país hasta que vuelva.</p></section>`;
/* Lo que falta para cerrar el turno, para el botón «Terminar turno» */
export const pendingOf = room => room.people.filter(x => !x.out && x.on && !x.done).length;
export const governs = (room, c) => room?.people.find(x => x.c === c && !x.out) ?? null;
