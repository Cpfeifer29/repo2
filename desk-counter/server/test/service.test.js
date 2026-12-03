// The full GET /stats answer, built against a fake Shopify.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { createStatsService } from '../src/service.js';

const SHOP = { name: 'Test', ianaTimezone: 'America/New_York', currencyCode: 'USD' };
const quietLog = { log() {}, warn() {}, error() {} };

const order = (id, createdAt, amount) => ({
  id: `gid://shopify/Order/${id}`,
  createdAt,
  test: false,
  cancelledAt: null,
  currentTotalPriceSet: { shopMoney: { amount, currencyCode: 'USD' } },
});

// Noon yesterday in the store's time zone, so it lands in "yesterday".
const yesterdayNoon = DateTime.now().setZone(SHOP.ianaTimezone).minus({ days: 1 })
  .set({ hour: 12, minute: 0 }).toUTC().toISO();

// History queries have an upper bound (created_at:<...); today's do not.
const fakeShopify = {
  tokenInfo: () => ({ scopes: 'read_orders,read_all_orders' }),
  async graphql(query, variables = {}) {
    if (query.includes('shop {')) return { shop: SHOP };
    const isHistory = variables.query.includes('created_at:<');
    const nodes = isHistory
      ? [order(1, yesterdayNoon, '20.00')]
      : [order(2, new Date().toISOString(), '5.00')];
    return { orders: { nodes, pageInfo: { hasNextPage: false, endCursor: null } } };
  },
};

test('today comes back at once; the periods follow when the history has loaded', async () => {
  const { getStats, history } = createStatsService({ shopify: fakeShopify, log: quietLog });

  const first = await getStats();
  assert.equal(first.orders, 1);
  assert.equal(first.revenueDisplay, '$5.00');
  assert.equal(first.periods, null, 'history still loading');

  await history.refresh(first.day);
  const second = await getStats();
  assert.deepEqual(second.periods.today, { orders: 1, revenue: '5.00', revenueDisplay: '$5.00' });
  assert.deepEqual(second.periods.yesterday, { orders: 1, revenue: '20.00', revenueDisplay: '$20.00' });
  assert.ok(second.periodsUpdatedAt);
  // Today's fields are unchanged, so the board's chime logic keeps working.
  assert.equal(second.orders, 1);
  assert.equal(typeof second.lastOrderAt, 'number');
});
