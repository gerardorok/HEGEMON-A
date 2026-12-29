/* Genera src/datos/mapa.js a partir de Natural Earth (dominio público) y, solo para dividir la Guayana Francesa,
   de los municipios de IGN Admin Express (Licence Ouverte).
   Agrupa divisiones reales en provincias, simplifica sin romper las fronteras compartidas
   y guarda cada tramo de frontera una sola vez, con las provincias que tiene a cada lado. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { geoAzimuthalEqualArea, geoArea, geoPath } from 'd3-geo';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import { mergeArcs, feature, mesh } from 'topojson-client';
import { PROVINCE_LIST, SEA_LINKS } from '../src/datos/provincias.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
const WIDTH = 2000;            // ancho del mundo en unidades de mapa
const MIN_WEIGHT = 0.35;       // simplificación: área mínima de detalle, en unidades²

async function load(cache, remote) {
  const file = path.join(ROOT, '.cache', cache);
  if (!fs.existsSync(file)) {
    console.log('Descargando Natural Earth…', remote);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const r = await fetch(remote.startsWith('http') ? remote : URL_NE + remote);
    if (!r.ok) throw new Error('Descarga fallida: ' + r.status);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  return JSON.parse(fs.readFileSync(file)).features;
}
const states = await load('ne_10m_admin_1.geojson', 'ne_10m_admin_1_states_provinces.geojson');
/* Puerto Rico llega como una sola pieza: sus provincias se arman con los municipios */
const towns = (await load('ne_10m_admin_2.geojson', 'ne_10m_admin_2_counties.geojson')).filter(f => f.properties.REGION === 'PR')
  .map(f => ({ ...f, properties: { adm0_a3: 'PRI', name: f.properties.NAME_ES } }));
/* En Guyana los nombres están cambiados de sitio en el campo name; gn_name sí coincide con cada geometría */
const nameOf = pr => (pr.adm0_a3 === 'GUY' ? pr.gn_name.replace(/ Region$/, '') : pr.name);
/* La Guayana Francesa también llega entera. Se parte con los límites entre sus municipios, enganchados a vértices que ya
   existen en su contorno: así sigue compartiendo exactamente la frontera con Surinam y Brasil. */
const guyane = states.find(f => f.properties.name === 'Guyane française');
const communes = await load('guyane-communes.geojson', 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/regions/guyane/communes-guyane.geojson');
const source = [...states.filter(f => f.properties.adm0_a3 !== 'PRI' && f !== guyane), ...towns, ...split(guyane, communes)];

function split(whole, parts) {
  const groupOf = {}; for (const p of PROVINCE_LIST) if (p.origin === 'GUF') for (const m of p.members) groupOf[m] = p.id;
  for (const f of parts) if (!groupOf[f.properties.nom]) throw new Error('Municipio sin provincia: ' + f.properties.nom);
  const t = topology({ c: { type: 'FeatureCollection', features: parts } }), g = x => groupOf[x.properties.nom];
  const lines = mesh(t, t.objects.c, (a, b) => a !== b && g(a) !== g(b)).coordinates.map(l => l.slice());
  /* Une los trozos que solo se tocan entre dos: quedan líneas de contorno a contorno o hasta un cruce */
  const id = p => p.join(), degree = () => { const d = {}; for (const l of lines) for (const e of [l[0], l.at(-1)]) d[id(e)] = (d[id(e)] || 0) + 1; return d; };
  for (let again = true; again;) {
    again = false; const d = degree();
    for (const a of lines) for (const b of lines) {
      if (a === b || again) continue;
      for (const [x, y] of [[a, b], [a, [...b].reverse()], [[...a].reverse(), b], [[...a].reverse(), [...b].reverse()]]) if (!again && id(x.at(-1)) === id(y[0]) && d[id(y[0])] === 2) {
        lines.splice(lines.indexOf(a), 1); lines.splice(lines.indexOf(b), 1); lines.push([...x, ...y.slice(1)]); again = true;
      }
    }
  }
  const degreeAll = degree();
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  let faces = [whole.geometry.coordinates[0].slice(0, -1)], pending = lines.filter(l => dist(l[0], l.at(-1)) > 0.05);
  /* Corta la cara que contiene la línea. Un extremo en un cruce espera a que exista el corte que pasa por él */
  while (pending.length) {
    const before = pending.length;
    for (const l of [...pending].sort((a, b) => b.length - a.length)) {
      const mid = l[Math.floor(l.length / 2)], k = faces.findIndex(f => within(mid, f)); if (k < 0) throw new Error('Corte fuera del contorno');
      const f = faces[k], snap = p => { const i = f.reduce((m, q, j) => (dist(q, p) < dist(f[m], p) ? j : m), 0); return { i, d: dist(f[i], p) }; };
      const a = snap(l[0]), b = snap(l.at(-1)), joint = p => degreeAll[id(p)] > 1;
      if ((joint(l[0]) && a.d > 1e-9) || (joint(l.at(-1)) && b.d > 1e-9) || a.i === b.i) continue;
      const cut = l.slice(1, -1), walk = (i, j) => { const o = []; for (let q = i; ; q = (q + 1) % f.length) { o.push(f[q]); if (q === j) return o; } };
      faces.splice(k, 1, [...walk(a.i, b.i), ...[...cut].reverse()], [...walk(b.i, a.i), ...cut]);
      pending = pending.filter(x => x !== l); break;
    }
    if (pending.length === before) {      // todo termina en cruces: abre camino uniendo dos líneas por uno de ellos
      const [x, y] = join(pending); pending = pending.filter(l => l !== x.of && l !== y.of); pending.push([...x.line, ...y.line.slice(1)]);
    }
  }
  function join(ls) { for (const a of ls) for (const b of ls) if (a !== b) for (const x of [a, [...a].reverse()]) for (const y of [b, [...b].reverse()]) if (id(x.at(-1)) === id(y[0])) return [{ of: a, line: x }, { of: b, line: y }]; throw new Error('Cortes imposibles'); }
  return faces.map(f => {
    /* Cada cara pertenece a la provincia de los municipios cuyo centro contiene */
    const votes = {}; for (const c of parts) { const r = (c.geometry.type === 'Polygon' ? c.geometry.coordinates : c.geometry.coordinates[0])[0], m = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]); if (within(m, f)) votes[g(c)] = (votes[g(c)] || 0) + 1; }
    const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]; if (!best) throw new Error('Cara sin municipios');
    return { type: 'Feature', properties: { adm0_a3: 'GUF', name: best[0] }, geometry: { type: 'Polygon', coordinates: [[...f, f[0]]] } };
  });
}
function within([x, y], r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }

/* Contexto neutral (no jugable) que rodea a los países en juego */
const NEUTRAL = {
  USA: 'Estados Unidos', GUY: 'Esequibo', JAM: 'Jamaica', BHS: 'Bahamas', TTO: 'Trinidad y Tobago', FLK: 'Islas'
};
const US_STATES = new Set(['California', 'Arizona', 'New Mexico', 'Texas', 'Louisiana', 'Mississippi', 'Alabama', 'Georgia', 'Florida', 'Oklahoma', 'Arkansas', 'South Carolina', 'Nevada']);

const byMember = new Map();
for (const p of PROVINCE_LIST) for (const m of p.origin === 'GUF' ? [p.id] : p.members) byMember.set(p.origin + '|' + m, p.id);

const inFrame = ring => ring.every(([lon, lat]) => lon > -119 && lon < -34 && lat > -57 && lat < 38);
const feats = [], used = new Set(), skipped = [];
for (const f of source) {
  const pr = f.properties;
  let key = null;
  const k = pr.adm0_a3 + '|' + nameOf(pr);
  if (byMember.has(k)) { key = byMember.get(k); used.add(k); }
  else if (pr.adm0_a3 === 'USA') { if (US_STATES.has(pr.name)) key = '#USA'; }
  else if (NEUTRAL[pr.adm0_a3]) key = '#' + pr.adm0_a3;
  else if (PROVINCE_LIST.some(p => p.origin === pr.adm0_a3)) skipped.push(k);
  if (!key || !f.geometry) continue;
  const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).filter(p => inFrame(p[0]) || key === '#USA');
  if (polys.length) feats.push({ type: 'Feature', properties: { key }, geometry: { type: 'MultiPolygon', coordinates: polys } });
}
for (const k of byMember.keys()) if (!used.has(k)) throw new Error('División sin geometría: ' + k);
console.log('Divisiones sin asignar (agua o islotes sin nombre):', skipped.join(', '));

const areaKm = {};
for (const f of feats) areaKm[f.properties.key] = (areaKm[f.properties.key] || 0) + geoArea(f) * 6371 * 6371;

/* Proyección equivalente: los tamaños en el mapa son comparables entre sí */
const proj = geoAzimuthalEqualArea().rotate([75, 12]).precision(0);
const own = { type: 'FeatureCollection', features: feats.filter(f => f.properties.key[0] !== '#') };
proj.fitWidth(WIDTH, own);
const [[bx0, by0], [bx1, by1]] = geoPath(proj).bounds(own);
const pt = c => { const q = proj(c); return [q[0] - bx0, q[1] - by0]; };
const planar = feats.map(f => ({
  type: 'Feature', properties: f.properties,
  geometry: { type: 'MultiPolygon', coordinates: f.geometry.coordinates.map(p => p.map(r => r.map(pt))) }
}));

let topo = topology({ m: { type: 'FeatureCollection', features: planar } }, 1e5);
topo = simplify(presimplify(topo), MIN_WEIGHT);

const keys = [...new Set(feats.map(f => f.properties.key))].sort();
const merged = {};
for (const k of keys) merged[k] = mergeArcs(topo, topo.objects.m.geometries.filter(g => g.properties.key === k));

/* Descarta islotes diminutos, salvo el polígono mayor de cada provincia */
const ringArea = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(a / 2); };
const out = { w: Math.ceil(bx1 - bx0), h: Math.ceil(by1 - by0), arcs: [], sides: [], prov: {}, neutral: {} };
const arcId = new Map();
const useArc = (i, key) => {
  const a = i < 0 ? ~i : i;
  if (!arcId.has(a)) { arcId.set(a, out.arcs.length); out.arcs.push(a); out.sides.push([]); }
  const n = arcId.get(a);
  if (!out.sides[n].includes(key)) out.sides[n].push(key);
  return i < 0 ? ~n : n;
};
for (const k of keys) {
  const coords = feature(topo, merged[k]).geometry.coordinates;
  const areas = coords.map(p => ringArea(p[0]));
  const max = Math.max(...areas);
  const rings = [];
  merged[k].arcs.forEach((poly, i) => { if (areas[i] === max || areas[i] > 2.5) poly.forEach(r => rings.push(r.map(a => useArc(a, k)))); });
  (k[0] === '#' ? out.neutral : out.prov)[k[0] === '#' ? k.slice(1) : k] = rings;
}

/* Tramos: enteros en décimas de unidad, primer punto absoluto y el resto en diferencias */
const tf = topo.transform;
const decode = i => {
  if (!tf) return topo.arcs[i].map(p => [p[0], p[1]]);
  let x = 0, y = 0;
  return topo.arcs[i].map(d => [(x += d[0]) * tf.scale[0] + tf.translate[0], (y += d[1]) * tf.scale[1] + tf.translate[1]]);
};
const arcPts = out.arcs.map(decode);
out.arcs = arcPts.map(pts => {
  const o = []; let px = 0, py = 0;
  pts.forEach(([x, y], i) => { const X = Math.round(x * 10), Y = Math.round(y * 10); if (i && X === px && Y === py && i < pts.length - 1) return; o.push(X - px, Y - py); px = X; py = Y; });
  return o;
});

/* Punto interior más alejado de los bordes: ahí van el nombre y las tropas */
const ringPts = r => { const o = []; for (const a of r) { const s = a < 0 ? [...arcPts[~a]].reverse() : arcPts[a]; o.push(...(o.length ? s.slice(1) : s)); } return o; };
const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const pole = rings => {
  const big = rings.map(ringPts).sort((a, b) => ringArea(b) - ringArea(a))[0];
  const xs = big.map(p => p[0]), ys = big.map(p => p[1]);
  let bx = [Math.min(...xs), Math.max(...xs)], by = [Math.min(...ys), Math.max(...ys)], best = null;
  for (let pass = 0; pass < 4; pass++) {
    const nx = 28;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nx; j++) {
      const x = bx[0] + (bx[1] - bx[0]) * i / nx, y = by[0] + (by[1] - by[0]) * j / nx;
      if (!inside(x, y, big)) continue;
      let d = Infinity; for (let q = 0, w = big.length - 1; q < big.length; w = q++) d = Math.min(d, segDist(x, y, big[w], big[q]));
      if (!best || d > best[2]) best = [x, y, d];
    }
    const sx = (bx[1] - bx[0]) / nx, sy = (by[1] - by[0]) / nx;
    bx = [best[0] - sx, best[0] + sx]; by = [best[1] - sy, best[1] + sy];
  }
  return best.map(v => Math.round(v * 10) / 10);
};

const geo = {};
for (const p of PROVINCE_LIST) {
  const c = pt([p.city.lon, p.city.lat]).map(v => Math.round(v * 10) / 10);
  geo[p.id] = { c: pole(out.prov[p.id]), city: c, km2: Math.round(areaKm[p.id] / 100) / 10 };
}

/* Vecindades: dos provincias son vecinas si comparten frontera de longitud apreciable */
const len = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
const borders = {};
out.sides.forEach((s, i) => { if (s.length === 2 && s.every(k => k[0] !== '#')) { const k = [...s].sort().join('|'); borders[k] = (borders[k] || 0) + len(arcPts[i]); } });
const land = Object.entries(borders).filter(([, l]) => l > 2).map(([k]) => k.split('|')).sort((a, b) => a.join().localeCompare(b.join(), 'en'));
const coast = [...new Set(out.sides.map((s, i) => s.length === 1 && s[0][0] !== '#' ? s[0] : null).filter(Boolean))];
for (const [a, b] of SEA_LINKS) {
  for (const id of [a, b]) if (!coast.includes(id)) throw new Error('Ruta marítima sin costa: ' + id);
  if (land.some(l => l.includes(a) && l.includes(b))) throw new Error('Ruta marítima innecesaria: ' + a + ' ' + b);
}

const js = `/* Generado por herramientas/construir-mapa.mjs. No editar a mano.
   Geometría: Natural Earth (dominio público); límites interiores de la Guayana Francesa, IGN Admin Express (Licence Ouverte). Coordenadas en décimas de unidad, codificadas en diferencias. */
export const MAP = {
  w: ${out.w}, h: ${out.h},
  /* provincias: anillos → tramos (negativo = recorrido inverso) */
  prov: ${JSON.stringify(out.prov)},
  neutral: ${JSON.stringify(out.neutral)},
  /* a cada lado de cada tramo: una provincia, dos, o # si es territorio neutral */
  sides: ${JSON.stringify(out.sides)},
  geo: ${JSON.stringify(geo)},
  arcs: ${JSON.stringify(out.arcs)}
};
export const LAND_LINKS = ${JSON.stringify(land)};
`;
fs.writeFileSync(path.join(ROOT, 'src/datos/mapa.js'), js);
console.log(`Mapa ${out.w}×${out.h} · ${out.arcs.length} tramos · ${land.length} fronteras · ${(js.length / 1024).toFixed(0)} KB`);
const deg = {}; land.concat(SEA_LINKS).forEach(l => l.forEach(x => (deg[x] = (deg[x] || 0) + 1)));
console.log('Sin vecinos:', PROVINCE_LIST.filter(p => !deg[p.id]).map(p => p.id));
