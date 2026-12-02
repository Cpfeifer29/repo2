// Entry point: wires the pieces together and starts listening.
//
//   npm run dev     local, reads .env, restarts when you save a file
//   npm start       production (Render/Railway); settings come from the host

import { loadConfig } from './config.js';
import { createShopifyClient } from './shopify.js';
import { fetchTodayStats } from './stats.js';
import { createCache } from './cache.js';
import { createApp } from './app.js';

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(`Configuration error: ${err.message}`);
  process.exit(1);
}

const shopify = createShopifyClient(config);

// Log a line only when the numbers change, not on every refresh (that would be
// about 8,600 lines a day of "nothing happened").
let lastSummary = '';
const getStats = createCache(async () => {
  const started = Date.now();
  const { stats } = await fetchTodayStats(shopify, { includeTestOrders: config.includeTestOrders });
  const summary = `${stats.day}: ${stats.orders} orders, ${stats.revenueDisplay}`;
  if (summary !== lastSummary) {
    console.log(`[stats] ${summary} (fetched in ${Date.now() - started} ms)`);
    lastSummary = summary;
  }
  return stats;
}, config.cacheMs);

const app = createApp({ getStats, deviceKey: config.deviceKey });

const server = app.listen(config.port, (err) => {
  if (err) {
    console.error(`Could not start: ${err.message}`);
    process.exit(1);
  }
  console.log(`Listening on port ${config.port} for shop ${config.shop}` +
    (config.includeTestOrders ? ' (counting test orders)' : ''));
});

// Hosts send SIGTERM before replacing the server during a deploy. Finish the
// requests in progress, then exit, instead of cutting them off.
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down');
  server.close(() => process.exit(0));
});
