# WurstWerk

Website for WurstWerk — German style sausage, at WurstWerk pop-ups. Live at **https://wurstwerk.party**.

The code lives on GitHub. A Cloudflare **Worker** named `wurstwerk` (Workers Builds, connected to this repo) runs `npx wrangler deploy` on every push to `main`, so commits go live in about a minute. Cloudflare also runs the domain's DNS and forwards the site's email addresses.

## What's here

| Path | Purpose |
|---|---|
| `public/index.html` | The whole site: landing, pop-up info, pickup ordering, event booking |
| `public/menu.json` | Menu items, prices and descriptions (read by the page *and* the payment code) |
| `public/popup.json` | Next pop-up: date, hours, place, address |
| `public/img/` | Logos (emblem, neon badge, butcher badge, favicon) |
| `worker.js` | Worker entry: sends `/api/*` to the payment code, everything else to `public/` |
| `functions/api/config.js` | Tells the page whether Square payments are switched on |
| `functions/api/pay.js` | Charges the card through Square; prices the cart from `public/menu.json`; holds stock before charging |
| `functions/api/stock.js` | Stock counts: read by the order page, set from `admin.html` |
| `functions/inventory.js` | The live stock counts (a Cloudflare Durable Object) |
| `public/admin.html` | Password-protected page for setting stock counts (wurstwerk.party/admin) |
| `wrangler.jsonc` | Worker config: name, custom domains, static files folder |

Only the `public/` folder is published as website files. No build step.

## Editing the menu, prices and emails

- **Menu and prices:** edit `public/menu.json`. Prices are in dollars (e.g. `"price": 10`). Keep each item's `id` unchanged once orders are live.
- **Sales tax:** `"taxRate"` at the top of `public/menu.json`, as a percent (currently `8.25` for Austin). The cart shows it and Square records it as "Sales Tax" on each order.
- **Next pop-up ("Find Us" section):** edit `public/popup.json`:
  - `show` — `true` to display the section, `false` to hide it
  - `date`, `hours`, `place`, `address`, `note` — text shown on the site ("Get Directions" opens Google Maps for `place` + `address`)
- **Emails:** open `public/index.html` and find the `EDIT ME` block near the bottom:
  - `orderEmail` — where orders are sent when online payment is off
  - `eventEmail` — where event inquiries go


To change a file on github.com: open it, click the pencil icon, edit, then **Commit changes**. Cloudflare deploys the update within about a minute.

## Cloudflare setup (already done)

- **Worker:** `wurstwerk`, connected to `ayoho3-cmyk/wurstwerk`, branch `main`, deploy command `npx wrangler deploy`, root `/`.
- **Custom domains:** `wurstwerk.party`, `www.wurstwerk.party`, `wurstwerk.wurstwerk.party` — declared in `wrangler.jsonc`. Add or remove domains there, not in the dashboard, or the next deploy will put them back.
- **Email routing:** Cloudflare → `wurstwerk.party` → **Email → Email Routing**. Route `orders@` and `events@` to your inbox (verify the destination address once). Forwarding is receive-only.

## Square payments

Until all four values are set, the site automatically falls back to email ordering (pay at pickup).

1. Square Developer Console → app **WurstWerk Website** → **Credentials** / **Locations**.
2. Cloudflare → **Workers & Pages → wurstwerk → Settings → Variables and Secrets → Add**:

   | Name | Type | Sandbox value | Production value |
   |---|---|---|---|
   | `SQUARE_ENV` | Text | `sandbox` | `production` |
   | `SQUARE_APPLICATION_ID` | Text | `sandbox-sq0idb-dtEmvQIwCGr-_wmu23Oorw` | Production Application ID (`sq0idp-…`) |
   | `SQUARE_LOCATION_ID` | Text | `L16S2BCG76PAJ` (Default Test Account) | Your real location's ID |
   | `SQUARE_ACCESS_TOKEN` | **Secret** | Sandbox access token | Production access token |

   All four must come from the same mode. `wrangler.jsonc` sets `keep_vars: true`, so deploys never wipe these.
3. **Deploy** (save the variables with *Deploy*, or push any commit).
4. Test on the live site with Square's sandbox card `4111 1111 1111 1111`, any future expiry, any CVV, any ZIP. Payments appear in the Square **Sandbox** dashboard.
5. To go live, replace all four with the production values and deploy.

Never put the access token in the code or the repository — it only goes in Cloudflare as a Secret.

## Order alerts (Telegram)

After each successful card payment, the Worker sends the total, items, customer name and phone, and notes to your Telegram. It is skipped until both secrets are set, and an alert failure never affects the order. Failures show in the Worker logs as "Telegram alert failed".

1. In Telegram, message **@BotFather** → `/newbot` → pick a name and a username ending in `bot`. Copy the **bot token** it gives you.
2. Open your new bot and press **Start** (a bot can only message people who have started it).
3. Get your chat ID: message **@userinfobot** and copy the **Id** number it replies with.
4. Cloudflare → wurstwerk → Settings → Variables and Secrets → Add, both as **Secret**:
   - `TELEGRAM_BOT_TOKEN` — the token from BotFather
   - `TELEGRAM_CHAT_ID` — your Id number
5. Deploy, then place a real order to test.

## Stock counts

Open **https://wurstwerk.party/admin** on your phone, sign in with the admin password, and set how many of each item you have. Every item starts as **Unlimited** (not tracked) until you give it a number.

- Each paid card order takes its items off the count. At 0 the menu shows **Sold out** and the item can't be added; at 5 or fewer it shows "Only N left".
- Stock is held before the card is charged and given back if the payment fails, so two people can never both buy the last one.
- The Telegram alert for each order lists what's left of the items in it ("SOLD OUT" when one hits 0).
- The admin page and the order page refresh the counts on their own every 20–30 seconds.
- Email-ordering mode (Square off) doesn't change the counts.

Setup (once): Cloudflare → wurstwerk → Settings → Variables and Secrets → Add `ADMIN_PASSWORD` as a **Secret** (pick a strong password), then Deploy. The counts themselves live in a Durable Object declared in `wrangler.jsonc` — nothing to set up in the dashboard.

## How orders work

**With Square on:** the customer pays by card in the cart. The Worker re-prices the cart from `public/menu.json`, creates an itemized Square **order** with sales tax, and charges exactly the order total — so tax appears in Square's sales-tax reports and receipts list each item. The payment's note in your Square dashboard holds everything for the pickup: items, name, phone and notes.

**With Square off:** "Send Order" opens the customer's email app with the full order addressed to `orderEmail`, and customers pay at pickup.

## Local testing

```bash
npx wrangler dev
```

Put test values in a `.dev.vars` file (git-ignored) using the same four names, plus `ADMIN_PASSWORD`. Optionally set `SQUARE_API_BASE` / `TELEGRAM_API_BASE` to point at local mock APIs.
