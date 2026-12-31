/* Prueba cambios de equilibrio sin tocar el código: AJUSTE cambia B y NIVEL cambia DIFFICULTIES.
   AJUSTE='{"works":{"slots":3}}' NIVEL='{"principiante":{"spend":0.3}}' node herramientas/simular.mjs */
import { B, DIFFICULTIES } from '../src/datos/balance.js';
const mix = (to, from) => { for (const k in from) if (from[k] && typeof from[k] === 'object' && !Array.isArray(from[k]) && to[k]) mix(to[k], from[k]); else to[k] = from[k]; };
if (process.env.AJUSTE) mix(B, JSON.parse(process.env.AJUSTE));
if (process.env.NIVEL) mix(DIFFICULTIES, JSON.parse(process.env.NIVEL));
