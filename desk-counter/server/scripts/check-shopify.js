// Step 1 milestone: prove the Shopify half works before writing the web server.
//
//   cd desk-counter/server
//   cp .env.example .env      (then fill it in)
//   npm install
//   npm run check
//
// It gets a token, reads the store's time zone, fetches today's orders, and
// prints the exact JSON that GET /stats will return in step 2.

import { createShopifyClient } from '../src/shopify.js';
import { fetchTodayStats } from '../src/stats.js';

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
  return value;
}

const client = createShopifyClient({
  shop: requireEnv('SHOPIFY_SHOP'),
  clientId: requireEnv('SHOPIFY_CLIENT_ID'),
  clientSecret: requireEnv('SHOPIFY_CLIENT_SECRET'),
  apiVersion: process.env.SHOPIFY_API_VERSION?.trim() || '2026-10',
});
const includeTestOrders = process.env.INCLUDE_TEST_ORDERS === 'true';

try {
  console.log('1. Requesting an access token (client credentials grant)...');
  await client.getToken();
  const { scopes, expiresAt } = client.tokenInfo();
  const hours = ((expiresAt - Date.now()) / 3_600_000).toFixed(1);
  console.log(`   OK. Token valid for ~${hours} h. Scopes granted: ${scopes || '(none)'}`);
  if (!scopes.split(',').includes('read_orders')) {
    console.warn('   WARNING: read_orders is not in the granted scopes; the order query will fail.');
  }

  console.log('2. Fetching today\'s orders...');
  const { stats, diagnostics: d } = await fetchTodayStats(client, { includeTestOrders });
  console.log(`   Store:       ${d.shopName} (${stats.timezone}, ${stats.currency})`);
  console.log(`   Day starts:  ${stats.day} 00:00 local = ${d.startUtc}`);
  console.log(`   Fetched:     ${d.ordersFetched} order(s); skipped ${d.skippedTest} test, ${d.skippedCancelled} cancelled`);
  if (d.skippedTest > 0 && !includeTestOrders) {
    console.log('   (Dev store orders are test orders. Set INCLUDE_TEST_ORDERS=true in .env to count them.)');
  }

  console.log('\n3. This is what GET /stats will return:');
  console.log(JSON.stringify(stats, null, 2));
} catch (err) {
  console.error(`\nFAILED: ${err.message}`);
  if (err.cause) console.error(`Cause: ${err.cause.message ?? err.cause}`);
  if (err.hint) console.error(`\nWhat to check: ${err.hint}`);
  process.exit(1);
}
