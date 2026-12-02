import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCache } from '../src/cache.js';

// A fake clock we move by hand, so tests don't have to wait 10 real seconds.
function fakeClock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

test('reuses a result while it is fresh, refetches after it expires', async () => {
  const clock = fakeClock();
  let calls = 0;
  const get = createCache(async () => ++calls, 10_000, clock.now);

  assert.equal(await get(), 1);
  clock.advance(9_999);
  assert.equal(await get(), 1, 'still fresh: no new call');
  clock.advance(1);
  assert.equal(await get(), 2, 'expired: fetched again');
});

test('requests that arrive together share one fetch', async () => {
  let calls = 0;
  let release;
  const get = createCache(() => {
    calls++;
    return new Promise((resolve) => { release = resolve; });
  }, 10_000);

  const pending = [get(), get(), get()];
  await new Promise(setImmediate); // the cache starts the fetch on the next tick
  release('stats');
  assert.deepEqual(await Promise.all(pending), ['stats', 'stats', 'stats']);
  assert.equal(calls, 1);
});

test('a failure is not cached, and stale data is not served', async () => {
  const clock = fakeClock();
  let fail = false;
  let calls = 0;
  const get = createCache(async () => {
    calls++;
    if (fail) throw new Error('Shopify down');
    return `good #${calls}`;
  }, 10_000, clock.now);

  assert.equal(await get(), 'good #1');
  clock.advance(10_000);
  fail = true;
  await assert.rejects(get(), /Shopify down/, 'expired + failing = error, not old data');
  await assert.rejects(get(), /Shopify down/, 'the failure was not cached: tried again');
  fail = false;
  assert.equal(await get(), 'good #4', 'recovers as soon as Shopify does');
});
