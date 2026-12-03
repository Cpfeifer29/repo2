// The Shopify-facing functions, run against a fake client instead of Shopify.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchHistory, fetchTodayStats, bucketByDay } from '../src/stats.js';

const SHOP = { name: 'Test', ianaTimezone: 'America/New_York', currencyCode: 'USD' };

const order = (id, createdAt, amount, extra = {}) => ({
  id: `gid://shopify/Order/${id}`,
  createdAt,
  test: false,
  cancelledAt: null,
  currentTotalPriceSet: { shopMoney: { amount, currencyCode: 'USD' } },
  ...extra,
});

// Answers order queries from `pages`, one page per call, like Shopify's cursor.
function fakeClient(pages, scopes = 'read_orders') {
  const calls = [];
  return {
    calls,
    tokenInfo: () => ({ scopes }),
    async graphql(query, variables = {}) {
      calls.push({ query, variables });
      if (query.includes('shop {')) return { shop: SHOP };
      const page = variables.after ? Number(variables.after) : 0;
      return {
        orders: {
          nodes: pages[page],
          pageInfo: { hasNextPage: page + 1 < pages.length, endCursor: String(page + 1) },
        },
      };
    },
  };
}

test('bucketByDay files each order under its store-local day', () => {
  const { buckets, skippedCancelled, skippedTest } = bucketByDay(
    [
      order(1, '2026-12-03T04:30:00Z', '10.00'), // 23:30 on Dec 2 in New York
      order(2, '2026-12-03T05:30:00Z', '5.00'), // 00:30 on Dec 3
      order(3, '2026-12-02T15:00:00Z', '99.00', { cancelledAt: '2026-12-02T16:00:00Z' }),
      order(4, '2026-12-02T15:00:00Z', '1.00', { test: true }),
    ],
    'America/New_York',
  );
  assert.deepEqual(buckets, {
    '2026-12-02': { orders: 1, revenueMilli: 10000 },
    '2026-12-03': { orders: 1, revenueMilli: 5000 },
  });
  assert.equal(skippedCancelled, 1);
  assert.equal(skippedTest, 1);
});

test('fetchHistory asks for the right dates and follows every page', async () => {
  const client = fakeClient([
    [order(1, '2026-01-15T15:00:00Z', '30.00'), order(2, '2026-11-30T15:00:00Z', '5.00')],
    [order(3, '2026-12-02T15:00:00Z', '2.50')],
  ], 'read_orders,read_all_orders');

  const past = await fetchHistory(client, { shop: SHOP, day: '2026-12-03', weekStart: 'sunday' });

  assert.equal(
    client.calls[0].variables.query,
    "created_at:>='2026-01-01T05:00:00Z' created_at:<'2026-12-03T05:00:00Z'",
  );
  assert.equal(client.calls.length, 2, 'two pages, two requests');
  assert.equal(past.from, '2026-01-01');
  assert.equal(past.ordersFetched, 3);
  assert.deepEqual(past.buckets['2026-11-30'], { orders: 1, revenueMilli: 5000 });
  assert.equal(past.olderOrdersHidden, false);
});

test('fetchHistory warns when old orders are out of reach without read_all_orders', async () => {
  const client = fakeClient([[]], 'read_orders');
  const past = await fetchHistory(client, { shop: SHOP, day: '2020-06-15' });
  assert.equal(past.olderOrdersHidden, true);
});

test('fetchTodayStats reuses the shop it is given instead of asking again', async () => {
  const client = fakeClient([[order(1, new Date().toISOString(), '12.00')]]);
  const today = await fetchTodayStats(client, { shop: SHOP });
  assert.equal(client.calls.some((c) => c.query.includes('shop {')), false);
  assert.deepEqual(today.summary, { orders: 1, revenueMilli: 12000 });
  assert.equal(today.stats.revenueDisplay, '$12.00');
});
