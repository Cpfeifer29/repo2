// The Shopify client's retry behaviour, with fetch replaced by canned answers.

import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createShopifyClient } from '../src/shopify.js';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const TOKEN = { access_token: 't', scope: 'read_orders', expires_in: 86399 };
const THROTTLED = {
  errors: [{ message: 'Throttled', extensions: { code: 'THROTTLED' } }],
  extensions: { cost: { requestedQueryCost: 302, throttleStatus: { currentlyAvailable: 2, restoreRate: 100 } } },
};

function answer(...bodies) {
  globalThis.fetch = async () => new Response(JSON.stringify(bodies.shift()), { status: 200 });
}

function client(delays) {
  return createShopifyClient({
    shop: 'test-shop',
    clientId: 'id',
    clientSecret: 'secret',
    apiVersion: '2026-10',
    sleep: async (ms) => { delays.push(ms); },
  });
}

test('waits as long as Shopify says, then retries a throttled query', async () => {
  answer(TOKEN, THROTTLED, { data: { ok: true } });
  const delays = [];
  assert.deepEqual(await client(delays).graphql('{ ok }'), { ok: true });
  // Needs 302 points, has 2, gets 100 back per second: wait 3 seconds.
  assert.deepEqual(delays, [3000]);
});

test('gives up after repeated throttling instead of retrying forever', async () => {
  answer(TOKEN, THROTTLED, THROTTLED, THROTTLED, THROTTLED, THROTTLED, THROTTLED);
  const delays = [];
  await assert.rejects(client(delays).graphql('{ ok }'), /Throttled/);
  assert.equal(delays.length, 5);
});
