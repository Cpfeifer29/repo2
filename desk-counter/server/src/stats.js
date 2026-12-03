// Turns Shopify orders into the numbers the board displays.
//
// The pure parts (todayWindow, summarizeOrders, bucketByDay) need no network
// and are tested directly. The fetch* functions are the only ones that talk
// to Shopify.

import { DateTime } from 'luxon';
import { toMilli, formatMoney } from './money.js';
import { periodStarts, localDayStartUtc } from './periods.js';

export { toMilli, formatMoney }; // older imports keep working

// "Today" in the store's time zone, as the UTC instant Shopify's search wants.
// Never use new Date().setHours(0): that uses the SERVER's time zone, and
// Render and Railway run in UTC, so your day would end at 7 or 8 pm Eastern.
export function todayWindow(timeZone, now = DateTime.now()) {
  const start = now.setZone(timeZone).startOf('day');
  if (!start.isValid) throw new Error(`Invalid time zone: ${timeZone}`);
  return {
    day: start.toISODate(), // "2026-12-18", the store-local date
    startUtc: start.toUTC().toISO({ suppressMilliseconds: true }), // "2026-12-18T05:00:00Z"
  };
}

// The one rule for which orders count, used by every period:
//   - test orders count only when INCLUDE_TEST_ORDERS=true
//   - cancelled orders never count
// Revenue uses each order's current total (after edits and refunds). This will
// NOT exactly match Shopify Analytics "Total sales", which uses its own formula.
export function classifyOrder(order, includeTestOrders) {
  if (order.test && !includeTestOrders) return 'test';
  if (order.cancelledAt) return 'cancelled';
  return 'counted';
}

export function summarizeOrders(orders, { includeTestOrders = false } = {}) {
  let count = 0;
  let revenueMilli = 0;
  let last = null;
  let skippedTest = 0;
  let skippedCancelled = 0;

  for (const order of orders) {
    const kind = classifyOrder(order, includeTestOrders);
    if (kind === 'test') {
      skippedTest++;
      continue;
    }
    if (kind === 'cancelled') {
      skippedCancelled++;
      continue;
    }
    count++;
    revenueMilli += toMilli(order.currentTotalPriceSet.shopMoney.amount);
    if (!last || Date.parse(order.createdAt) > Date.parse(last.createdAt)) last = order;
  }

  return {
    orders: count,
    revenueMilli,
    lastOrderId: last?.id ?? null,
    lastOrderAt: last ? Math.floor(Date.parse(last.createdAt) / 1000) : null, // epoch seconds
    skippedTest,
    skippedCancelled,
  };
}

// Groups orders by the store-local day they were placed on:
//   { "2026-12-02": { orders: 3, revenueMilli: 84850 }, ... }
// An order at 04:30 UTC on Dec 3 is 23:30 on Dec 2 in New York, so it belongs
// to Dec 2. That's why the time zone matters here too.
export function bucketByDay(orders, timeZone, { includeTestOrders = false } = {}) {
  const buckets = {};
  let skippedTest = 0;
  let skippedCancelled = 0;

  for (const order of orders) {
    const kind = classifyOrder(order, includeTestOrders);
    if (kind === 'test') {
      skippedTest++;
      continue;
    }
    if (kind === 'cancelled') {
      skippedCancelled++;
      continue;
    }
    const day = DateTime.fromISO(order.createdAt, { zone: 'utc' }).setZone(timeZone).toISODate();
    buckets[day] ??= { orders: 0, revenueMilli: 0 };
    buckets[day].orders++;
    buckets[day].revenueMilli += toMilli(order.currentTotalPriceSet.shopMoney.amount);
  }

  return { buckets, skippedTest, skippedCancelled };
}

const SHOP_QUERY = `#graphql
  query ShopInfo {
    shop { name ianaTimezone currencyCode }
  }`;

// Only the fields we need. No customer names, emails or addresses: the less
// customer data the app touches, the simpler the data-protection story.
const ORDERS_QUERY = `#graphql
  query Orders($query: String!, $after: String) {
    orders(first: 100, after: $after, query: $query, sortKey: CREATED_AT) {
      nodes {
        id
        createdAt
        test
        cancelledAt
        currentTotalPriceSet { shopMoney { amount currencyCode } }
      }
      pageInfo { hasNextPage endCursor }
    }
  }`;

export async function fetchShop(client) {
  const { shop } = await client.graphql(SHOP_QUERY);
  return shop;
}

// Every order created in [fromUtc, toUtc). Shopify returns at most 100 per
// page, so follow the cursor until there are no more pages.
export async function fetchOrdersCreated(client, { fromUtc, toUtc }) {
  const query = `created_at:>='${fromUtc}'` + (toUtc ? ` created_at:<'${toUtc}'` : '');
  const orders = [];
  let after = null;
  do {
    const data = await client.graphql(ORDERS_QUERY, { query, after });
    orders.push(...data.orders.nodes);
    after = data.orders.pageInfo.hasNextPage ? data.orders.pageInfo.endCursor : null;
  } while (after);
  return orders;
}

// Today's live numbers: the top-level fields of GET /stats.
export async function fetchTodayStats(client, { includeTestOrders = false, shop } = {}) {
  shop ??= await fetchShop(client);
  const window = todayWindow(shop.ianaTimezone);
  const orders = await fetchOrdersCreated(client, { fromUtc: window.startUtc });

  const summary = summarizeOrders(orders, { includeTestOrders });
  const money = formatMoney(summary.revenueMilli, shop.currencyCode);

  return {
    shop,
    // What the periods calculation adds today's numbers from.
    summary: { orders: summary.orders, revenueMilli: summary.revenueMilli },
    // Exactly the top-level fields GET /stats sends to the board.
    stats: {
      day: window.day,
      timezone: shop.ianaTimezone,
      currency: shop.currencyCode,
      revenue: money.amount,
      revenueDisplay: money.display,
      orders: summary.orders,
      lastOrderId: summary.lastOrderId,
      lastOrderAt: summary.lastOrderAt,
      updatedAt: new Date().toISOString(),
    },
    // Extra detail for logs and the check script; not sent to the board.
    diagnostics: {
      shopName: shop.name,
      startUtc: window.startUtc,
      ordersFetched: orders.length,
      skippedTest: summary.skippedTest,
      skippedCancelled: summary.skippedCancelled,
    },
  };
}

// Per-day totals for every past day the periods need: from the earliest
// period start (usually January 1) up to, but not including, today.
export async function fetchHistory(client, { shop, day, weekStart = 'sunday', includeTestOrders = false }) {
  const timeZone = shop.ianaTimezone;
  const starts = periodStarts(day, weekStart);
  const fromUtc = localDayStartUtc(starts.earliest, timeZone);
  const toUtc = localDayStartUtc(day, timeZone);

  const orders = await fetchOrdersCreated(client, { fromUtc, toUtc });
  const { buckets, skippedTest, skippedCancelled } = bucketByDay(orders, timeZone, { includeTestOrders });

  // read_orders only reaches the last 60 days. Older orders are silently
  // missing unless the app also has read_all_orders.
  const scopes = (client.tokenInfo?.().scopes ?? '').split(',').map((s) => s.trim());
  const reachesPast60Days = Date.parse(fromUtc) < Date.now() - 60 * 24 * 60 * 60 * 1000;
  const olderOrdersHidden = reachesPast60Days && !scopes.includes('read_all_orders');

  return { day, from: starts.earliest, buckets, ordersFetched: orders.length, skippedTest, skippedCancelled, olderOrdersHidden };
}
