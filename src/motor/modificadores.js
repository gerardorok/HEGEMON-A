/* Modificadores: suma lo que aportan el carácter nacional, los avances tecnológicos, la habilidad activa y lo que otros le han hecho.
   Es el único sitio donde se leen; cada sistema pide el suyo por su nombre. */
import { B } from '../datos/balance.js';
import { NATIONS } from '../datos/naciones.js';
import { TECHS } from '../datos/tecnologias.js';
import { rule } from '../datos/reglas.js';
import { CAPITAL, controller } from './estado.js';

const memo = new WeakMap();
export const boosted = (s, c) => s.turn <= s.countries[c].boost;
/* Sello nacional: 0 sin capital; 1, 2 o 3 según los avances */
export const pride = (s, c) => { const n = s.countries[c].techs.length; return controller(s, CAPITAL[c]) !== c ? 0 : B.pride.need.reduce((a, k, i) => (i && n >= k ? i : a), 1); };

export function mods(s, c) {
  const st = s.countries[c], level = pride(s, c), on = boosted(s, c);
  let cursed = 0; for (const k of st.curses) if (s.turn <= k.until) cursed++;
  const sig = s.turn * 65536 + st.techs.length * 1024 + cursed * 16 + level * 2 + on, hit = memo.get(st);
  if (hit?.sig === sig) return hit.m;
  const m = {}, add = (o, k = 1) => { for (const x in o) m[x] = (m[x] || 0) + o[x] * k; }, nat = NATIONS[c];
  const has = rule(s, 'pride'); if (has === 'todo' || has === 'ventajas') add(nat.good.mods, B.pride.good[level]); if (has === 'todo' || has === 'desventajas') add(nat.bad.mods, B.pride.bad[level]);
  if (st.human && s.config.boon) add(s.config.boon);                    // la ayuda que el nivel da a una persona: está en la pantalla de inicio
  for (const t of st.techs) add(TECHS[t].mods);
  if (on && nat.power.mods) add(nat.power.mods);
  for (const k of st.curses) if (s.turn <= k.until) add(k.mods);
  memo.set(st, { sig, m });
  return m;
}
export const mod = (s, c, k) => mods(s, c)[k] || 0;
/* Factor multiplicativo de uno o varios modificadores, nunca por debajo de cero */
export const factor = (s, c, ...ks) => { const m = mods(s, c); let f = 1; for (const k of ks) f += m[k] || 0; return Math.max(0, f); };
export const curse = (s, c, by, m, turns, name) => { s.countries[c].curses.push({ by, name, mods: m, until: s.turn + turns }); };
