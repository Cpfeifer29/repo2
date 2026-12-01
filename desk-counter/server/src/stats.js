// Turns "today's orders" into the small JSON the board displays.
//
// The file is split on purpose: todayWindow, summarizeOrders and formatMoney
// are pure functions (no network, no clock unless you pass one in), so they
// can be tested without a Shopify store. fetchTodayStats is the only part
// that talks to Shopify.

import { DateTime } from 'luxon';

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

// Shopify sends money as decimal strings ("16.2", "1240.50"). Adding them as
// JavaScript numbers drifts (0.1 + 0.2 = 0.30000000000000004), so we add whole
// thousandths instead. Three decimals covers every currency Shopify supports.
export function toMilli(amount) {
  const negative = amount.startsWith('-');
  const [whole, frac = ''] = amount.replace('-', '').split('.');
  const milli = Number(whole) * 1000 + Number(frac.padEnd(3, '0').slice(0, 3));
  return negative ? -milli : milli;
}

// The metric, defined explicitly:
//   orders  = orders created today, not cancelled (and not test orders unless asked)
//   revenue = sum of their current totals (after edits and refunds), in shop currency
// This will NOT exactly match Shopify Analytics "Total sales", which uses a
// different formula. Compare against the Orders list instead.
export function summarizeOrders(orders, { includeTestOrders = false } = {}) {
  let count = 0;
  let revenueMilli = 0;
  let last = null;
  let skippedTest = 0;
  let skippedCancelled = 0;

  for (const order of orders) {
    if (order.test && !includeTestOrders) {
      skippedTest++;
      continue;
    }
    if (order.cancelledAt) {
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

// Let the server do currency formatting: Intl knows that JPY has no decimals
// and where every currency puts its symbol. Doing this in C on the board would
// be a lot of code for no benefit.
export function formatMoney(milli, currency, locale = 'en-US') {
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits;
  const value = milli / 1000;
  return { amount: value.toFixed(digits), display: formatter.format(value) };
}

const SHOP_QUERY = `#graphql
  query ShopInfo {
    shop { name ianaTimezone currencyCode }
  }`;

// Only the fields we need. No customer names, emails or addresses: the less
// customer data the app touches, the simpler the data-protection story.
const ORDERS_QUERY = `#graphql
  query TodayOrders($query: String!, $after: String) {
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

export async function fetchTodayStats(client, { includeTestOrders = false } = {}) {
  const { shop } = await client.graphql(SHOP_QUERY);
  const window = todayWindow(shop.ianaTimezone);

  // Shopify returns at most 100 orders per page here, so follow the cursor
  // until there are no more pages.
  const orders = [];
  let after = null;
  do {
    const data = await client.graphql(ORDERS_QUERY, {
      query: `created_at:>='${window.startUtc}'`,
      after,
    });
    orders.push(...data.orders.nodes);
    after = data.orders.pageInfo.hasNextPage ? data.orders.pageInfo.endCursor : null;
  } while (after);

  const summary = summarizeOrders(orders, { includeTestOrders });
  const money = formatMoney(summary.revenueMilli, shop.currencyCode);

  return {
    // Exactly what GET /stats will send to the board.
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
