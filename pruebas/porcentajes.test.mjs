/* Los porcentajes que ve quien juega se comprueban contra lo que pasa de verdad */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rehearse } from '../herramientas/calibrar.mjs';

test('los porcentajes anunciados al atacar y al defender se cumplen en partidas reales', async () => {
  /* Una partida por nivel: con menos, unas pocas guerras largas deciden el resultado */
  const rows = await rehearse([['normal', 4], ['experto', 11], ['extremo', 18], ['principiante', 25]].map(([difficulty, variant]) => ({ difficulty, variant })), { war: 1, peace: 12, siege: 2 });
  const attacks = rows.filter(r => !r.siege), sieges = rows.filter(r => r.siege && !r.sneak), sneak = rows.filter(r => r.sneak);
  const check = (name, l, margin) => {
    const said = l.reduce((a, r) => a + r.odds, 0) / l.length, real = l.reduce((a, r) => a + r.win, 0) / l.length;
    assert.ok(l.length > 30, `${name}: muestra corta (${l.length})`); assert.ok(Math.abs(said - real) < margin, `${name}: anunciado ${said.toFixed(2)}, real ${real.toFixed(2)} en ${l.length}`);
    return real;
  };
  const low = check('casi perdidos', attacks.filter(r => r.odds < 0.2), 0.05), mid = check('dudosos', attacks.filter(r => r.odds >= 0.2 && r.odds < 0.8), 0.15), high = check('casi seguros', attacks.filter(r => r.odds >= 0.8), 0.1);
  assert.ok(low < mid && mid < high);
  const safe = sieges.filter(r => r.odds >= 1); assert.ok(safe.length > 30 && safe.every(r => r.win), 'lo que está a salvo no cae ante un enemigo conocido');
  assert.ok(sneak.length < 0.05 * sieges.length, 'perder una provincia por una guerra nueva es raro');
  const weak = check('defensas flojas', sieges.filter(r => r.odds < 0.85), 0.15), firm = check('defensas firmes', sieges.filter(r => r.odds >= 0.85 && r.odds < 1), 0.1); assert.ok(weak < firm);
});
