import test from 'node:test';
import assert from 'node:assert/strict';
import { watchActivity } from '../src/api/activityStream.js';

test('actividad: autentica el canal y procesa un aviso dividido en paquetes', async () => {
  const original = globalThis.fetch;
  let close;
  const received = [];
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/events');
    assert.equal(options.headers.Authorization, 'Bearer test');
    return { ok: true, body: new ReadableStream({ start(controller) {
      close = () => controller.close();
      controller.enqueue(new TextEncoder().encode(': heartbeat\n\ndata: cha'));
      controller.enqueue(new TextEncoder().encode('nged\n\n'));
    } }) };
  };
  const stop = watchActivity({ auth: { getSession: async () => ({ data: { session: { access_token: 'test' } } }) } }, () => received.push('refresh'));
  try {
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(received.length, 2, 'Consulta inicial y aviso de cambio');
  } finally { stop(); close(); globalThis.fetch = original; }
});
