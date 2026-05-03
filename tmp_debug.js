import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from 'node:test';
import process from 'node:process';

import GeminiProvider from '../src/services/orchestrator/providers/gemini.provider.js';
import OpenRouterProvider from '../src/services/orchestrator/providers/openrouter.provider.js';

test('Gemini dummy', async () => {
  const provider = new GeminiProvider('fake');
  provider.client = {
    models: {
      generateContentStream: async () => {
        return {
          [Symbol.asyncIterator]() {
            return {
              next() { return Promise.reject(new Error('network gone')); }
            };
          }
        };
      }
    }
  };
  const chunks = [];
  for await (const c of provider.stream([{ role: 'user', content: 'x' }], {})) {
    chunks.push(c);
  }
  console.log('CHUNKS:', chunks);
  const events = chunks.map(c => JSON.parse(c.replace(/^data: /, '').trim()));
  console.log('EVENTS:', events);
  const errEvt = events.find(e => e.type === 'error');
  console.log('ERR_EVT:', errEvt);
  assert.ok(errEvt);
  assert.equal(errEvt.error, 'network gone');
});
