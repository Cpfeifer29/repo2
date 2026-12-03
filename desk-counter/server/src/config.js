// Reads settings from environment variables once, at startup, and checks them.
// Failing immediately with a clear message is much better than starting up
// fine and failing on the first request at 3 am.

import { WEEK_STARTS } from './periods.js';

export function loadConfig(env = process.env, { needDeviceKey = true } = {}) {
  const missing = [];
  const read = (name) => {
    const value = env[name]?.trim();
    if (!value) missing.push(name);
    return value;
  };

  const config = {
    shop: read('SHOPIFY_SHOP'),
    clientId: read('SHOPIFY_CLIENT_ID'),
    clientSecret: read('SHOPIFY_CLIENT_SECRET'),
    deviceKey: needDeviceKey ? read('DEVICE_KEY') : undefined,
    apiVersion: env.SHOPIFY_API_VERSION?.trim() || '2026-10',
    includeTestOrders: env.INCLUDE_TEST_ORDERS?.trim() === 'true',
    weekStart: env.WEEK_START?.trim().toLowerCase() || 'sunday',
    port: Number(env.PORT) || 3000, // Render and Railway set PORT for you
    cacheMs: 10_000,
  };

  if (missing.length) {
    throw new Error(`Missing environment variable(s): ${missing.join(', ')}. See .env.example.`);
  }
  if (!WEEK_STARTS.includes(config.weekStart)) {
    throw new Error(`WEEK_START must be one of: ${WEEK_STARTS.join(', ')}.`);
  }
  if (config.shop.includes('.')) {
    throw new Error('SHOPIFY_SHOP should be only the part before .myshopify.com, e.g. "my-dev-store".');
  }
  if (needDeviceKey && config.deviceKey.length < 32) {
    throw new Error('DEVICE_KEY is too short. Generate one with the command in .env.example.');
  }
  return config;
}
