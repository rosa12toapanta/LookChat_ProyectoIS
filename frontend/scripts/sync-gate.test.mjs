import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyncGate } from '../src/api/syncGate.js';

test('una lectura anterior no puede deshacer una escritura confirmada', () => {
  const gate = createSyncGate();
  const old = gate.begin();
  gate.invalidate();
  assert.equal(gate.accepts(old), false);
  const fresh = gate.begin();
  assert.equal(gate.accepts(fresh), true);
});

test('las respuestas fuera de orden y de sesiones anteriores se descartan', () => {
  const gate = createSyncGate();
  const first = gate.begin();
  const second = gate.begin();
  assert.equal(gate.accepts(first), false);
  assert.equal(gate.accepts(second), true);
  gate.invalidate();
  assert.equal(gate.accepts(second), false);
});
