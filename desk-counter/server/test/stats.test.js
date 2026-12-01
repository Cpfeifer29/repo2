// Run with: npm test
// These need no Shopify store. They pin down the parts that are easy to get
// subtly wrong: time zones, money math, and which orders count.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DateTime } from 'luxon';
import { todayWindow, toMilli, summarizeOrders, formatMoney } from '../src/stats.js';

const at = (iso) => DateTime.fromISO(iso, { zone: 'utc' });

test('the day follows the store time zone, not UTC', () => {
  // 03:30 UTC on Dec 18 is still 22:30 on Dec 17 in New York.
  // A server that used its own (UTC) date would already be on Dec 18.
  const w = todayWindow('America/New_York', at('2026-12-18T03:30:00Z'));
  assert.equal(w.day, '2026-12-17');
  assert.equal(w.startUtc, '2026-12-17T05:00:00Z');
});

test('daylight saving: midnight moves from 05:00 UTC to 04:00 UTC', () => {
  // US clocks spring forward on 2026-03-08 at 2 am, after that day's midnight.
  assert.equal(todayWindow('America/New_York', at('2026-03-08T18:00:00Z')).startUtc, '2026-03-08T05:00:00Z');
  assert.equal(todayWindow('America/New_York', at('2026-03-09T18:00:00Z')).startUtc, '2026-03-09T04:00:00Z');
});

test('an invalid time zone is an error, not a silent wrong answer', () => {
  assert.throws(() => todayWindow('Not/AZone', at('2026-12-18T12:00:00Z')));
});

test('money is added exactly', () => {
  assert.equal(toMilli('16.2'), 16200);
  assert.equal(toMilli('1240.50'), 1240500);
  assert.equal(toMilli('7'), 7000);
  assert.equal(toMilli('0.125'), 125);
  assert.equal(toMilli('-3.5'), -3500);
  // The classic float bug: 0.1 + 0.2 must be exactly 0.30
  assert.equal(formatMoney(toMilli('0.1') + toMilli('0.2'), 'USD').amount, '0.30');
});

test('currency formatting respects each currency', () => {
  assert.deepEqual(formatMoney(1240500, 'USD'), { amount: '1240.50', display: '$1,240.50' });
  assert.deepEqual(formatMoney(1240000, 'JPY'), { amount: '1240', display: '¥1,240' });
});

const order = (id, createdAt, amount, extra = {}) => ({
  id: `gid://shopify/Order/${id}`,
  createdAt,
  test: false,
  cancelledAt: null,
  currentTotalPriceSet: { shopMoney: { amount, currencyCode: 'USD' } },
  ...extra,
});

test('counts real orders, skips cancelled and test orders, finds the newest', () => {
  const orders = [
    order(1, '2026-12-18T14:00:00Z', '10.00'),
    order(2, '2026-12-18T15:00:00Z', '5.50'),
    order(3, '2026-12-18T16:00:00Z', '99.00', { cancelledAt: '2026-12-18T16:05:00Z' }),
    order(4, '2026-12-18T17:00:00Z', '1.00', { test: true }),
  ];

  const real = summarizeOrders(orders);
  assert.equal(real.orders, 2);
  assert.equal(real.revenueMilli, 15500);
  assert.equal(real.lastOrderId, 'gid://shopify/Order/2');
  assert.equal(real.lastOrderAt, Date.parse('2026-12-18T15:00:00Z') / 1000);
  assert.equal(real.skippedTest, 1);
  assert.equal(real.skippedCancelled, 1);

  const withTest = summarizeOrders(orders, { includeTestOrders: true });
  assert.equal(withTest.orders, 3);
  assert.equal(withTest.lastOrderId, 'gid://shopify/Order/4');
});

test('no orders yet today', () => {
  const s = summarizeOrders([]);
  assert.equal(s.orders, 0);
  assert.equal(s.revenueMilli, 0);
  assert.equal(s.lastOrderId, null);
  assert.equal(s.lastOrderAt, null);
});
