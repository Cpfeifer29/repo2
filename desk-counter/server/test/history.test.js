import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHistory } from '../src/history.js';

const quietLog = { log() {}, warn() {}, error() {} };
const DAY = '2026-12-03';

function fakeClock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

// refresh() returns the load already in progress, so awaiting it waits for
// the background load that peek() started.

test('first peek returns nothing and starts loading in the background', async () => {
  const clock = fakeClock();
  const loads = [];
  const history = createHistory({
    load: async (day) => {
      loads.push(day);
      return { buckets: { [day]: 1 } };
    },
    now: clock.now,
    log: quietLog,
  });

  assert.equal(history.peek(DAY), null);
  await history.refresh(DAY);
  assert.deepEqual(history.peek(DAY).data, { buckets: { [DAY]: 1 } });
  assert.deepEqual(loads, [DAY]);
});

test('fresh history is reused; stale history is still served while it refreshes', async () => {
  const clock = fakeClock();
  let version = 0;
  const history = createHistory({ load: async () => ({ version: ++version }), ttlMs: 1000, now: clock.now, log: quietLog });

  history.peek(DAY);
  await history.refresh(DAY);
  clock.advance(999);
  assert.equal(history.peek(DAY).data.version, 1);
  assert.equal(version, 1, 'still fresh: no new load');

  clock.advance(1);
  assert.equal(history.peek(DAY).data.version, 1, 'stale, but served while reloading');
  await history.refresh(DAY);
  assert.equal(history.peek(DAY).data.version, 2);
});

test('a new day needs its own load', async () => {
  const clock = fakeClock();
  const history = createHistory({ load: async (day) => ({ day }), now: clock.now, log: quietLog });

  history.peek('2026-12-03');
  await history.refresh('2026-12-03');
  assert.equal(history.peek('2026-12-04'), null, 'after midnight, yesterday\'s history does not count');
  await history.refresh('2026-12-04');
  assert.equal(history.peek('2026-12-04').data.day, '2026-12-04');
});

test('after a failure it waits before trying Shopify again', async () => {
  const clock = fakeClock();
  let attempts = 0;
  const history = createHistory({
    load: async () => {
      attempts++;
      throw new Error('Shopify down');
    },
    retryAfterFailureMs: 60_000,
    now: clock.now,
    log: quietLog,
  });

  assert.equal(history.peek(DAY), null);
  await history.refresh(DAY);
  assert.equal(attempts, 1);

  history.peek(DAY);
  assert.equal(attempts, 1, 'cooling down: no new attempt yet');

  clock.advance(60_000);
  history.peek(DAY);
  await history.refresh(DAY);
  assert.equal(attempts, 2);
});
