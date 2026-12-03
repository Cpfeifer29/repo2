import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

const GOOD = {
  SHOPIFY_SHOP: 'my-dev-store',
  SHOPIFY_CLIENT_ID: 'id',
  SHOPIFY_CLIENT_SECRET: 'secret',
  DEVICE_KEY: 'a'.repeat(64),
};

test('valid settings load, with sensible defaults', () => {
  const c = loadConfig(GOOD);
  assert.equal(c.shop, 'my-dev-store');
  assert.equal(c.apiVersion, '2026-10');
  assert.equal(c.includeTestOrders, false);
  assert.equal(c.port, 3000);
});

test('names every missing variable at once', () => {
  assert.throws(() => loadConfig({}), /SHOPIFY_SHOP, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET, DEVICE_KEY/);
});

test('catches the full domain pasted into SHOPIFY_SHOP', () => {
  assert.throws(() => loadConfig({ ...GOOD, SHOPIFY_SHOP: 'my-dev-store.myshopify.com' }), /only the part before/);
});

test('rejects a short, guessable device key', () => {
  assert.throws(() => loadConfig({ ...GOOD, DEVICE_KEY: 'password123' }), /too short/);
});

test('weeks start on Sunday unless WEEK_START says otherwise', () => {
  assert.equal(loadConfig(GOOD).weekStart, 'sunday');
  assert.equal(loadConfig({ ...GOOD, WEEK_START: 'Monday' }).weekStart, 'monday');
  assert.throws(() => loadConfig({ ...GOOD, WEEK_START: 'friday' }), /WEEK_START/);
});

test('the check script does not need a device key', () => {
  const { DEVICE_KEY, ...rest } = GOOD;
  assert.doesNotThrow(() => loadConfig(rest, { needDeviceKey: false }));
});
