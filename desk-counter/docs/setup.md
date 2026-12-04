# Setup: before the board arrives

Goal: by the time the board arrives, everything except flashing is installed
and tested. Each step ends with a check, so you know it worked before moving on.

## 1. Tools on your computer

**Node.js.** Install the current LTS release (from nodejs.org or with `nvm`).

- Check: `node -v` prints `v20.6` or higher. The `npm run check` script uses
  `--env-file`, which older versions do not have.
- Windows PowerShell: if `npm -v` says "running scripts is disabled on this
  system", run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`
  once. If that is not allowed (a managed computer), type `npm.cmd` instead of
  `npm` everywhere.

**Git and GitHub.** This project currently lives in a `desk-counter/` folder
of the `repo2` repository. That works, but a dedicated repository is cleaner
once you start; the folder can move with its history.

**ESP-IDF + VS Code.** Waveshare's guide for this board
(docs.waveshare.com/ESP32-P4-WIFI6-Touch-LCD-5/ESP-IDF) recommends ESP-IDF
V5.3.1 or later, shows V5.5.2 in its screenshots, and says to pick the version
that matches the board's examples. Use the newest **v5.5.x**, not "latest":
ESP-IDF 6.x is a new major version that the board's examples may not support yet.

1. Download the ESP-IDF Installation Manager (EIM) from dl.espressif.com/dl/eim/.
   On the **Offline Installer** tab choose **Windows** and the v5.5.x version.
   Two files download: the offline package (`.zst`) and `eim-gui-windows-x64.exe`.
   Keep them in the same folder.
2. Run `eim-gui-windows-x64.exe` > **Install from archive** > keep the default
   path (no spaces) > **Start installation**. It takes a while.
3. At the end: **Finish installation** > **Install driver** (the USB driver for
   the board).
4. Install VS Code (code.visualstudio.com). Tick *Add "Open with Code" action to
   Windows Explorer file context menu* during setup.
5. In VS Code: Extensions (Ctrl+Shift+X) > search **ESP-IDF** > Install. Version
   2.0 and later finds the EIM install by itself.
6. Check it: Command Palette (F1) > **ESP-IDF: Doctor Command**.
- Check 1: open the `get-started/hello_world` example, set the target to
  `esp32p4`, and build. From the ESP-IDF terminal:

  ```bash
  idf.py set-target esp32p4
  ```

  ```bash
  idf.py build
  ```

- Check 2: download Waveshare's examples for this board
  (github.com/waveshareteam/ESP32-P4-WIFI6-Touch-LCD-5, green **Code** button >
  **Download ZIP**) and build `08_lvgl_demo_v9` with target `esp32p4`. A build
  does not need the board. Fixing toolchain or component errors now is much
  cheaper than on Day 1.

## 2. Shopify: development store and app

The rule that shapes every step: the client credentials grant only works when
the app and the store are in the **same Dev Dashboard organization**. So open
the Dev Dashboard from your real store. Then the app, the dev store and the
real store all share one organization, and Week 4's switch to the real store is
an install plus two `.env` changes, with no second app.

1. **Open the Dev Dashboard from your real store's admin.** Click the store name
   (top right) > View Dev Dashboard, or Settings > Apps > Develop apps (then
   "Build apps in Dev Dashboard" if that button appears). If you are not the
   store owner, the owner must give you the App developer role first.
   - Check: the URL is `dev.shopify.com/dashboard/<org-id>`. Write the org ID
     down; everything below must happen under it.
2. **Create the dev store:** Stores > Create store > Dev. The name becomes its
   `something.myshopify.com` address and **can never be changed**, so pick a
   plain one such as `yourname-desk-test`. Any plan works for this. Tick
   "Generate test data" if offered, so it has products to order.
   - Check: the store appears in the Stores list of the same org.
3. **Create the app:** Apps > Create app > Start from Dev Dashboard. Name it
   (for example "Desk Counter"), then Create.
4. **Create a version:** on the app's Versions page, add the scope `read_orders`.
   Leave the App URL at its default; this app has no screen inside Shopify.
   Click Release. A version is a snapshot of the app's settings; a store only
   gets what a released version asks for.
5. **Request protected customer data access.** Orders count as protected
   customer data even when you only read totals. Without this, the first order
   query fails with "This app is not approved to access the Order object".
   - Settings > Access requests > Protected customer data > Manage.
   - Select **Customer data** only. Do not request name, email, address, or phone:
     the app never reads them, and asking for less is the right habit.
   - Reason, for example: "Shows today's order count and revenue on a private
     desk display. No customer-identifying fields are read or stored."
   - Complete the data protection details and save. For a custom app in your own
     organization this level is available without a review.
6. **Install the app on the dev store:** app overview > Installs card > Install
   app > choose the dev store > Install. The screen lists `read_orders`; that
   is the store agreeing to what the app may read.
7. **Copy the credentials:** app Overview > Credentials card. Use the copy buttons for the Client ID and Client secret, and paste them
   straight into `server/.env` (section 3). Nowhere else: not a chat, not an
   email, not a screenshot. Anyone with both can read your orders. If the secret
   ever leaks, rotate it in the same Settings page.

**Test orders.** In the dev store's admin, enable the test payment gateway under
Settings > Payments and place a few orders from the storefront (dev stores are
password protected; the password is under Online Store > Preferences). Also
create one from the admin (Orders > Create order). The check script prints how
many test orders it skipped, so you can see which kind each one is.

If you have no real store yet, create a free Partner account at dev.shopify.com
instead and do steps 2-7 there. The Week 4 switch then needs a second app in the
real store's organization; the code does not change, only `.env`.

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

## 3b. Run the server locally

Add a `DEVICE_KEY` to `.env` (section 5 has the command), then:

```bash
npm run dev
```

In a second terminal, ask it for the stats the way the board will. A browser
cannot send the `X-Device-Key` header, which is why this uses curl (built into
Windows 10+, macOS and Linux). Replace `YOUR_KEY` with the key from `.env`.

In Windows PowerShell, type `curl.exe`, not `curl`: there, plain `curl` is a
nickname for a different PowerShell command that rejects these options.

```powershell
curl.exe -i -H "X-Device-Key: YOUR_KEY" http://localhost:3000/stats
```

On macOS or Linux, the same command with `curl` instead of `curl.exe`.

- Check: `200 OK` and your numbers. Without the header you get `401`. With
  Shopify unreachable you get `503`, and the server's terminal says why.
- Run it twice within 10 seconds: the second answer comes back instantly, from
  the cache.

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

**Decided (Dec 4): landscape, 1280x720.** The panel is natively portrait
(720x1280), so the firmware rotates the frame (LVGL with the ESP32-P4's PPA
hardware block). Chosen because a dollar amount is wide: landscape gives about
1.75 times more width for the revenue number, sits more stably on a desk, and
fits full-word period buttons in one row. Fallback if rotation causes trouble:
portrait, which needs no server changes.
