// The HTTP part: which URLs exist and who may use them. It knows nothing about
// Shopify; it just calls getStats(). That separation is what lets the tests
// run this exact code with a fake getStats and no network.

import express from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';

export function createApp({ getStats, deviceKey, log = console }) {
  const app = express();
  app.disable('x-powered-by'); // don't advertise the framework to scanners

  // For the host's health check: proves the process is up. No key, no Shopify call.
  app.get('/healthz', (req, res) => {
    res.type('text/plain').send('ok');
  });

  app.get('/stats', requireDeviceKey(deviceKey, log), async (req, res) => {
    try {
      const stats = await getStats();
      res.set('Cache-Control', 'no-store').json(stats);
    } catch (err) {
      // Full detail goes to the server log; the client only learns "try later".
      log.error(`[stats] fetch failed: ${err.message}${err.hint ? `\n  hint: ${err.hint}` : ''}`);
      res.status(503).set('Retry-After', '30').json({ error: 'upstream_unavailable' });
    }
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'not_found' });
  });

  // Anything unexpected: log it, answer with a generic 500, never a stack trace.
  app.use((err, req, res, next) => {
    log.error(`[server] ${err.stack ?? err}`);
    res.status(500).json({ error: 'internal_error' });
  });

  return app;
}

// Compares the X-Device-Key header to the real key.
//
// Why hash both and use timingSafeEqual instead of `given === expected`:
// a normal string compare stops at the first wrong character, so in theory an
// attacker could measure response times to guess the key one character at a
// time. timingSafeEqual always takes the same time, and hashing first makes
// both sides the same length, which timingSafeEqual requires.
function requireDeviceKey(expected, log) {
  const expectedHash = sha256(expected);
  return (req, res, next) => {
    const given = req.get('X-Device-Key') ?? '';
    if (timingSafeEqual(sha256(given), expectedHash)) return next();
    log.warn(`[auth] rejected ${req.method} ${req.path} (${given ? 'wrong key' : 'no key'})`);
    res.status(401).json({ error: 'unauthorized' });
  };
}

function sha256(text) {
  return createHash('sha256').update(text).digest();
}
