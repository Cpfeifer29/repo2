// A tiny Shopify Admin API client: gets an access token with the client
// credentials grant, caches it, and runs GraphQL queries with it.
//
// How the grant works: you POST your app's client ID and secret to the store's
// token endpoint, and Shopify answers with an access token that lasts 24 hours
// (expires_in = 86399 seconds). There is no refresh token; to "refresh" you
// simply ask again. This only works when the app and the store are in the same
// organization in the Dev Dashboard.

const REFRESH_EARLY_MS = 5 * 60 * 1000; // renew 5 minutes before expiry
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_THROTTLE_RETRIES = 5;

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class ShopifyError extends Error {
  constructor(message, hint) {
    super(message);
    this.name = 'ShopifyError';
    this.hint = hint; // plain-language "what to check", or undefined
  }
}

export function createShopifyClient({ shop, clientId, clientSecret, apiVersion, sleep = defaultSleep }) {
  const baseUrl = `https://${shop}.myshopify.com`;

  let token = null;
  let expiresAt = 0; // ms since epoch
  let grantedScopes = '';
  let pendingToken = null; // shared promise, so two callers never request two tokens at once

  async function getToken() {
    if (token && Date.now() < expiresAt - REFRESH_EARLY_MS) return token;
    pendingToken ??= requestToken().finally(() => {
      pendingToken = null;
    });
    return pendingToken;
  }

  async function requestToken() {
    let res;
    try {
      res = await fetch(`${baseUrl}/admin/oauth/access_token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      // fetch() only says "fetch failed"; the real reason (ENOTFOUND, timeout...) is in err.cause.
      const detail = err.cause?.code ?? err.cause?.message ?? err.message;
      throw new ShopifyError(`Could not reach ${baseUrl}: ${detail}`, hintFor(detail));
    }

    const text = await res.text();
    if (!res.ok) {
      throw new ShopifyError(
        `Token request failed with HTTP ${res.status}: ${text.slice(0, 300)}`,
        hintFor(text, res.status),
      );
    }

    const body = JSON.parse(text);
    token = body.access_token;
    // Read expires_in instead of assuming 24 hours, in case Shopify changes it.
    expiresAt = Date.now() + body.expires_in * 1000;
    grantedScopes = body.scope ?? '';
    return token;
  }

  async function graphql(query, variables = {}, { retried = false, attempt = 0 } = {}) {
    const res = await fetch(`${baseUrl}/admin/api/${apiVersion}/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': await getToken(),
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    // 401 means the token stopped working early (secret rotated, app reinstalled).
    // Throw the cached token away and try exactly once more.
    if (res.status === 401 && !retried) {
      token = null;
      return graphql(query, variables, { retried: true, attempt });
    }

    const text = await res.text();
    if (!res.ok) {
      throw new ShopifyError(`GraphQL HTTP ${res.status}: ${text.slice(0, 300)}`, hintFor(text, res.status));
    }

    const { data, errors, extensions } = JSON.parse(text);
    if (errors?.length) {
      // Shopify limits how much querying an app can do per second. Over the
      // limit, it answers THROTTLED and says how fast the allowance refills,
      // so wait that long and try again instead of failing.
      const throttled = errors.some((e) => e.extensions?.code === 'THROTTLED');
      if (throttled && attempt < MAX_THROTTLE_RETRIES) {
        await sleep(throttleDelayMs(extensions));
        return graphql(query, variables, { retried, attempt: attempt + 1 });
      }
      const message = errors.map((e) => e.message).join('; ');
      throw new ShopifyError(`GraphQL error: ${message}`, hintFor(message));
    }
    return data;
  }

  return {
    graphql,
    getToken,
    tokenInfo: () => ({ scopes: grantedScopes, expiresAt }),
  };
}

// How long to wait after THROTTLED: the points this query needs, minus the
// points available now, divided by how many points come back per second.
function throttleDelayMs(extensions) {
  const cost = extensions?.cost;
  const status = cost?.throttleStatus;
  const needed = (cost?.requestedQueryCost ?? 100) - (status?.currentlyAvailable ?? 0);
  const perSecond = status?.restoreRate || 50;
  return Math.max(1000, Math.ceil((needed / perSecond) * 1000));
}

// Turns Shopify's error text into "here is what to check". These are the
// mistakes almost everyone makes on the first run.
function hintFor(text = '', status) {
  const t = String(text);
  if (t.includes('shop_not_permitted')) {
    return 'The app and the store are not in the same Dev Dashboard organization. ' +
      'Create the dev store from Dev Dashboard > Dev stores (not from the Shopify admin), ' +
      'and check the org ID in the dev.shopify.com URL matches for both.';
  }
  if (t.includes('invalid_client') || (status === 401 && t.includes('client'))) {
    return 'Shopify rejected the client ID or secret. Copy both again from Dev Dashboard > your app > Settings.';
  }
  if (t.includes('ENOTFOUND') || status === 404) {
    return 'Check SHOPIFY_SHOP: it should be only the part before .myshopify.com, e.g. "my-dev-store". ' +
      'If the token worked but GraphQL gave 404, check SHOPIFY_API_VERSION.';
  }
  if (t.includes('not approved to access the Order object') || t.toLowerCase().includes('protected customer data')) {
    return 'Orders count as protected customer data. In Dev Dashboard > your app > Settings > Access requests, ' +
      'open "Protected customer data", select "Customer data" only (no name/email/address/phone fields), ' +
      'give your reason, and save. Dev-store-only apps do not need review.';
  }
  if (t.includes('Access denied') || t.includes('ACCESS_DENIED')) {
    return 'The installed app does not have read_orders. Add the scope in a new app version, release it, ' +
      'then approve the updated scopes on the store (Shopify does not apply new scopes automatically).';
  }
  if (t.includes('Throttled') || t.includes('THROTTLED')) {
    return 'Shopify rate limit hit. Wait a few seconds; the server cache exists to prevent this.';
  }
  return undefined;
}
