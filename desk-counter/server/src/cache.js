// Wraps a slow function (the Shopify fetch) so its result is reused for ttlMs.
//
// Three rules, each with a reason:
// 1. A fresh result is returned without calling Shopify. That is the point.
// 2. If a fetch is already running, later callers wait for THAT fetch instead
//    of starting their own. Without this, five requests arriving together after
//    the cache expires would make five Shopify calls (a "cache stampede").
// 3. Failures are never cached, and an expired result is never served. The
//    caller gets the error, so the board knows its numbers are not fresh,
//    and the next request tries Shopify again.
//
// `now` is a parameter so tests can control time instead of waiting.

export function createCache(load, ttlMs, now = Date.now) {
  let value;
  let loadedAt = -Infinity;
  let inFlight = null;

  return function get() {
    if (now() - loadedAt < ttlMs) return Promise.resolve(value);

    inFlight ??= Promise.resolve()
      .then(load)
      .then((result) => {
        value = result;
        loadedAt = now();
        return result;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  };
}
