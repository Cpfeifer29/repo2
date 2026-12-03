// One-shot check of the whole Shopify side, without starting the server.
//
//   cd desk-counter/server
//   npm run check            (reads server/.env)
//
// It gets a token, reads the store's time zone, fetches today's orders and the
// past days for the periods, and prints the exact JSON GET /stats returns.

import { loadConfig } from '../src/config.js';
import { createShopifyClient } from '../src/shopify.js';
import { fetchShop, fetchTodayStats, fetchHistory } from '../src/stats.js';
import { buildPeriods, PERIOD_NAMES } from '../src/periods.js';

let config;
try {
  config = loadConfig(process.env, { needDeviceKey: false });
} catch (err) {
  console.error(`${err.message}\nCopy .env.example to .env and fill it in.`);
  process.exit(1);
}

const client = createShopifyClient(config);
const { includeTestOrders, weekStart } = config;

try {
  console.log('1. Requesting an access token (client credentials grant)...');
  await client.getToken();
  const { scopes, expiresAt } = client.tokenInfo();
  const hours = ((expiresAt - Date.now()) / 3_600_000).toFixed(1);
  console.log(`   OK. Token valid for ~${hours} h. Scopes granted: ${scopes || '(none)'}`);
  if (!scopes.split(',').includes('read_orders')) {
    console.warn('   WARNING: read_orders is not in the granted scopes; the order query will fail.');
  }

  console.log("2. Fetching today's orders...");
  const shop = await fetchShop(client);
  const today = await fetchTodayStats(client, { includeTestOrders, shop });
  const d = today.diagnostics;
  console.log(`   Store:       ${d.shopName} (${today.stats.timezone}, ${today.stats.currency})`);
  console.log(`   Day starts:  ${today.stats.day} 00:00 local = ${d.startUtc}`);
  console.log(`   Fetched:     ${d.ordersFetched} order(s); skipped ${d.skippedTest} test, ${d.skippedCancelled} cancelled`);
  if (d.skippedTest > 0 && !includeTestOrders) {
    console.log('   (Dev store orders are test orders. Set INCLUDE_TEST_ORDERS=true in .env to count them.)');
  }

  console.log(`3. Fetching past days for the periods (weeks start ${weekStart})...`);
  const past = await fetchHistory(client, { shop, day: today.stats.day, weekStart, includeTestOrders });
  console.log(`   Fetched:     ${past.ordersFetched} order(s) from ${past.from} to yesterday; ` +
    `skipped ${past.skippedTest} test, ${past.skippedCancelled} cancelled`);
  if (past.olderOrdersHidden) {
    console.warn('   WARNING: the app lacks read_all_orders, so orders older than 60 days are missing\n' +
      '   and the year total may be too low. Add the scope in a new app version (docs/deploy.md).');
  }

  const periods = buildPeriods({
    day: today.stats.day, today: today.summary, buckets: past.buckets, weekStart, currency: today.stats.currency,
  });
  console.log('');
  for (const name of PERIOD_NAMES) {
    const p = periods[name];
    console.log(`   ${name.padEnd(10)} ${String(p.orders).padStart(5)} orders   ${p.revenueDisplay}`);
  }

  console.log('\n4. This is what GET /stats will return:');
  console.log(JSON.stringify({ ...today.stats, periods, periodsUpdatedAt: new Date().toISOString() }, null, 2));
} catch (err) {
  console.error(`\nFAILED: ${err.message}`);
  if (err.cause) console.error(`Cause: ${err.cause.message ?? err.cause}`);
  if (err.hint) console.error(`\nWhat to check: ${err.hint}`);
  process.exit(1);
}
