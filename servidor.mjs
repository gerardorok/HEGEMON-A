/* Servidor de Hegemonía: entrega el juego y lleva las salas en línea. Solo Node, sin dependencias: `node servidor.mjs`.
   PORT puerto (8080) · HOST interfaz (todas) · SALAS carpeta donde guarda las partidas (.salas; vacía = no guarda) · PROXY=1 si delante hay un proxy que añade X-Forwarded-For
   Las personas mandan peticiones normales (POST) y reciben los avisos por una sola conexión abierta (eventos del servidor, SSE). Cada aviso dice en qué punto va la sala; la partida se pide aparte, comprimida. */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzip, gzipSync } from 'node:zlib';
import { randomBytes, randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Room } from './src/partida/sala.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), BODY = 64 * 1024, MAX_ROOMS = 300, LETTERS = 'BCDFGHJKLMNPQRSTVWXYZ23456789';      // sin vocales ni signos que se confundan
const key = () => randomBytes(18).toString('hex');

export function serve({ port = 8080, host, dir = '', proxy = false, page = path.join(ROOT, 'jugar.html'), beat = 20e3 } = {}) {
  const rooms = new Map(), lines = new Map(), dirty = new Set(), hits = new Map();      // lines: conexiones abiertas de cada persona
  const html = fs.readFileSync(page), zipped = gzipSync(html), now = () => Date.now();

  /* ── Guardado ── un archivo por sala, con el cambio hecho de golpe para que un corte no lo deje a medias */
  const fileOf = code => path.join(dir, code + '.json');
  function store(code) { if (!dir) return; const r = rooms.get(code); if (!r) return fs.rmSync(fileOf(code), { force: true }); fs.writeFileSync(fileOf(code) + '.tmp', r.save(), { mode: 0o600 }); fs.renameSync(fileOf(code) + '.tmp', fileOf(code)); }
  const flush = () => { for (const c of dirty) try { store(c); } catch (e) { console.error(`No se pudo guardar la sala ${c}: ${e.message}`); } dirty.clear(); };
  if (dir) { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); for (const f of fs.readdirSync(dir)) if (/^[A-Z0-9]{5}\.json$/.test(f)) try { const r = Room.load(fs.readFileSync(path.join(dir, f), 'utf8'), key, now()); if (r) rooms.set(r.code, r); } catch (e) { console.error(`Sala ilegible, ${f}: ${e.message}`); } }

  /* ── Avisos ── */
  const send = (res, kind, data) => res.write(`event: ${kind}\ndata: ${JSON.stringify(data)}\n\n`);
  function tell(r) { dirty.add(r.code); for (const x of r.seats) for (const res of lines.get(x.token) ?? []) send(res, 'sala', r.view(x, now())); }
  /* Hace algo en una sala y corta la línea de quien ya no esté en ella */
  function within(r, fn, why = () => 'fuera') { const had = r.seats.map(x => x.token), out = fn(); for (const t of had) if (!r.seat(t)) cut(t, why(t)); return out; }
  function cut(token, why) { for (const res of lines.get(token) ?? []) { send(res, 'fuera', { why }); res.end(); } lines.delete(token); }

  /* ── Frenos ── tantas peticiones por minuto desde una misma dirección; crear salas y probar códigos cuesta más */
  const who = req => (proxy && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
  function slow(req, cost) { const k = who(req), t = now(), h = hits.get(k); if (!h || t - h.t > 60e3) { hits.set(k, { t, n: cost }); return false; } h.n += cost; return h.n > 1500; }

  const reply = (req, res, status, body) => {
    const text = JSON.stringify(body), head = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
    if (text.length < 2000 || !/\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) { res.writeHead(status, head); return res.end(text); }
    gzip(text, { level: 4 }, (e, z) => { if (e) { res.writeHead(500); return res.end(); } res.writeHead(status, { ...head, 'content-encoding': 'gzip', vary: 'accept-encoding' }); res.end(z); });
  };
  const read = req => new Promise((ok, no) => {
    let size = 0; const parts = []; req.on('data', d => { if ((size += d.length) > BODY) { no(Object.assign(new Error('Petición demasiado grande.'), { status: 413 })); parts.length = 0; } else parts.push(d); }); req.on('error', no);
    req.on('end', () => { try { const x = size ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}; if (!x || typeof x !== 'object' || Array.isArray(x)) throw 0; ok(x); } catch { no(Object.assign(new Error('Petición no válida.'), { status: 400 })); } });
  });
  const no = (status, error) => ({ status, body: { ok: false, error } });
  function create(d) {
    if (rooms.size >= MAX_ROOMS) return no(503, 'El servidor está lleno. Prueba más tarde.');
    let code; do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
    const r = new Room({ code, open: d.open === true, difficulty: d.difficulty, setup: d.setup, key, now: now() }); rooms.set(code, r); dirty.add(code); return r.join(d.name, d.c, now());
  }

  async function api(req, res, url) {
    const [, , , code, what] = url.pathname.split('/'), post = req.method === 'POST', t = now();
    if (post && !/^application\/json\b/.test(req.headers['content-type'] ?? '')) return reply(req, res, 415, { ok: false, error: 'Petición no válida.' });      // una página ajena no puede mandar esto sin permiso
    if (slow(req, post && (!code || what === 'entrar') ? 50 : 1)) return reply(req, res, 429, { ok: false, error: 'Demasiadas peticiones. Espera un minuto.' });
    if (!code) {
      if (post) { const a = create(await read(req)); return reply(req, res, a.status, a.body); }
      return reply(req, res, 200, { juego: 'hegemonia', salas: [...rooms.values()].filter(r => r.open && !r.playing && r.seats.some(x => x.on) && r.seats.length < 12).slice(0, 50).map(r => r.face(t)) });
    }
    const r = rooms.get(code.toUpperCase()); if (!r) return reply(req, res, 404, { ok: false, error: 'Esa sala no existe o ya se cerró.' });
    if (post && what === 'entrar') { const d = await read(req), a = r.join(d.name, d.c, t); tell(r); return reply(req, res, a.status, a.body); }
    const token = what === 'eventos' ? url.searchParams.get('t') : /^Bearer (\w+)$/.exec(req.headers.authorization ?? '')?.[1], x = r.seat(token);
    if (!x) return !post && !what ? reply(req, res, 200, r.face(t)) : reply(req, res, 401, { ok: false, error: 'Ya no estás en esa sala.' });
    if (!post && what === 'eventos') {
      res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' }); res.write('retry: 2000\n\n');
      const l = lines.get(token) ?? lines.set(token, new Set()).get(token); if (l.size >= 4) { const old = l.values().next().value; l.delete(old); old.end(); } l.add(res);
      req.on('close', () => { l.delete(res); if (!l.size && lines.get(token) === l) { lines.delete(token); if (r.seats.includes(x)) { r.online(x, false, now()); tell(r); } } });
      r.online(x, true, t); return tell(r);
    }
    if (!post) return what === 'partida' && r.playing && x.c ? reply(req, res, 200, r.game(x)) : reply(req, res, 404, { ok: false, error: 'No hay partida en marcha.' });
    const d = await read(req), before = r.rev, peeks = r.seats.map(y => y.peek).join(), a = within(r, () => r.act(x, what, d, t), k => (k === token ? 'salida' : 'sacada'));
    if (r.rev !== before || what === 'mensaje' || peeks !== r.seats.map(y => y.peek).join()) tell(r); else dirty.add(r.code);
    /* La respuesta a un mando trae ya la partida al día: no hay que esperar al aviso */
    reply(req, res, a.status, what === 'mando' && a.status === 200 ? { ...a.body, game: r.game(x) } : a.body); step(r);
  }
  function step(r) { try { if (within(r, () => r.tick(now()))) tell(r); } catch (e) { console.error(`Sala ${r.code}:`, e); } }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/salas' || url.pathname.startsWith('/api/salas/')) return void api(req, res, url).catch(e => { if (!e.status) console.error(e); if (!res.headersSent) reply(req, res, e.status ?? 500, { ok: false, error: e.status ? e.message : 'El servidor tropezó. Inténtalo otra vez.' }); });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    if (url.pathname === '/salud') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('bien'); }
    if (!['/', '/index.html', '/jugar.html'].includes(url.pathname)) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Aquí no hay nada. El juego está en /'); }
    const zip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', vary: 'accept-encoding', ...(zip ? { 'content-encoding': 'gzip' } : {}), 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'" });
    res.end(req.method === 'HEAD' ? undefined : zip ? zipped : html);
  });
  server.requestTimeout = 30e3; server.keepAliveTimeout = 65e3;

  const clockId = setInterval(() => { for (const r of rooms.values()) step(r); }, 250);
  const beatId = setInterval(() => { for (const l of lines.values()) for (const res of l) res.write(': sigo aquí\n\n'); const t = now(); for (const [k, h] of hits) if (t - h.t > 60e3) hits.delete(k); for (const r of rooms.values()) if (r.stale(t)) { for (const x of r.seats) cut(x.token, 'cerrada'); rooms.delete(r.code); dirty.add(r.code); } }, beat);
  const saveId = setInterval(flush, 2000);
  const close = () => new Promise(ok => { clearInterval(clockId); clearInterval(beatId); clearInterval(saveId); flush(); for (const l of lines.values()) for (const res of l) res.end(); server.close(ok); server.closeAllConnections(); });
  return new Promise((ok, bad) => { server.once('error', bad); server.listen(port, host, () => ok({ server, rooms, close, port: server.address().port })); });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { PORT = 8080, HOST, SALAS = path.join(ROOT, '.salas'), PROXY } = process.env, app = await serve({ port: +PORT, host: HOST, dir: SALAS, proxy: PROXY === '1' });
  const near = Object.values(os.networkInterfaces()).flat().filter(x => x?.family === 'IPv4' && !x.internal).map(x => `http://${x.address}:${app.port}`);
  console.log(`Hegemonía en http://localhost:${app.port}${app.rooms.size ? ` · ${app.rooms.size} salas recuperadas` : ''}${near.length ? `\nDesde otro aparato de la misma red: ${near.join(' o ')}` : ''}`);
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { app.close().then(() => process.exit(0)); });
}
