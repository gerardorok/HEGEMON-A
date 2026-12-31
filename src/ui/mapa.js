/* Mapa: dibuja el estado territorial de la partida. No decide nada: lee el estado y avisa de los toques.
   Las fronteras nacionales se deducen de los tramos: un tramo es frontera si a cada lado manda un país distinto. */
import { MAP } from '../datos/mapa.js';
import { PROVINCES, PROVINCE_LIST, KEYS } from '../datos/provincias.js';
import { COUNTRIES } from '../datos/paises.js';
import * as M from '../motor/index.js';

const SEA = '#a9d8d3', INK = '#2b1a33', PAPER = '#ffffff', NEUTRAL = '#d9d3cf', WAR = '#c9302c', GOLD = '#ffc629';
const WORKS = { ext: '#0f7a52', fab: '#b8480f', pol: '#5a2a66' };
export const REL_COLORS = { yo: GOLD, aliado: '#1f9d6b', pacto: '#8ed6b8', neutral: '#f3efe6', tension: '#f2b09b', guerra: WAR };
const FONT = 'Asap, system-ui, sans-serif', SIGN = 'Londrina, "Arial Narrow", Impact, sans-serif';
const TAU = Math.PI * 2;

/* ───────── Geometría ───────── */
const ARC = MAP.arcs.map(a => { const o = new Float32Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { o[i] = (x += a[i]) / 10; o[i + 1] = (y += a[i + 1]) / 10; } return o; });
function trace(path, i, move) {
  const rev = i < 0, a = ARC[rev ? ~i : i], n = a.length / 2;
  for (let k = 0; k < n; k++) { const j = rev ? n - 1 - k : k; if (k === 0) { if (move) path.moveTo(a[2 * j], a[2 * j + 1]); } else path.lineTo(a[2 * j], a[2 * j + 1]); }
}
function ringsPath(rings) { const p = new Path2D(); for (const r of rings) { r.forEach((a, i) => trace(p, a, i === 0)); p.closePath(); } return p; }
const SHAPE = {};
for (const p of PROVINCE_LIST) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const r of MAP.prov[p.id]) for (const i of r) { const a = ARC[i < 0 ? ~i : i]; for (let k = 0; k < a.length; k += 2) { x0 = Math.min(x0, a[k]); x1 = Math.max(x1, a[k]); y0 = Math.min(y0, a[k + 1]); y1 = Math.max(y1, a[k + 1]); } }
  SHAPE[p.id] = { path: ringsPath(MAP.prov[p.id]), box: [x0, y0, x1, y1], c: MAP.geo[p.id].c, r: MAP.geo[p.id].c[2], city: MAP.geo[p.id].city, km2: MAP.geo[p.id].km2 };
}
const NEUTRAL_PATH = new Path2D(); for (const k in MAP.neutral) NEUTRAL_PATH.addPath(ringsPath(MAP.neutral[k]));
const COAST = new Path2D(); MAP.sides.forEach((s, i) => { if (s.length === 1) trace(COAST, i, true); });
const GRID = new Path2D(); for (let i = -60; i <= 80; i++) { GRID.moveTo(i * 120, -7200); GRID.lineTo(i * 120, 9600); GRID.moveTo(-7200, i * 120); GRID.lineTo(9600, i * 120); }

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const luma = h => { const [r, g, b] = hex(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const ease = t => 1 - (1 - t) ** 3;

export const radius = id => SHAPE[id].r;
export class MapView {
  constructor(canvas, { onTap }) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.onTap = onTap;
    this.scale = 0.3; this.x = 0; this.y = 0; this.pad = { l: 0, r: 0, t: 0, b: 0 };
    this.mode = 'politico'; this.sel = null; this.targets = null; this.orders = []; this.battles = []; this.flips = {}; this.anims = []; this.dirty = true;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.patterns = {}; this.risks = {}; this.flags = {}; this.works = false; this.pulses = []; this.last = 0;
    this.bindInput();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = t => { this.frame(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  resize() {
    const r = this.cv.getBoundingClientRect(); if (!r.width) return;
    this.dpr = Math.min(2, devicePixelRatio || 1); this.w = r.width; this.h = r.height;
    this.cv.width = Math.round(r.width * this.dpr); this.cv.height = Math.round(r.height * this.dpr);
    if (this.lastFocus) this.focus(...this.lastFocus, true);
    this.dirty = true;
  }

  /* ───────── Estado ───────── */
  setState(s, me, { events = null } = {}) {
    const before = this.fill && this.s ? { ...this.fill } : null, same = this.s && this.s.countries === s.countries;
    this.s = s; this.me = me;
    this.paint(); this.borders(); this.labels();
    if (events) this.play(events, before);
    else if (!same) { this.battles = s.log.filter(e => e.kind === 'batalla' && e.turn === s.turn - 1); this.flips = {}; this.anims = []; }
    this.dirty = true;
  }
  relation(c) {
    const { s, me } = this;
    if (!me || c === me) return c === me ? 'yo' : 'neutral';
    const r = M.rel(s, me, c);
    return r.war ? 'guerra' : r.treaty === 'alianza' ? 'aliado' : r.treaty === 'pacto' ? 'pacto' : r.trust < 36 ? 'tension' : 'neutral';
  }
  colorOf(c) { return this.mode === 'relaciones' ? REL_COLORS[this.relation(c)] : COUNTRIES[c].color; }
  paint() { this.fill = {}; for (const p of PROVINCE_LIST) this.fill[p.id] = this.colorOf(M.controller(this.s, p.id)); }
  setMode(m) { this.mode = m; if (this.s) this.paint(); this.dirty = true; }

  /* Contorno exterior de un grupo de provincias */
  set outline(ids) {
    this.edge = null; this.dirty = true; if (!ids) return;
    const set = new Set(ids); this.edge = new Path2D(); MAP.sides.forEach((sd, i) => { if (sd.filter(x => set.has(x)).length === 1) trace(this.edge, i, true); });
  }
  borders() {
    const s = this.s, b = this.lines = { prov: new Path2D(), nation: new Path2D(), old: new Path2D(), front: new Path2D() };
    MAP.sides.forEach((sd, i) => {
      if (sd.length < 2) return;
      if (sd[0][0] === '#' || sd[1][0] === '#') { if (sd[0][0] !== sd[1][0]) trace(b.nation, i, true); return; }
      const a = M.controller(s, sd[0]), c = M.controller(s, sd[1]);
      if (a !== c) { trace(b.nation, i, true); if (M.atWar(s, a, c)) trace(b.front, i, true); }
      else trace(PROVINCES[sd[0]].origin !== PROVINCES[sd[1]].origin ? b.old : b.prov, i, true);
    });
  }
  /* Nombre de cada país sobre su mayor territorio continuo, girado según su forma */
  labels() {
    const s = this.s; this.names = [];
    for (const c of M.aliveIds(s)) {
      const left = new Set(M.controlled(s, c)); let best = [], area = 0;
      while (left.size) {
        const first = left.values().next().value, group = [first]; left.delete(first); let a = 0;
        for (let i = 0; i < group.length; i++) { a += SHAPE[group[i]].km2; for (const n of M.NEIGHBORS[group[i]]) if (!n.sea && left.has(n.id)) { left.delete(n.id); group.push(n.id); } }
        if (a > area) { area = a; best = group; }
      }
      let sx = 0, sy = 0, w = 0; for (const p of best) { const q = SHAPE[p]; sx += q.c[0] * q.km2; sy += q.c[1] * q.km2; w += q.km2; }
      const cx = sx / w, cy = sy / w; let xx = 0, yy = 0, xy = 0;
      for (const p of best) { const q = SHAPE[p], dx = q.c[0] - cx, dy = q.c[1] - cy; xx += dx * dx * q.km2; yy += dy * dy * q.km2; xy += dx * dy * q.km2; }
      const d = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy), l1 = (xx + yy) / 2 + d, l2 = (xx + yy) / 2 - d;
      let ang = best.length > 2 && l1 > 5 * Math.max(l2, 1) ? 0.5 * Math.atan2(2 * xy, xx - yy) : 0;
      if (ang > 1.45) ang -= Math.PI;
      const near = best.map(p => SHAPE[p]).sort((a, b) => Math.hypot(a.c[0] - cx, a.c[1] - cy) - a.r * 0.6 - Math.hypot(b.c[0] - cx, b.c[1] - cy) + b.r * 0.6)[0];
      const long = 2 * Math.sqrt((ang ? l1 : Math.min(l1, xx)) / w) * 1.7 + near.r * 1.4, wide = Math.sqrt(Math.max(0, ang ? l2 : yy) / w) * 1.2 + near.r * 0.5;
      this.names.push({ c, text: COUNTRIES[c].name, x: ang ? cx : (cx + near.c[0]) / 2, y: ang ? cy : (cy + near.c[1]) / 2, ang, long, wide, size: Math.min(46, 7 + Math.sqrt(w) * 0.85) });
    }
  }

  /* ───────── Animación de lo que acaba de ocurrir ───────── */
  play(events, before) {
    const now = performance.now(), fights = events.filter(e => e.kind === 'batalla');
    this.battles = fights; this.flips = {}; this.anims = [];
    if (this.calm) return;
    const step = Math.min(240, 1500 / Math.max(1, fights.length)), at = {};
    fights.forEach((e, i) => { e._t = now + i * step; at[e.prov] = e; this.anims.push({ kind: 'clash', e, t: e._t + 330, d: 900 }); });
    for (const p of PROVINCE_LIST) if (before && before[p.id] !== this.fill[p.id]) {
      const e = at[p.id], from = e ? SHAPE[e.parts[0].from].c : SHAPE[p.id].c, sh = SHAPE[p.id];
      /* La mancha entra por el lado de la ofensiva */
      const dx = from[0] - sh.c[0], dy = from[1] - sh.c[1], k = e ? Math.min(1, sh.r * 1.4 / (Math.hypot(dx, dy) || 1)) : 0;
      this.flips[p.id] = { old: before[p.id], x: sh.c[0] + dx * k, y: sh.c[1] + dy * k, t: (e ? e._t + 300 : now), d: 560, r: Math.hypot(sh.box[2] - sh.box[0], sh.box[3] - sh.box[1]) };
    }
  }

  /* ───────── Cámara ───────── */
  view() { return [this.pad.l, this.pad.t, this.w - this.pad.r, this.h - this.pad.b]; }
  focus(ids, margin = 1.25, instant = false) {
    this.lastFocus = [ids, margin];
    let b = [1e9, 1e9, -1e9, -1e9]; for (const p of ids) { const q = SHAPE[p].box; b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }
    const [vx0, vy0, vx1, vy1] = this.view(), vw = Math.max(80, vx1 - vx0), vh = Math.max(80, vy1 - vy0);
    const k = this.clampScale(Math.min(vw / ((b[2] - b[0]) * margin), vh / ((b[3] - b[1]) * margin)));
    this.fly({ scale: k, x: (vx0 + vx1) / 2 - (b[0] + b[2]) / 2 * k, y: (vy0 + vy1) / 2 - (b[1] + b[3]) / 2 * k }, instant);
  }
  fly(to, instant) {
    if (instant || this.calm) { Object.assign(this, to); this.cam = null; } else this.cam = { from: { scale: this.scale, x: this.x, y: this.y }, to, t: performance.now(), d: 480 };
    this.dirty = true;
  }
  /* Mueve la cámara lo justo para que una provincia no quede debajo de un panel */
  reveal(id) {
    const [x, y] = this.toScreen(SHAPE[id].c), [a, b, c, d] = this.view(), m = Math.min(60, (d - b) / 3); if (x > a + m && x < c - m && y > b + m && y < d - m) return;
    this.fly({ scale: this.scale, x: this.x + (a + c) / 2 - x, y: this.y + (b + d) / 2 - y }); this.lastFocus = null;
  }
  clampScale(k) { return Math.max(0.12, Math.min(7, k)); }
  zoom(f, px, py) {
    const [a, b, c, d] = this.view(); px ??= (a + c) / 2; py ??= (b + d) / 2;
    const k = this.clampScale(this.scale * f), q = k / this.scale;
    this.x = px - (px - this.x) * q; this.y = py - (py - this.y) * q; this.scale = k; this.cam = null; this.lastFocus = null; this.limit(); this.dirty = true;
  }
  limit() {
    const [a, b, c, d] = this.view(), W = MAP.w * this.scale, H = MAP.h * this.scale, m = 90;
    this.x = Math.min(c - m, Math.max(a + m - W, this.x)); this.y = Math.min(d - m, Math.max(b + m - H, this.y));
  }
  bindInput() {
    const cv = this.cv, pts = new Map(); let moved = 0, pinch = 0;
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e)); if (pts.size === 1) moved = 0; pinch = 0; });
    cv.addEventListener('pointermove', e => {
      const p = pos(e), old = pts.get(e.pointerId); if (!old) return;
      if (pts.size === 1) {
        moved += Math.hypot(p[0] - old[0], p[1] - old[1]);
        if (moved > 7) { this.x += p[0] - old[0]; this.y += p[1] - old[1]; this.cam = null; this.lastFocus = null; this.limit(); this.dirty = true; }
        pts.set(e.pointerId, p);
      } else if (pts.size === 2) {
        moved = 99; pts.set(e.pointerId, p); const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pinch = d;
      }
    });
    const end = e => { if (!pts.has(e.pointerId)) return; const one = pts.size === 1; pts.delete(e.pointerId); pinch = 0; if (one && moved <= 7 && e.type === 'pointerup') this.onTap(this.hit(...pos(e))); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), ...p); }, { passive: false });
  }
  spotOf(id) { return this.toScreen(SHAPE[id].c); }
  toScreen([x, y]) { return [x * this.scale + this.x, y * this.scale + this.y]; }
  hit(px, py) {
    const x = (px - this.x) / this.scale, y = (py - this.y) / this.scale; this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const id in SHAPE) { const q = SHAPE[id], b = q.box; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && this.ctx.isPointInPath(q.path, x, y)) return id; }
    /* Países diminutos: vale tocar cerca */
    let best = null, d = 24; for (const id in SHAPE) { const [sx, sy] = this.toScreen(SHAPE[id].c), k = Math.hypot(sx - px, sy - py) - SHAPE[id].r * this.scale; if (k < d) { d = k; best = id; } }
    return best;
  }

  /* ───────── Dibujo ───────── */
  hatch(key, color, bg, w = 9) {
    const id = key + color + bg; if (this.patterns[id]) return this.patterns[id];
    const n = w * 2, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, n, n); }
    g.strokeStyle = color; g.lineWidth = 6; for (const o of [-n, 0, n]) { g.beginPath(); g.moveTo(o - 2, n + 2); g.lineTo(o + n + 2, -2); g.stroke(); }
    return (this.patterns[id] = this.ctx.createPattern(c, 'repeat'));
  }
  frame(t) {
    if (this.cam) { const k = Math.min(1, (t - this.cam.t) / this.cam.d), e = ease(Math.max(0, k)), { from, to } = this.cam; for (const q of ['scale', 'x', 'y']) this[q] = from[q] + (to[q] - from[q]) * e; if (k >= 1) this.cam = null; this.dirty = true; }
    if (this.anims.length || Object.keys(this.flips).length) this.dirty = true;
    if (!this.s || !this.w) return;
    if (this.dirty) { this.dirty = false; this.last = t; return this.draw(t); }
    /* Si lo único que se mueve son los avisos que laten, se laten sobre una copia del mapa ya pintado: 16 veces por segundo y sin gastar batería */
    if (!this.pulses.length || this.calm || t - this.last < 60) return;
    if (!this.still) { this.dirty = true; return; }
    this.last = t; this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.drawImage(this.still, 0, 0); this.beat(t);
  }
  draw(t) {
    const { ctx: g, s, scale: k, dpr } = this, px = 1 / k;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = SEA; g.fillRect(0, 0, this.w, this.h);
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * this.x, dpr * this.y); g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = px; g.stroke(GRID);
    /* Espuma: tres orlas claras junto a la costa */
    for (const [w, a] of [[17, 0.3], [9, 0.4], [4, 0.6]]) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w * Math.min(px, 4) * Math.min(1.6, Math.max(0.6, k * 1.6)); g.stroke(COAST); }
    g.fillStyle = NEUTRAL; g.fill(NEUTRAL_PATH); 

    for (const id in SHAPE) {
      const q = SHAPE[id], f = this.flips[id];
      let color = this.fill[id];
      if (f) {
        const e = Math.min(1, Math.max(0, (t - f.t) / f.d));
        if (e >= 1) delete this.flips[id];
        else {
          g.fillStyle = f.old; g.fill(q.path);
          if (e > 0) { g.save(); g.clip(q.path); g.beginPath(); g.arc(f.x, f.y, f.r * ease(e), 0, TAU); g.fillStyle = color; g.fill(); g.lineWidth = 3 * px; g.strokeStyle = PAPER; g.stroke(); g.restore(); }
          continue;
        }
      }
      g.fillStyle = color; g.fill(q.path);
    }
    const shift = new DOMMatrix().scale(px);
    for (const p of PROVINCE_LIST) {
      if (this.flips[p.id]) continue; const v = s.provinces[p.id];
      if (v.occupier) { const h = this.hatch('ocupa', this.colorOf(v.owner), null); h.setTransform(shift); g.save(); g.globalAlpha = 0.85; g.fillStyle = h; g.fill(SHAPE[p.id].path); g.restore(); }
      /* En disputa: cerco rojo por dentro, para que se siga viendo quién manda y a quién pertenecía */
      if (M.isDisputed(s, p.id)) { g.save(); g.clip(SHAPE[p.id].path); g.strokeStyle = WAR; g.lineWidth = Math.min(16, SHAPE[p.id].r * k * 0.5) * px; g.globalAlpha = 0.8; g.stroke(SHAPE[p.id].path); g.restore(); }
    }
    g.strokeStyle = 'rgba(43,26,51,.28)'; g.lineWidth = Math.min(1, 0.5 + k * 0.4) * px; g.stroke(this.lines.prov);
    g.setLineDash([2.5 * px, 3.5 * px]); g.strokeStyle = 'rgba(43,26,51,.85)'; g.lineWidth = 1.4 * px; g.stroke(this.lines.old); g.setLineDash([]);
    g.strokeStyle = INK; g.lineWidth = 0.9 * px; g.stroke(COAST);
    g.strokeStyle = PAPER; g.lineWidth = Math.min(4.2, 1.8 + k * 1.6) * px; g.stroke(this.lines.nation); g.strokeStyle = INK; g.lineWidth = Math.min(2, 0.8 + k * 0.8) * px; g.stroke(this.lines.nation);
    g.strokeStyle = WAR; g.lineWidth = Math.min(6, 3 + k * 2) * px; g.stroke(this.lines.front); g.strokeStyle = PAPER; g.lineWidth = 1.2 * px; g.setLineDash([5 * px, 5 * px]); g.stroke(this.lines.front); g.setLineDash([]);

    if (this.targets) for (const id in this.targets) { g.strokeStyle = this.targets[id] === 'ataque' ? WAR : PAPER; g.lineWidth = 2.5 * px; g.setLineDash([4 * px, 4 * px]); g.stroke(SHAPE[id].path); g.setLineDash([]); }
    if (this.edge) { g.strokeStyle = INK; g.lineWidth = 7 * px; g.stroke(this.edge); g.strokeStyle = PAPER; g.lineWidth = 4 * px; g.stroke(this.edge); }
    if (this.sel) { g.strokeStyle = PAPER; g.lineWidth = 6 * px; g.stroke(SHAPE[this.sel].path); g.strokeStyle = INK; g.lineWidth = 2.5 * px; g.stroke(SHAPE[this.sel].path); }

    /* Desde aquí, en píxeles de pantalla */
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawNames(g); const marks = this.drawPlaces(g, t); this.drawArrows(g, t); this.drawTroops(g, t, ...marks); this.drawAnims(g, t);
    if (!this.pulses.length) return;
    if (!this.calm && !this.cam && !this.anims.length && !Object.keys(this.flips).length) { const c = (this.still ??= document.createElement('canvas')); if (c.width !== this.cv.width || c.height !== this.cv.height) { c.width = this.cv.width; c.height = this.cv.height; } c.getContext('2d').drawImage(this.cv, 0, 0); }
    this.beat(t);
  }
  /* Cercos que laten: capitales amenazadas y provincias que se pueden perder */
  beat(t) {
    const g = this.ctx, a = this.calm ? 0.4 : (t / 1200) % 1; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.lineWidth = 3; g.strokeStyle = `rgba(201,48,44,${1 - a})`;
    for (const [x, y, w, h] of this.pulses) { const e = 1 + a * 9; g.beginPath(); g.roundRect(x - w / 2 - e, y - h / 2 - e, w + 2 * e, h + 2 * e, 7 + a * 8); g.stroke(); }
  }
  drawNames(g) {
    const k = this.scale, fw = this.flagSize() + 6, fh = this.flagSize() * 2 / 3 + 6, flags = k > 0.14 ? M.aliveIds(this.s).map(c => this.toScreen(SHAPE[M.CAPITAL[c]].city)) : []; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const n of this.names) {
      const size = Math.min(38, n.size * k * 1.35); n.box = null; if (size < 8.5 || n.size * k > 62) continue;
      let [x, y] = this.toScreen([n.x, n.y]); if (x < -200 || y < -100 || x > this.w + 200 || y > this.h + 100) continue;
      let fs = Math.max(12, size * 1.2); g.font = `900 ${fs}px ${SIGN}`; g.letterSpacing = fs * 0.03 + 'px';
      const text = n.text; let w = g.measureText(text).width; const room = n.long * k * 1.05;
      if (w > room) { g.letterSpacing = '0px'; w = g.measureText(text).width; if (w > room) { fs *= room / w; g.font = `900 ${fs}px ${SIGN}`; } }
      /* El nombre se aparta de las banderas. Si el país es tan pequeño que no hay sitio para los dos, basta la bandera */
      const half = Math.min(w, room) / 2, c = Math.cos(n.ang), s = Math.sin(n.ang), hits = (X, Y) => flags.reduce((a, [fx, fy]) => { const dx = fx - X, dy = fy - Y, u = half + fw / 2 - Math.abs(dx * c + dy * s), v = fs * 0.42 + fh / 2 - Math.abs(dy * c - dx * s); return a + (u > 0 && v > 0 ? Math.min(u, v) : 0); }, 0);
      if (hits(x, y) > 0) {
        let best = null; for (const d of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) { const X = x - s * d * fs, Y = y + c * d * fs, h = hits(X, Y); if (h < 2 && (!best || Math.abs(d) < Math.abs(best[2]))) best = [X, Y, d]; }
        if (best && Math.abs(best[2]) * fs < n.wide * k) [x, y] = best; else if (fs < 20) continue;
      }
      if (fs >= 10) {
        n.box = [x, y, half, fs * 0.42];
        const base = this.colorOf(n.c), dark = luma(base) > 0.42;
        g.save(); g.translate(x, y); g.rotate(n.ang); g.lineJoin = 'round'; g.lineWidth = Math.max(2.5, fs * 0.2); g.strokeStyle = base; g.globalAlpha = 0.75; g.strokeText(text, 0, 0); g.globalAlpha = 1; g.fillStyle = dark ? INK : PAPER; g.fillText(text, 0, 0); g.restore();
      }
    }
    g.letterSpacing = '0px';
  }
  /* Ofensivas del turno anterior (sólidas) y órdenes propias pendientes (discontinuas) */
  drawArrows(g, t) {
    for (const e of this.battles) for (const p of e.parts) {
      const grow = e._t ? Math.min(1, Math.max(0, (t - e._t) / 330)) : 1; if (!grow) continue;
      this.arrow(g, SHAPE[p.from].c, SHAPE[e.prov].c, COUNTRIES[p.c].color, { grow, alpha: e._t && t - e._t < 1500 ? 1 : 0.6, width: 4 + Math.min(7, p.n * 0.3), stop: !e.win });
    }
    for (const o of this.orders) if (o.t === 'atacar' || o.t === 'mover') this.arrow(g, SHAPE[o.from].c, SHAPE[o.to].c, o.t === 'atacar' ? WAR : PAPER, { grow: 1, alpha: 1, width: 4.5, dash: true, n: o.n });
  }
  arrow(g, a, b, color, { grow, alpha, width, dash, stop, n }) {
    let [x0, y0] = this.toScreen(a), [x1, y1] = this.toScreen(b); const L = Math.hypot(x1 - x0, y1 - y0); if (L < 14) return;
    const cut = Math.min(12, L * 0.18), ux = (x1 - x0) / L, uy = (y1 - y0) / L; x0 += ux * cut; y0 += uy * cut; x1 -= ux * cut; y1 -= uy * cut;
    const mx = (x0 + x1) / 2 - uy * L * 0.13, my = (y0 + y1) / 2 + ux * L * 0.13, at = q => [(1 - q) ** 2 * x0 + 2 * q * (1 - q) * mx + q * q * x1, (1 - q) ** 2 * y0 + 2 * q * (1 - q) * my + q * q * y1];
    const [ex, ey] = at(grow), [bx, by] = at(Math.max(0, grow - 0.08)), an = Math.atan2(ey - by, ex - bx), hd = Math.min(15, 6 + width) * Math.min(1, L / 40);
    g.save(); g.globalAlpha = alpha; g.lineCap = 'butt'; const line = new Path2D(); line.moveTo(x0, y0); for (let q = 0.1; q < grow - 0.05; q += 0.1) line.lineTo(...at(q)); line.lineTo(ex - Math.cos(an) * hd * 0.8, ey - Math.sin(an) * hd * 0.8);
    const head = new Path2D(); head.moveTo(ex, ey); head.lineTo(ex - Math.cos(an - 0.5) * hd * 1.35, ey - Math.sin(an - 0.5) * hd * 1.35); head.lineTo(ex - Math.cos(an + 0.5) * hd * 1.35, ey - Math.sin(an + 0.5) * hd * 1.35); head.closePath();
    const out = color === PAPER ? INK : PAPER; width *= Math.min(1, L / 45);
    if (dash) g.setLineDash([7, 4]); g.strokeStyle = out; g.lineWidth = width + 2.5; g.stroke(line); g.strokeStyle = color; g.lineWidth = width; g.stroke(line); g.setLineDash([]);
    g.lineWidth = 2.5; g.strokeStyle = out; g.stroke(head); g.fillStyle = color; g.fill(head);
    if (stop && grow >= 1) { const [qx, qy] = at(0.55); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(qx - 5, qy - 5); g.lineTo(qx + 5, qy + 5); g.moveTo(qx + 5, qy - 5); g.lineTo(qx - 5, qy + 5); g.stroke(); }
    if (n) { const [qx, qy] = at(0.5); g.beginPath(); g.arc(qx, qy, 10, 0, TAU); g.fillStyle = INK; g.fill(); g.fillStyle = PAPER; g.font = `700 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, qx, qy + 0.5); }
    g.restore();
  }
  /* Cuánto pisa una caja los nombres de país ya colocados */
  overName(X, Y, w, h) {
    let k = 0;
    for (const n of this.names) if (n.box) {
      const dx = X - n.box[0], dy = Y - n.box[1], c = Math.cos(n.ang), s = Math.sin(n.ang), u = Math.abs(dx * c + dy * s) - n.box[2] - w / 2, v = Math.abs(dy * c - dx * s) - n.box[3] - h / 2;
      if (u < 0 && v < 0) k += Math.min(-u, -v);
    }
    return k;
  }
  /* Ficha de tropas: dentro de su provincia, en el hueco que menos tape nombres, capitales y otras fichas */
  spot(q, w, h, taken) {
    const r = q.r * this.scale, [x, y] = this.toScreen(q.c); let best = [x, y], cost = 1e9;
    for (let i = 0; i < 17; i++) {
      const d = i === 0 ? 0 : (i < 9 ? 0.45 : 0.85) * r, a = i * TAU / 8 + 0.4, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d; let k = d / 40;
      k += this.overName(X, Y, w, h);
      for (const b of taken) { const u = Math.abs(X - b[0]) - (w + b[2]) / 2, v = Math.abs(Y - b[1]) - (h + b[3]) / 2; if (u < 0 && v < 0) k += 1.5 * Math.min(-u, -v); }
      if (k < cost) { cost = k; best = [X, Y]; }
    }
    return best;
  }
  /* Capitales y llaves. Devuelve qué fichas de tropas hay que pintar y qué huecos están ocupados */
  drawPlaces(g, t) {
    const { s, scale: k, me } = this, taken = [], fw = this.flagSize(); this.pulses = [];
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const seen = [];
    for (const p of PROVINCE_LIST) {
      const q = SHAPE[p.id], [x, y] = this.toScreen(q.c); if (x < -60 || y < -60 || x > this.w + 60 || y > this.h + 60) continue;
      const v = s.provinces[p.id], c = v.occupier || v.owner, r = q.r * k, rel = this.relation(c), hot = c === me || rel === 'guerra' || p.id === this.sel;
      const cap = p.tags.includes('capital'), [cx, cy] = this.toScreen(q.city);
      if (cap && k > 0.14) {
        const danger = c === p.origin && M.NEIGHBORS[p.id].some(n => M.atWar(s, c, M.controller(s, n.id)));
        if (danger) this.pulses.push([cx, cy, fw + 4, fw * 2 / 3 + 4]);
        this.banner(g, c, cx, cy, fw, danger);
      } else if (KEYS[p.id] && k > 0.14) this.gem(g, cx, cy, Math.min(7, 3.5 + k * 3));
      if (cap && KEYS[p.id] && k > 0.3) this.gem(g, cx + 20, cy, 5);
      if ((cap || KEYS[p.id]) && k > 0.14) taken.push([cx, cy, cap ? 30 : 16, cap ? 21 : 16]);
      if (me && !s.past && (!this.works || c === me) && (r > 12 || (hot && r > 5) || this.risks[p.id])) seen.push({ p, q, v, c, r, rel, hot: hot + !!this.risks[p.id] });
    }
    return [seen.sort((a, b) => b.hot - a.hot), taken];
  }
  drawTroops(g, t, seen, taken) {
    const { me } = this; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const { p, q, v, c, r, rel } of seen) {
      const risk = c === me && this.risks[p.id], big = risk ? 1 : Math.min(1.15, Math.max(0.72, r / 20)), w = 12 + String(v.troops).length * 6.5, mine = c === me || rel === 'guerra', tall = risk ? 38 : 17 * big, wide = risk ? 46 : w * big;
      let [x, y] = this.spot(q, wide, tall, taken); taken.push([x, y, wide, tall]);
      /* En peligro: debajo de las tropas, la probabilidad de conservarla */
      if (risk) {
        y -= 9; this.pulses.push([x, y + 9.5, 46, 37]);
        g.beginPath(); g.roundRect(x - 22, y + 10, 44, 17, 5); g.fillStyle = PAPER; g.fill(); g.lineWidth = 2; g.strokeStyle = WAR; g.stroke(); g.fillStyle = WAR; g.font = `800 12px ${FONT}`; g.fillText(risk, x, y + 19);
      }
      g.save(); g.translate(x, y); g.scale(big, big); g.beginPath(); g.roundRect(-w / 2, -8.5, w, 17, 4);
      g.fillStyle = c === me ? INK : rel === 'guerra' ? WAR : PAPER; g.fill(); g.lineWidth = 1.3; g.strokeStyle = mine ? PAPER : INK; g.stroke();
      g.fillStyle = mine ? PAPER : INK; g.font = `800 12px ${FONT}`; g.fillText(v.troops, 0, 0.5); g.restore();
      if (this.works && this.scale > 0.45 && c === me && v.owner === me) { this.plots(g, p.id, x, y + 17); continue; }
      if (r > 40 && !risk) { g.font = `600 ${Math.min(15, 9 + r * 0.05)}px ${FONT}`; const tw = g.measureText(p.name).width; if (p.id !== this.sel && this.overName(x, y + 20, tw, 12) > 2) continue; g.lineWidth = 3; g.strokeStyle = this.fill[p.id]; const dark = luma(this.fill[p.id]) > 0.42; g.strokeText(p.name, x, y + 20); g.fillStyle = dark ? INK : PAPER; g.fillText(p.name, x, y + 20); }
    }
  }
  flagSize() { return Math.min(27, 11 + this.scale * 13); }
  /* Bandera de quien manda en esa capital: si cambia de manos, cambia la bandera */
  banner(g, c, x, y, w, danger) { const h = w * 2 / 3, im = this.flags[c], b = danger ? 3 : 2; g.fillStyle = danger ? WAR : PAPER; g.fillRect(x - w / 2 - b, y - h / 2 - b, w + 2 * b, h + 2 * b); if (im) g.drawImage(im, x - w / 2, y - h / 2, w, h); else { g.fillStyle = COUNTRIES[c].color; g.fillRect(x - w / 2, y - h / 2, w, h); } g.lineWidth = 1; g.strokeStyle = INK; g.strokeRect(x - w / 2 - b, y - h / 2 - b, w + 2 * b, h + 2 * b); }
  /* Con Producción abierta: un cuadro por hueco, lleno si ya hay obra, blanco si está libre y punteado si se ordenó ahora */
  plots(g, id, x, y) {
    const built = this.s.provinces[id].works, plan = this.orders.filter(o => o.t === 'construir' && o.prov === id).map(o => o.work), n = M.slotsOf(id), d = 11;
    for (let i = 0; i < n; i++) { const X = x + (i - (n - 1) / 2) * (d + 3) - d / 2, w = built[i] ?? plan[i - built.length]; g.beginPath(); g.roundRect(X, y - d / 2, d, d, 3); g.fillStyle = w && i < built.length ? WORKS[w] : PAPER; g.fill(); g.lineWidth = w ? 2 : 1.3; g.strokeStyle = w ? (i < built.length ? PAPER : WORKS[w]) : INK; g.stroke(); }
  }
  gem(g, x, y, r) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke(); g.fillStyle = GOLD; g.fill(); }
  drawAnims(g, t) {
    this.anims = this.anims.filter(a => t < a.t + a.d);
    for (const a of this.anims) {
      if (t < a.t) continue; const q = (t - a.t) / a.d, [x, y] = this.toScreen(SHAPE[a.e.prov].c);
      g.save(); g.globalAlpha = 1 - q; g.strokeStyle = a.e.win ? PAPER : INK; g.lineWidth = 3; for (let i = 0; i < 8; i++) { const w = i * TAU / 8 + 0.3, r0 = 8 + q * 14, r1 = r0 + 9 * (1 - q); g.beginPath(); g.moveTo(x + Math.cos(w) * r0, y + Math.sin(w) * r0); g.lineTo(x + Math.cos(w) * r1, y + Math.sin(w) * r1); g.stroke(); }
      if (a.e.attacker === this.me || a.e.defender === this.me) { const lost = a.e.attacker === this.me ? a.e.sent - a.e.attackersLeft : a.e.held - a.e.defendersLeft; if (lost) { g.font = `800 17px ${FONT}`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = PAPER; g.fillStyle = WAR; g.strokeText('−' + lost, x, y - 18 - q * 16); g.fillText('−' + lost, x, y - 18 - q * 16); } }
      g.restore();
    }
  }
}
/* Estado territorial de un turno pasado, reconstruido con el historial de las provincias */
export function mapAt(s, turn) {
  const p = {};
  for (const id in s.provinces) {
    const h = [...s.provinces[id].history].reverse().find(x => x.turn <= turn);
    p[id] = { ...s.provinces[id], owner: h ? h.owner : PROVINCES[id].origin, occupier: h ? h.occupier : null, battleTurn: -9 };
  }
  for (const e of s.log) if (e.kind === 'batalla' && e.turn === turn) p[e.prov].battleTurn = turn;
  const c = {}; for (const id in s.countries) c[id] = { ...s.countries[id], alive: Object.values(p).some(x => (x.occupier || x.owner) === id) };
  /* De un turno pasado solo se conoce el territorio: ni tropas ni guerras vigentes */
  const rel = {}; for (const k in s.relations) rel[k] = { ...s.relations[k], war: null };
  return { ...s, past: true, turn, provinces: p, countries: c, relations: rel };
}
