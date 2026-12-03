// Puts together what GET /stats returns: today's live numbers (cached for
// 10 seconds) plus the five periods built from the background history.
// Kept separate from index.js so tests can run it against a fake Shopify.

import { fetchShop, fetchTodayStats, fetchHistory } from './stats.js';
import { buildPeriods } from './periods.js';
import { createCache } from './cache.js';
import { createHistory } from './history.js';

export function createStatsService({
  shopify,
  includeTestOrders = false,
  weekStart = 'sunday',
  cacheMs = 10_000,
  historyTtlMs,
  log = console,
}) {
  // The store's name, time zone and currency almost never change: ask hourly.
  const getShop = createCache(() => fetchShop(shopify), 60 * 60 * 1000);

  // Log a line only when today's numbers change, not on every refresh
  // (that would be ~8,600 lines a day).
  let lastSummary = '';
  const getToday = createCache(async () => {
    const started = Date.now();
    const today = await fetchTodayStats(shopify, { includeTestOrders, shop: await getShop() });
    const summary = `${today.stats.day}: ${today.stats.orders} orders, ${today.stats.revenueDisplay}`;
    if (summary !== lastSummary) {
      log.log(`[stats] ${summary} (fetched in ${Date.now() - started} ms)`);
      lastSummary = summary;
    }
    return today;
  }, cacheMs);

  const history = createHistory({
    ttlMs: historyTtlMs,
    log,
    load: async (day) => {
      const started = Date.now();
      const data = await fetchHistory(shopify, { shop: await getShop(), day, weekStart, includeTestOrders });
      log.log(`[history] ${data.ordersFetched} orders from ${data.from} to yesterday (fetched in ${Date.now() - started} ms)`);
      if (data.olderOrdersHidden) {
        log.warn('[history] WARNING: the app lacks read_all_orders, so orders older than 60 days are ' +
          'missing and the year total is too low. See docs/deploy.md.');
      }
      return data;
    },
  });

  // Today's fields stay at the top (the chime logic uses them); the periods
  // arrive once the history has loaded, and are null until then.
  async function getStats() {
    const today = await getToday();
    const past = history.peek(today.stats.day);
    return {
      ...today.stats,
      periods: past
        ? buildPeriods({
          day: today.stats.day,
          today: today.summary,
          buckets: past.data.buckets,
          weekStart,
          currency: today.stats.currency,
        })
        : null,
      periodsUpdatedAt: past ? new Date(past.loadedAt).toISOString() : null,
    };
  }

  return { getStats, history };
}
