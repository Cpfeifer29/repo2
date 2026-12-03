// Keeps past days' totals in memory and refreshes them in the background.
//
// Why background: a year of orders can take many Shopify requests, far longer
// than the board's 10-second timeout. Past days rarely change (only through
// refunds and cancellations), so refreshing them every 15 minutes is plenty.
// GET /stats never waits for this. It answers with today's live numbers plus
// whatever history is already loaded; right after a restart or midnight that
// is nothing for a few seconds, and periods is null until the first load ends.

export function createHistory({
  load, // async (day) => history data for that store-local day
  ttlMs = 15 * 60 * 1000,
  retryAfterFailureMs = 60 * 1000, // don't hammer Shopify while it's failing
  now = Date.now,
  log = console,
}) {
  let state = null; // { day, data, loadedAt }
  let inFlight = null;
  let lastFailureAt = -Infinity;

  function refresh(day) {
    if (inFlight) return inFlight;
    inFlight = Promise.resolve()
      .then(() => load(day))
      .then((data) => {
        state = { day, data, loadedAt: now() };
      })
      .catch((err) => {
        lastFailureAt = now();
        log.error(`[history] refresh failed: ${err.message}${err.hint ? `\n  hint: ${err.hint}` : ''}`);
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  // Returns the loaded history for `day`, or null if there is none yet.
  // Starts a background refresh when it is missing or older than ttlMs.
  function peek(day) {
    const current = state && state.day === day ? state : null;
    const stale = !current || now() - current.loadedAt >= ttlMs;
    const coolingDown = now() - lastFailureAt < retryAfterFailureMs;
    if (stale && !coolingDown) refresh(day);
    return current;
  }

  return { peek, refresh };
}
