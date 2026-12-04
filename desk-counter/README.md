# Desk Counter

A 5-inch desk display that shows today's Shopify revenue and order count, and
chimes on every new order.

```
Shopify Admin API  <--(client credentials token, read_orders)--  Node server (Render/Railway)
                                                                      |
                                              GET /stats, X-Device-Key, HTTPS, cached 10 s
                                                                      |
                                                       ESP32-P4 board (polls every 15 s)
```

The board never talks to Shopify and never holds Shopify credentials. If the
board is lost or opened up, the worst anyone gets is a key that reads one JSON
file, and you can rotate that key on the server.

## Layout

| Path | What it is |
|---|---|
| `server/src/index.js` | Entry point: wires everything together, starts listening |
| `server/src/app.js` | Routes: `GET /stats` (needs `X-Device-Key`), `GET /healthz` |
| `server/src/cache.js` | 10-second cache that shares one in-flight fetch |
| `server/src/config.js` | Reads and checks environment variables at startup |
| `server/src/shopify.js` | Token (client credentials grant) + GraphQL client, with rate-limit retries |
| `server/src/stats.js` | Which orders count, today's summary, per-day totals, the Shopify queries |
| `server/src/periods.js` | Calendar math for yesterday/week/month/year and adding them up |
| `server/src/history.js` | Keeps past days in memory, refreshed in the background every 15 minutes |
| `server/src/service.js` | Builds the full `/stats` answer from today + history |
| `server/src/money.js` | Exact money adding and currency formatting |
| `server/scripts/check-shopify.js` | `npm run check`: one-shot Shopify test |
| `server/test/` | `npm test`, no Shopify store needed |
| `firmware/` | ESP-IDF project (from Day 1) |
| `docs/setup.md` | Do this now, before the board arrives |
| `docs/day1-hardware.md` | Do this the day the board arrives |
| `docs/deploy.md` | How the server is hosted on Render, and how to test and rotate keys |

## The /stats contract

The server and the firmware both depend on this shape, so it is the one thing
to change carefully.

```json
{
  "day": "2026-12-18",
  "timezone": "America/New_York",
  "currency": "USD",
  "revenue": "1240.50",
  "revenueDisplay": "$1,240.50",
  "orders": 18,
  "lastOrderId": "gid://shopify/Order/123",
  "lastOrderAt": 1797621247,
  "updatedAt": "2026-12-18T19:14:12.000Z",
  "periods": {
    "today":     { "orders": 18,   "revenue": "1240.50",   "revenueDisplay": "$1,240.50" },
    "yesterday": { "orders": 22,   "revenue": "1530.00",   "revenueDisplay": "$1,530.00" },
    "week":      { "orders": 95,   "revenue": "6620.75",   "revenueDisplay": "$6,620.75" },
    "month":     { "orders": 301,  "revenue": "20915.10",  "revenueDisplay": "$20,915.10" },
    "year":      { "orders": 4120, "revenue": "288040.00", "revenueDisplay": "$288,040.00" }
  },
  "periodsUpdatedAt": "2026-12-18T19:05:00.000Z"
}
```

| Field | Notes |
|---|---|
| `day` | Store-local date. "Today" starts at midnight in the store's time zone. |
| `revenue` | A string, so it is exact. The board does no math with it. |
| `revenueDisplay` | Formatted by the server (symbol, separators, correct decimals per currency). The board just draws it. |
| `orders` | Orders created today, excluding cancelled (and test orders in production). |
| `lastOrderAt` | Epoch seconds of the newest counted order, or `null`. Drives the chime. |
| `updatedAt` | When the server fetched from Shopify. Debugging only; see "Updated Xs ago" below. |
| `periods` | Today, yesterday, and this week, month and year **so far** (weeks start Sunday; `WEEK_START=monday` changes that). `null` for a few seconds after a restart or midnight, while past days load. |
| `periodsUpdatedAt` | When past days were last fetched. They refresh every 15 minutes; `today` inside `periods` is always live. |

If Shopify is unreachable, `/stats` will return HTTP 503 rather than old data
that looks fresh. The board keeps showing its last numbers.

## Design decisions (and why the first plan changed)

**Chime rule.** The original rule was "lastOrderId changed and the count went
up". It has two holes. At midnight the count resets, so if the board misses the
`0` (an outage over midnight, or an order in the first few seconds), the first
order of the day goes 18 -> 1, which is not "up", and nothing chimes. And if
the newest order is cancelled, `lastOrderId` changes *backwards* to the previous
order. The fix is to use a signal that only moves forward:

1. First successful fetch after boot: remember `day`, `orders`, `lastOrderAt`. No chime.
2. After that, chime once if `lastOrderAt` is newer than the remembered one,
   **or** `day` is unchanged and `orders` went up (two orders in the same second).
3. Remember the new values.

Several orders between two polls give one chime. That is deliberate.

**"Updated Xs ago" is measured on the board.** Record `esp_timer_get_time()` at
the last successful fetch and show the difference. Comparing the server's
`updatedAt` to the board's clock would mix two clocks and the 10 s server cache.
This also means no v1 feature depends on SNTP. Keep SNTP for a clock display
later. By default ESP-IDF's TLS does not check certificate dates, so HTTPS works
before time is synced. If you ever turn that check on, sync time first.

**Time zones.** The server runs in UTC on Render/Railway. `new Date().setHours(0)`
would end your day at 7 pm Eastern. The server asks Shopify for the store's
`ianaTimezone` and computes midnight with Luxon, which handles daylight saving.
There is a test for exactly this.

**Money.** Shopify sends amounts as strings like `"16.2"`. Adding them as JS
numbers drifts (`0.1 + 0.2`), so the server adds whole thousandths and formats
with `Intl.NumberFormat`.

**Revenue will not match Shopify Analytics exactly.** Analytics "Total sales"
uses its own formula (returns, discounts, taxes). Ours is "sum of current totals
of today's non-cancelled orders". Check it against the Orders list.

**Latency.** Worst case from checkout to chime is about 25 s (10 s cache + 15 s
poll), plus a few seconds for Shopify's search index. That is fine for v1. For
near-instant chimes later, subscribe the server to the `orders/create` webhook.

**Screen: landscape, 1280x720.** Layout plan: period name and Wi-Fi icon on top,
the revenue number as large as the width allows, order count under it, a row of
Today / Yesterday / Week / Month / Year buttons, and "updated Xs ago" at the
bottom. The panel is natively portrait, so the firmware rotates it; portrait is
the fallback.

**Big digits need a custom font.** LVGL's built-in fonts stop at 48 px. Generate
one at 160-200 px with the LVGL font converter containing only the glyphs you
need (`0-9 $ , .` plus your currency symbol). The font is a bitmap, so a glyph
you leave out simply does not render.

**Watchdog.** The task watchdog is on by default but only watches the idle
tasks. Add your network task with `esp_task_wdt_add(NULL)`, reset it once per
loop, and set the timeout (for example 60 s) well above the HTTP timeout (10 s)
plus the TLS handshake. Never reset it from a timer: that defeats it. Separately,
count consecutive failures and `esp_restart()` after about 10 minutes of them.
The watchdog catches a hung task. The counter catches a task that runs but
never succeeds.

**Audio gets its own task.** The network task sends "chime" to it through a
FreeRTOS queue, so a 2-second sound never blocks polling or the UI. Silence on
the first try is almost always the amplifier enable (PA) pin not being driven.

**Secrets.** `server/.env` and `firmware/**/secrets.h` (Wi-Fi password, device
key, server URL) are gitignored. Commit only `.env.example` / `secrets.example.h`.

**Selling it later.** The client credentials grant only works for stores in your
own Dev Dashboard organization. A product for other merchants needs a public
app (OAuth authorization code grant, Shopify review, per-store tokens, device
pairing). None of that changes the firmware if the board only ever knows
"a URL and a key". Keep it that way.

## Roadmap

- [x] **Before the board (done Dec 4):** `docs/setup.md`
- [ ] **Day 1 (board arrives Dec 21):** `docs/day1-hardware.md`
- [x] **Week 1, server:** token refresh, `/stats`, device key, cache; tested
      against the dev store; deployed on Render (`docs/deploy.md`)
- [ ] **Week 2, firmware:** Wi-Fi, SNTP, polling, LVGL dashboard
- [ ] **Week 3:** chime and sound switch
- [ ] **Week 4:** reliability, 3-day soak test, switch to the real store

After v1 (ideas, not scheduled):

- **Sales periods (server done, Dec 3):** `/stats` now returns today, yesterday,
  week, month and year. Still to do: the on-screen design (Week 2), for example
  tap to switch period. The year needs `read_all_orders` once the store has
  orders older than 60 days; see `docs/deploy.md`. We add orders up ourselves
  rather than using ShopifyQL, because ShopifyQL needs access to customer
  names, emails and addresses, which this app never otherwise touches.
- **More history ideas:** "vs. yesterday at this time", a 7-day mini chart.

Phase 2 (selling to other merchants) is deliberately out of scope until v1 has
survived its soak test.
