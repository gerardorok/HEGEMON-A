/* Genera src/datos/banderas.js con las banderas de los países del juego.
   Los dibujos vienen del paquete country-flag-icons (MIT), pensado para verse bien en pequeño; aquí solo se acercan algunos tonos al oficial.
   Uso: node herramientas/banderas.mjs */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_IDS } from '../src/datos/paises.js';

const ISO = { MEX: 'MX', GTM: 'GT', BLZ: 'BZ', SLV: 'SV', HND: 'HN', NIC: 'NI', CRI: 'CR', PAN: 'PA', CUB: 'CU', HTI: 'HT', DOM: 'DO', PRI: 'PR', COL: 'CO', VEN: 'VE', GUY: 'GY', SUR: 'SR', GUF: 'GF', ECU: 'EC', PER: 'PE', BOL: 'BO', BRA: 'BR', PRY: 'PY', URY: 'UY', ARG: 'AR', CHL: 'CL' };
const TONE = { ARG: { '#338AF3': '#74acdf' }, GTM: { '#338AF3': '#4997d0' }, HND: { '#338AF3': '#2a9fd8' }, COL: { '#FFDA44': '#fcd116' }, ECU: { '#FFDA44': '#fcd116' } };
const dir = fileURLToPath(new URL('../node_modules/country-flag-icons/3x2/', import.meta.url));
const out = COUNTRY_IDS.map(c => {
  let svg = fs.readFileSync(`${dir}${ISO[c]}.svg`, 'utf8').trim();
  for (const [a, b] of Object.entries(TONE[c] ?? {})) svg = svg.replaceAll(a, b);
  if (/\sid=|<script|href=/.test(svg)) throw new Error(`${c}: la bandera trae identificadores o enlaces`);
  return `  ${c}: '${svg.replaceAll("'", '&apos;')}'`;
});
fs.writeFileSync(fileURLToPath(new URL('../src/datos/banderas.js', import.meta.url)), `/* Banderas en SVG. Archivo generado por herramientas/banderas.mjs a partir de country-flag-icons (licencia MIT, © catamphetamine). */\nexport const FLAGS = {\n${out.join(',\n')}\n};\nexport const flagURL = c => 'data:image/svg+xml,' + encodeURIComponent(FLAGS[c]);\n`);
console.log(`${out.length} banderas · ${(out.join('').length / 1024).toFixed(1)} KB`);
