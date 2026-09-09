import test from 'node:test';
import assert from 'node:assert/strict';
import { groupReactions } from '../src/frontend/reactions.js';
test('agrupa emojis iguales y excluye las reacciones retiradas', () => {
  assert.deepEqual(groupReactions({a:'😂',b:'😂',c:'❤️',d:''}), [{emoji:'😂',users:['a','b']},{emoji:'❤️',users:['c']}]);
  assert.deepEqual(groupReactions(), []);
});
