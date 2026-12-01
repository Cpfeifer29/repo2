# Setup: before the board arrives

Goal: by the time the board arrives, everything except flashing is installed
and tested. Each step ends with a check, so you know it worked before moving on.

## 1. Tools on your computer

**Node.js.** Install the current LTS release (from nodejs.org or with `nvm`).

- Check: `node -v` prints `v20.6` or higher. The `npm run check` script uses
  `--env-file`, which older versions do not have.

**Git and GitHub.** This project currently lives in a `desk-counter/` folder
of the `repo2` repository. That works, but a dedicated repository is cleaner
once you start; the folder can move with its history.

**VS Code + ESP-IDF extension.** The part people get wrong is the version:

- Install the ESP-IDF version Waveshare's examples for *this* board were built
  with, not simply "latest". Their docs for the sister boards say v5.3.1 or
  newer, and some individual demos pin their own version. Find the version in
  the example's README or on the board's docs page, and use the extension's
  advanced setup to install exactly that one.
- Check 1: open the `get-started/hello_world` example, set the target to
  `esp32p4`, and build. From the ESP-IDF terminal:

  ```bash
  idf.py set-target esp32p4
  ```

  ```bash
  idf.py build
  ```

- Check 2: download Waveshare's examples for the ESP32-P4-WIFI6-Touch-LCD-5 and
  build the LVGL demo. A build does not need the board. Fixing toolchain or
  component errors now is much cheaper than on Day 1.

## 2. Shopify: development store and app

Everything here happens in the Dev Dashboard (dev.shopify.com).

1. **Create the dev store from Dev Dashboard > Dev stores.** Not from the Shopify
   admin. The client credentials grant only works when the app and the store are
   in the same organization, and a store created elsewhere is not.
   - Check: the store is listed under Dev stores, and the org ID in the URL
     (`dev.shopify.com/dashboard/<org-id>`) is the one you build the app in.
2. **Create the app:** Apps > Create app > Start from Dev Dashboard. Name it.
3. **Create a version** on the Versions page: add the `read_orders` scope. The
   default App URL is fine because this app has no admin UI. Release it.
4. **Request protected customer data access.** Orders count as protected
   customer data even when you only read totals. Without this, the first order
   query fails with "This app is not approved to access the Order object".
   - Settings > Access requests > Protected customer data > Manage.
   - Select **Customer data** only. Do not request name, email, address, or phone:
     the app does not read them, and asking for less is the right habit.
   - Reason, for example: "Shows today's order count and revenue on a private
     desk display. No customer-identifying fields are read or stored."
   - Fill in the data protection details and save. Apps installed only on dev
     stores do not need review.
   - If it asks for a distribution method first, choose the custom (not public)
     option.
5. **Install the app on the dev store:** app overview > Installs > Install app >
   pick the dev store.
6. **Copy the credentials** from Settings (Client ID and Client secret) into
   `server/.env` (step 3 below). Do not paste the secret anywhere else.

Later, when you switch to your real store, run step 2 again for that store. A
store you own is not automatically in your Dev Dashboard organization. If it is
not, create a second app in the organization that owns the store. The server
code does not change, only the values in `.env`.

**Test orders.** In the dev store, enable the test payment gateway under Settings >
Payments and place a few orders from the storefront. Also create one from the
admin (Orders > Create order). The check script prints how many test orders it
skipped, so you can see which kind each one is.

## 3. Run the Shopify check

```bash
cd desk-counter/server
```

```bash
cp .env.example .env
```

Fill in `.env`, then:

```bash
npm install
```

```bash
npm test
```

```bash
npm run check
```

- Check: it prints your store's time zone, the start of "today" in UTC, how many
  orders it counted and skipped, and the JSON that `/stats` will return. If it
  fails, it prints "What to check" with the likely fix.
- Place another test order, run it again, and confirm `orders` and `lastOrderAt`
  change.

## 4. Hosting account

Create a Render or Railway account and connect it to GitHub. Do not deploy yet;
that is Week 1. Before choosing, read the current pricing. Free tiers usually
sleep when idle or limit monthly hours, and a board polling every 15 seconds
runs the service around the clock. Expect to pay for the cheapest always-on
instance once the board lives on your desk.

## 5. Device key

Generate a random key and keep it in your password manager:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

It will go into the server's `DEVICE_KEY` environment variable and the
firmware's gitignored `secrets.h`.

## 6. Decide the screen orientation

The panel is natively portrait (720x1280). Landscape works, but the whole frame
has to be rotated in software or with the ESP32-P4's PPA hardware block. That
is extra work and memory. Portrait costs nothing. Decide before designing the
UI and the case, because both depend on it.
