// Starts the real Express app on a random free port with a fake getStats,
// then makes real HTTP requests to it, the same way the board will.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

const KEY = 'k'.repeat(64);
const SAMPLE = { day: '2026-12-18', orders: 3, revenue: '42.00', revenueDisplay: '$42.00' };
const quietLog = { log() {}, warn() {}, error() {} };

let base;
let server;
let shopifyUp = true;

before(async () => {
  const app = createApp({
    getStats: async () => {
      if (!shopifyUp) throw new Error('Shopify down');
      return SAMPLE;
    },
    deviceKey: KEY,
    log: quietLog,
  });
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const getStats = (headers = {}) => fetch(`${base}/stats`, { headers });

test('/healthz works without a key', async () => {
  const res = await fetch(`${base}/healthz`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
});

test('/stats without a key is rejected', async () => {
  const res = await getStats();
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'unauthorized' });
});

test('/stats with a wrong key is rejected', async () => {
  assert.equal((await getStats({ 'X-Device-Key': 'k'.repeat(63) })).status, 401);
  assert.equal((await getStats({ 'X-Device-Key': `${KEY}x` })).status, 401);
});

test('/stats with the right key returns the stats', async () => {
  const res = await getStats({ 'X-Device-Key': KEY });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), SAMPLE);
});

test('Shopify failure gives 503 and leaks no details', async () => {
  shopifyUp = false;
  try {
    const res = await getStats({ 'X-Device-Key': KEY });
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('retry-after'), '30');
    assert.deepEqual(await res.json(), { error: 'upstream_unavailable' });
  } finally {
    shopifyUp = true;
  }
});

test('unknown paths are 404 and the framework is not advertised', async () => {
  const res = await fetch(`${base}/admin`);
  assert.equal(res.status, 404);
  assert.equal(res.headers.get('x-powered-by'), null);
});
