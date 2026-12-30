# Say goodbye to $20,000 ecommerce proposals, say hello to $20,500 proposals now

> Working notes for the article. Everything below is derived from the Ánimo Run Club repo (`animo-run-club`), its git history, and read-only queries against the live Storefront API.
> Items marked **[verify in admin]** are Shopify/Cloudflare dashboard settings I could not see from code. Confirm them before publishing.

---

## 0. The thesis (what the title is really saying)

- The code is the cheap part now. Most of this storefront (routes, components, GraphQL, i18n plumbing, Turnstile wiring) is the kind of thing an AI assistant generates well.
- The $500 is the point: **the work that remains is verification**. Generated code compiles and looks right, but nobody has proven that it:
  - charges the right amount in the right currency,
  - lands the order in the right place with the right attributes,
  - behaves in Spanish,
  - blocks bots without blocking customers,
  - survives the edge cases of a time-locked launch.
- The basic Shopify plan cannot cover this for you:
  - no custom pre-order logic,
  - no per-locale storefront with a custom domain checkout,
  - no custom bot protection on forms,
  - no launch lock/countdown with team preview,
  - no inventory or product monitoring beyond the admin dashboard.
- So the pitch is: the proposal drops from "build everything" to "generate it, then test every seam". The seams are where the money is.

---

## 1. What was built, in one paragraph

A **headless Shopify storefront**: a custom React app (Shopify **Hydrogen** on **React Router 7**) that renders every page itself and talks to Shopify only through APIs. Shopify remains the system of record for products, inventory, carts, checkout, payments, orders, customers and customer accounts. The app is deployed to **Cloudflare Workers** (not Shopify's own Oxygen host), is bilingual (EN/ES), supports **pre-orders**, sits behind a **launch countdown lock**, and protects its contact form with **Cloudflare Turnstile**.

---

## 2. System architecture (high level)

```
                    ┌──────────────────────────────┐
   Browser ───────▶ │  Cloudflare Worker (server.ts)│
                    │  1. Launch lock               │
                    │  2. Language redirect         │
                    │  3. Hydrogen context          │
                    │  4. React Router SSR          │
                    └───────┬───────────┬──────────┘
                            │           │
        Storefront API (GraphQL)   Customer Account API (OAuth + GraphQL)
        products, cart, collections,     login, orders, profile,
        menus, newsletter signup         addresses
                            │           │
                    ┌───────▼───────────▼──────────┐
                    │           SHOPIFY             │
                    │ catalog · inventory · cart ·  │
                    │ checkout · payments · orders  │
                    └───────┬──────────────────────┘
                            │ cart.checkoutUrl
                            ▼
              checkout.animorunclub.com  (Shopify-hosted checkout)

   Side services:  Cloudflare Turnstile (bot check) · Resend (email)
                   Cloudflare Stream (hero video) · DigitalOcean Spaces (images)
```

### Stack

| Layer | Choice |
|---|---|
| Framework | Shopify Hydrogen `2026.4.2` on React Router `7.14` (file-based routes via `@react-router/fs-routes`) |
| Language/build | TypeScript, Vite 8, Tailwind CSS 4 |
| Hosting | Cloudflare Workers (`wrangler.jsonc`, `main: dist/server/index.js`, static assets from `dist/client`, `nodejs_compat`) |
| Commerce backend | Shopify (Storefront API + Customer Account API) |
| i18n | `i18next` + `react-i18next`, JSON dictionaries `en.json` / `es.json` |
| Email | Resend |
| Bot protection | Cloudflare Turnstile (explicit render, server-side Siteverify) |
| Video | Cloudflare Stream iframe (home hero) |
| GraphQL types | Hydrogen codegen → `storefrontapi.generated.d.ts`, `customer-accountapi.generated.d.ts` |

### Why headless at all

- Full control of UI, routing, SEO meta, and per-locale URLs.
- Cart, checkout and payments stay on Shopify, so **we never touch card data** (PCI scope stays with Shopify).
- Custom logic (pre-orders, launch lock, Turnstile, locale routing) lives in code instead of being limited by theme/plan features.

---

## 3. Request lifecycle (the heart of the app)

Everything starts in [server.ts](../server.ts). Order matters:

1. **Launch lock**, `getLaunchLockResponse` ([launch.server.ts](../app/lib/launch.server.ts)). Before launch, every request except an allow-list is 302'd to `/countdown`.
2. **Language redirect**, `getLanguageRedirect` ([i18n.server.ts](../app/lib/i18n.server.ts)). Sends humans to the version in their language.
3. **Hydrogen context**, `createHydrogenRouterContext` ([context.ts](../app/lib/context.ts)). Creates:
   - the Storefront client (with the locale as `@inContext`),
   - the cart handler,
   - the Customer Account client,
   - the cookie session,
   - the Cloudflare cache (`caches.open('hydrogen')`).
4. **React Router handles the request** (loaders, actions, SSR). [entry.server.tsx](../app/entry.server.tsx) sets a strict **Content-Security-Policy** with a nonce.
5. **Session cookie commit** if the session changed.
6. **Language cookie refresh** on HTML responses (see Safari note below).
7. **404 → `storefrontRedirect`**, so redirects configured in Shopify admin (URL redirects) still work in a headless setup.

Required env: `SESSION_SECRET` (hard fail if missing).

---

## 4. Storefront ↔ Checkout ↔ Account: how the three connect

This was the hardest integration and the thing worth explaining carefully.

### 4.1 Storefront (browse + cart)
- Product/collection/search/menu data comes from the **Storefront API** via loaders. Heavy reads use `storefront.CacheLong()`.
- Cart operations go through a single route, [cart.tsx](../app/routes/($locale).cart.tsx). Its `action` switches on Hydrogen's `CartForm.ACTIONS`:
  - `LinesAdd`, `LinesUpdate`, `LinesRemove`
  - `DiscountCodesUpdate`
  - `GiftCardCodesAdd`, `GiftCardCodesRemove`
  - `BuyerIdentityUpdate`
- Hydrogen stores the cart ID in a cookie (`cart.setCartId`). `AddToCartButton` uses optimistic UI, so the line appears before the server confirms.
- `/discount/:code` ([discount.$code.tsx](../app/routes/($locale).discount.$code.tsx)) applies a discount from a link, with an open-redirect guard (`//` in the redirect param is rejected).
- `/cart/:lines` supports permalinks that preload a cart.

### 4.2 Checkout
- The cart's `checkoutUrl` is rendered as a plain `<a href target="_self">` in [CartSummary.tsx](../app/components/CartSummary.tsx). Checkout is **not** built by us. It is Shopify's hosted checkout.
- `PUBLIC_CHECKOUT_DOMAIN=checkout.animorunclub.com` is the shop's primary domain, so the checkout URL is on a branded subdomain.
  - The CSP needs this domain in `createContentSecurityPolicy({shop: {checkoutDomain, storeDomain}})`.
  - The consent/analytics config uses it too.
- Payments verified live via the Storefront API:
  - currency: **USD** (only presentment currency),
  - cards: Visa, Mastercard, Amex, Discover, Diners,
  - wallets: **Shopify Pay, Apple Pay, Google Pay**,
  - ships to: **US only**.
- Because checkout is Shopify-hosted, **payment processing, tax, shipping rates and the order record are Shopify's job**. Our job is to give it a correct cart.

### 4.3 Customer account
- Uses Shopify's **new Customer Accounts** (OAuth/PKCE, passwordless) through the **Customer Account API**, not legacy customer accounts.
- Routes:
  - `account_.login` → `customerAccount.login()` (redirects to Shopify's login)
  - `account_.authorize` → `customerAccount.authorize()` (OAuth callback)
  - `account_.logout` → POST only → `customerAccount.logout()`
  - `account.$` → wildcard that calls `handleAuthStatus()`, so unauthenticated users get bounced to login
  - `account` layout, `account.orders`, `account.orders.$id`, `account.profile`, `account.addresses`
- GraphQL for these lives in [app/graphql/customer-account/](../app/graphql/customer-account/).
- Order history supports search by order name or confirmation number through [orderFilters.ts](../app/lib/orderFilters.ts). It **sanitizes input** to `[A-Za-z0-9_-]` before building the query string, so users cannot inject query syntax.
- Account pages send `Cache-Control: no-cache, no-store`.
- Config in `wrangler.jsonc`: `PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID`, `PUBLIC_CUSTOMER_ACCOUNT_API_URL`.
- `customerAccount: {useCustomAuthDomain: true}` is set in [context.ts](../app/lib/context.ts). The comment explains why: the Shopify CLI tunnels through `*.trycloudflare.com`, which Hydrogen's dev-only tunnel check rejects.

### 4.4 The "connection" gotchas to mention in the article
- **Three origins, one customer.** Storefront domain, checkout domain, and Shopify's account domain must all be registered correctly.
  - **[verify in admin]** Customer Account API settings: callback URI, JavaScript origin, logout URI. They must match the production domain.
  - Note: `.shopify/project.json` still shows the old `*.tryhydrogen.dev` dev URLs. That is the CLI's cached link, not necessarily production.
- Cookies are `sameSite: lax` and `httpOnly`, which is what lets the session survive the OAuth redirect round-trip.
- Cart ↔ account: `BuyerIdentityUpdate` is supported in the cart action, so a logged-in customer's cart can be associated with them.

---

## 5. Pre-orders (custom logic the basic plan can't do)

Shopify has no native "pre-order" concept on a basic plan. The solution is a convention plus some code, all in [preorder.ts](../app/lib/preorder.ts).

**Data model (Shopify side)**
- A product metafield `custom.preorder_date`, as a date like `2026-12-18`. **Its presence is what makes a product a pre-order.**
- Live check: *Race Bottle* and *Run Cap* both carry `preorder_date = 2026-12-18`.
- **Limiting quantity** uses normal inventory, with "Continue selling when out of stock" **off**. The variant sells out at 0, which caps the pre-order run. **[verify in admin]** inventory counts and that setting per variant.

**Logic**
- `isPreorderVariant` = variant is `availableForSale` **and** product has a `preorder_date`.
- `hasPreorderVariant` drives the catalog badge.
- `formatPreorderDate` parses `YYYY-MM-DD` and formats it in the UI language ("December 18" / "18 de diciembre"). It is read **in UTC**, so the day cannot shift with the server's or visitor's time zone. This is a classic off-by-one-day bug worth a mention.

**UI behavior**
- [ProductAddToCart.tsx](../app/components/ProductAddToCart.tsx):
  - the button label switches **Add to bag → Pre-order → Sold out**,
  - pickup text appears under the button ("Ready for pickup from …").
- **Cart line attribute.** When the item is a pre-order, the line is added with `attributes: [{key: 'Pre-order', value: 'Ready for pickup from December 18'}]`.
  - This is what carries the information through **checkout, order confirmation emails, and the admin order page**, where the storefront UI doesn't exist.
  - The attribute value is always **English** (`getPreorderAttributeValue`) because Shopify's checkout/emails/orders are English-only in this setup.
- [CartLineItem.tsx](../app/components/CartLineItem.tsx) shows the pickup text in the **page's language**, recomputed from the metafield. It is only shown for non-optimistic lines carrying the attribute.
- The `preorderDate` metafield is added to both cart fragments in [fragments.ts](../app/lib/fragments.ts) and to the product query.

**Commit trail (useful for the narrative)**
- `Add pre-order support` → first version.
- `base pre-order detection on custom.preorder_date` → simplified. The first approach was replaced by one metafield as the single source of truth.

**Things to test (don't skip)**
- A mixed cart (pre-order and in-stock items) and how fulfillment sees it.
- Selling out at inventory 0, and what the button says.
- Removing the metafield after orders exist (existing orders keep the attribute).
- Spanish UI + English order attribute consistency.
- The pickup date versus the launch date (see section 9).

---

## 6. Internationalization (locale)

Two separate layers, which is the part people get wrong.

**Layer 1: Shopify content language** ([i18n.ts](../app/lib/i18n.ts))
- URL prefix scheme: `/ES-US/...` for Spanish, no prefix for English (`EN-US` default).
- `getLocaleFromRequest` parses the first path segment, and the result feeds Hydrogen's `i18n` so the Storefront API is called `@inContext(language:)`.
- Only languages published in Shopify are passed through (`SHOPIFY_SUPPORTED_LANGUAGES = EN, ES`). Anything else falls back to EN so **the API doesn't 400**.
- Live check: store has English and Español published, **one country (US)**, **one currency (USD)**.
- Every route is `($locale).something`, and every link is built with `useLocalePrefix()`.
- The cart route is locale-aware (`useCartRoute()`), so the cart and its checkout are created in the page's language. This was a specific fix (`enable spanish storefront content and locale-aware cart route`).

**Layer 2: UI strings** (`i18next`)
- [en.json](../app/i18n/en.json) / [es.json](../app/i18n/es.json) hold all UI copy.
- SSR language is set from the URL in `entry.server.tsx` **before render**, so the server HTML matches the client (no hydration flash).
- On client navigation, `useLocaleSync` in `root.tsx` calls `i18n.changeLanguage`.
- `metaT(location)` gives route `meta()` functions a translator, since they cannot use hooks.
- Collection names are translated on the frontend (`collection_names.<handle>.title`) with a fallback to Shopify's text.

**Language selection logic** ([i18n.server.ts](../app/lib/i18n.server.ts))
- Priority: the visitor's explicit switcher choice (`lang` cookie) → `Accept-Language` → English.
- Quality values (`q=`) are respected, and wildcard `*` is ignored.
- Redirects apply only to **human full-page GET loads**. They are skipped for:
  - bots (`isbot`), so every language version stays crawlable,
  - client-side navigations, because that is how the switcher works,
  - non-page paths (`/account`, `/cart/`, `/discount/`, `/newsletter/`, `/countdown`, files).
- **Safari quirk:** script-set cookies expire after 7 days in Safari (ITP). The server re-issues the `lang` cookie on HTML responses to keep its full 1-year lifetime (`languageCookieRefresh`).
- Redirects send `Vary: Accept-Language, Cookie` and `Cache-Control: private, no-store`, so a CDN cannot serve one person's redirect to another.

**Known limitation to be honest about**
- Checkout, order emails and the order attribute are **English-only** in this build. The Spanish experience stops at the cart.

---

## 7. Launch lock + countdown

- `LAUNCH_AT = 2026-12-22 23:59 America/New_York` ([launch.ts](../app/lib/launch.ts)).
- Until then, every page redirects to `/countdown`.
- **Allow-list** (regex): `/countdown(.data)?`, `/__manifest`, `/assets/*`, `/robots.txt`. These are exactly what the countdown page needs to function.
- Non-GET requests to locked paths return **403**.
- **Team preview:** open any page with `?preview=<LAUNCH_PREVIEW_TOKEN>`. The server sets an `HttpOnly` cookie lasting until launch and redirects to the clean URL.
- **Client clock can't cheat:** the countdown is computed from `serverNow` plus an offset, so a phone with a wrong clock cannot hit zero early. A 1-second grace is added before it reloads, so the server has unlocked.
- `LAUNCH_AT_OVERRIDE` is for local testing only. **Never set it in a deployed environment.**
- Root loader returns `null` on `/countdown`, so no menu or collection names leak into the page source before the drop.
- Countdown collects emails through the same newsletter function as the rest of the site.
- Lesson: the launch date was changed twice in the history (`new launch date`, `fixing the new launch date`), which is exactly why it is one constant plus one env override.

---

## 8. Bot protection: Cloudflare Turnstile + other layers

Implemented on the **contact form** ([contact-us._index.tsx](../app/routes/($locale).contact-us._index.tsx)).

**Client**
- The Turnstile script is loaded dynamically with `?render=explicit`.
- The widget is rendered with the site key supplied by the **loader** (`TURNSTILE_SITE_KEY`), so the key is not hard-coded in the bundle.
- Execution mode is **manual/execute on submit**. The form calls `turnstile.execute`, the callback receives the token, and it is injected into the form data as `cf-turnstile-response` before submitting.
- The widget is reset and re-executed after each attempt (tokens are single-use), and removed on unmount.

**Server (the part that actually matters)**
- Never trust the client. The action POSTs the token and `TURNSTILE_SECRET_KEY` to `https://challenges.cloudflare.com/turnstile/v0/siteverify`.
- Missing token → `verification_required`. Failed → `verification_failed`. Both are i18n error codes.

**Defense in depth on the same form**
- **Honeypot** field `website` (hidden with `opacity-0 pointer-events-none h-0 w-0`). If filled, the server **silently returns success** so bots don't learn they were caught.
- Field **sanitizing**: trim, strip control characters, hard max lengths (name 100, email 254, subject 100, body 5000).
- **Allow-list** of subjects (`VALID_SUBJECTS`), plus an email regex.
- Mail sent through **Resend** with `replyTo` set to the customer's address.

**CSP changes needed for Turnstile** ([entry.server.tsx](../app/entry.server.tsx))
- `scriptSrc` includes `https://challenges.cloudflare.com`.
- `frameSrc` includes `https://challenges.cloudflare.com`.
- Without both, the widget silently fails in production only. Good test-plan item.

**Honest gaps to list (these are good article material)**
- Turnstile is **only on the contact form**. The newsletter endpoint (`/newsletter/subscribe`, footer, popup, countdown) calls `customerCreate` with **no Turnstile and no honeypot**. It is the most obvious remaining spam vector, and every bot signup becomes a real Shopify customer record.
- The contact email body interpolates `firstName`, `lastName`, `email` and `body` into HTML **without escaping** (only `\n → <br>`). It is only sent to the team's own inbox, but it is still HTML injection into an email.
- No rate limiting. A Cloudflare WAF rate-limit rule would cover it **[verify in admin]**.

---

## 9. Newsletter capture

- [newsletter.server.ts](../app/lib/newsletter.server.ts) does a Storefront API `customerCreate` with `acceptsMarketing: true` and a random UUID password (passwordless by design).
- Result: the signup appears in Shopify admin → Customers as subscribed to email marketing.
- `TAKEN` (email already exists) is treated as a **soft success** to avoid leaking whether an email is registered.
- Errors are returned as **codes** (`invalid_email` | `generic`) and translated in the UI. Shopify's own error messages are English-only.
- Used in three places: footer form, drop-announcement popup, countdown page.
- Edge case: the popup stores a `popup_drop_seen` cookie for 365 days, so it only shows once.

---

## 10. Product pages and catalog

- Product loader selects the variant from URL search params (`getSelectedProductOptions`) and uses Hydrogen's optimistic variant helpers, so option clicks feel instant.
- `redirectIfHandleIsLocalized` handles translated product handles.
- Metafields displayed in accordions:
  - custom: `materials_care`, `product_care`, `capacity`, `dimensions`, `preorder_date`
  - Shopify standard category metafields: `color-pattern`, `fabric`, `headwear-features`, `target-gender`
  - Standard category fields are metaobject references, so the code reads their `label` values and drops any that duplicate a variant option name (e.g. Color).
- Separate **mobile** (bottom-sheet) and **desktop** layouts, with the footer rendered inside the mobile sheet (`ownsMobileFooter` route handle).
- Product recommendations are **deferred** (streamed after first paint), and failures are caught so they never 500 the page.
- Loader pattern used everywhere: *critical data awaited, deferred data returned as a promise.*
- SEO: per-route `meta()` with canonical, Open Graph and Twitter cards, plus a generated `sitemap.xml` and a `robots.txt` that mirrors Shopify's default disallow rules.

---

## 11. Security and platform details

- **CSP with nonce** ([entry.server.tsx](../app/entry.server.tsx)), with explicit allow-lists for:
  - scripts: Cloudflare challenges, Shopify CDN,
  - images: Shopify CDN, a DigitalOcean Spaces bucket,
  - frames: Cloudflare Stream and Turnstile.
- `assetsInlineLimit: 0` in `vite.config.ts` so the strict CSP works without base64-inlined assets.
- Session: cookie-based (`httpOnly`, `lax`), signed with `SESSION_SECRET`.
- Secrets live in `.env` locally and Worker secrets in production. Names only:
  `PUBLIC_STOREFRONT_ID`, `PUBLIC_STOREFRONT_API_TOKEN`, `PRIVATE_STOREFRONT_API_TOKEN`, `PUBLIC_STORE_DOMAIN`, `PUBLIC_CHECKOUT_DOMAIN`, `PUBLIC_CUSTOMER_ACCOUNT_API_*`, `SHOP_ID`, `SESSION_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `RESEND_TO_EMAIL`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `LAUNCH_PREVIEW_TOKEN`, `LAUNCH_AT_OVERRIDE` (local only).
- **Safari + cross-origin iframe**: Safari ignores `pointer-events: none` on cross-origin iframes. The home hero video (Cloudflare Stream) has a transparent overlay div in front so scroll and touch still work.
- Cookie consent banner and modal (stored in `localStorage`, `animo_cookie_preferences`), plus Privacy, Cookie, Terms-of-sale and Returns pages.

---

## 12. Deployment

- Build: `shopify hydrogen build --codegen` → `dist/server` + `dist/client`.
- Deploy: `npm run deploy` → `wrangler deploy` to Cloudflare Workers. Preview versions: `wrangler versions upload`.
- **[verify in admin]** Worker secrets set in Cloudflare (everything in the env list above except the three `PUBLIC_*` values already in `wrangler.jsonc`).
- **[verify in admin]** DNS: storefront apex/www → Worker, `checkout` subdomain → Shopify.
- Branch flow seen in history: feature branches → `develop` → PR → `main`.

---

## 13. What the basic Shopify plan can't do (the "why custom" list)

- Pre-orders with a date, inventory cap, bilingual messaging and order-level tagging.
- A time-locked storefront with a team preview bypass and server-authoritative countdown.
- A storefront-level bilingual experience with its own URL scheme and language negotiation.
- Custom bot protection (Turnstile + honeypot + validation) on forms, with email routing through your own provider.
- Fully custom UX (bottom-sheet product pages, optimistic cart, predictive search).
- **Product monitoring.** Honest note: it is **not** implemented in code, and the Storefront token lacks `unauthenticated_read_product_inventory`, so `totalInventory` / `quantityAvailable` return `ACCESS_DENIED`. Inventory visibility today is the Shopify admin only. If "product monitoring" is a claim in the article, frame it as a **testing/ops responsibility** (low-stock alerts, sell-through tracking, oversell checks), or a follow-up feature, not as something we shipped.

---

## 14. The $500: the test plan (this is the article's real content)

Treat each as its own test, in this order.

**Payments / checkout**
- Test-mode order with a Shopify test card, then a real $1 order later.
- Shopify Pay, Apple Pay, Google Pay on real devices (Apple Pay needs Safari + a card in Wallet).
- Declined card, expired card, 3-D Secure.
- Discount code via `/discount/CODE` and via the cart form.
- Gift card add/remove.
- Shipping rate and tax at checkout (US only, so test a non-US address and confirm it is rejected).
- Confirm the checkout is on `checkout.animorunclub.com` and not `myshopify.com`.

**Orders**
- Order appears in admin with the correct line items, `Pre-order` line property, shipping and tax.
- Confirmation email content (English), and the pre-order line shows.
- Order appears under `/account/orders`, and detail page numbers match admin.
- Order search by name and confirmation number, including malicious input (`name:* OR …`).

**Account**
- Login, authorize callback, logout on the **production domain** (not just localhost or the tunnel).
- Guest checkout → later login with the same email → order history.
- Edit profile and addresses, set a default address.
- Direct hit on `/account/orders` while logged out.

**Locale**
- Every route in EN and ES. Language switcher, cookie persistence, Safari 7-day behavior.
- Hard refresh on `/ES-US/...` renders Spanish with no flash.
- `Accept-Language: es-MX` first visit, then `fr`, then `*`.
- A crawler UA is **not** redirected.
- Add to cart from `/ES-US/` creates a cart in ES (this had a real bug).
- `meta` titles in Spanish.
- Pre-order date rendering in both languages, including a date near a month boundary.

**Pre-orders**
- Buy the last unit. Next visitor sees **Sold out**.
- Pre-order and normal item in the same cart.
- Add, remove, change quantity, and optimistic UI flicker.
- Metafield removed → product reverts to normal behavior.
- Metafield malformed (`"TBD"`) → falls back to "Ready for pickup soon".

**Launch lock**
- Before launch: any URL → countdown, POST → 403, `?preview=` token works, bad token does not.
- Exactly at launch: countdown redirects, server unlocks (1-second grace), no redirect loop.
- Wrong device clock.
- Confirm `LAUNCH_AT_OVERRIDE` is **unset** in production.
- Search engines and link previews against the countdown (OG tags).

**Bot protection**
- Turnstile happy path in production (CSP blocks only show up there).
- Missing token, expired token, replayed token.
- Honeypot filled → silent success but **no email sent**.
- Oversized fields, bad subject, bad email.
- Resend failure path.
- Then close the newsletter gap and re-test.

**Platform**
- Lighthouse and Core Web Vitals on mobile (the hero video is the likely culprit).
- CSP violations in the browser console on every page type.
- `robots.txt`, `sitemap.xml`, redirects from Shopify admin (`storefrontRedirect`).
- Cookie banner accept/reject persistence.
- Safari iOS, Chrome Android, Firefox desktop.

---

## 15. Open items and risks found while writing this

1. **Newsletter has no bot protection**, while the article says Turnstile reduced spam. Be precise: it protects the **contact form**.
2. **Contact email HTML is unescaped** (low risk, team inbox only, easy fix).
3. **Pre-order pickup date (2026-12-18) is before the launch date (2026-12-22).** Pre-orders can't be placed until launch, so the pickup date is already past on launch day. Likely a content mistake, so confirm with the client.
4. **Inventory not readable from the storefront** (missing access scope). Decide whether it is needed.
5. **Customer Account API URLs** in `.shopify/project.json` are dev tunnels. Confirm production callback/origin/logout in Shopify **[verify in admin]**.
6. **Checkout/email language is English only**, so Spanish customers switch language at checkout.
7. `README.md` and `CHANGELOG.md` are still the Hydrogen template text and don't describe this project.
8. The Customer Account `client_id` in `wrangler.jsonc` is public by design, but is committed to the repo. Fine for a public client, worth stating so nobody panics.

---

## 16. Suggested article outline

1. The joke: what a $20k ecommerce proposal pays for, and what changed.
2. The architecture diagram (section 2).
3. "Generated vs. verified": a table of which parts AI wrote easily versus which needed human proof.
4. Deep dive 1: three origins, one customer (storefront / checkout / account).
5. Deep dive 2: pre-orders on a plan that doesn't have them (metafield + line attribute).
6. Deep dive 3: locale is two problems, not one.
7. Deep dive 4: Turnstile done properly (server-side verification, CSP, defense in depth) and where it isn't applied.
8. The launch lock.
9. The test plan (section 14) as the "$500".
10. What we'd do next: monitoring, rate limiting, inventory scope, Spanish checkout.

---

## Appendix: file map

| Concern | Files |
|---|---|
| Entry / pipeline | `server.ts`, `app/entry.server.tsx`, `app/entry.client.tsx`, `app/lib/context.ts`, `app/lib/session.ts` |
| Routing | `app/routes.ts`, `app/routes/($locale).*.tsx` |
| Cart & checkout | `app/routes/($locale).cart.tsx`, `app/components/Cart*.tsx`, `AddToCartButton.tsx`, `ProductAddToCart.tsx`, `app/lib/fragments.ts` |
| Account | `app/routes/($locale).account*.tsx`, `app/graphql/customer-account/*` |
| Pre-orders | `app/lib/preorder.ts`, `ProductAddToCart.tsx`, `CartLineItem.tsx`, `ProductItem.tsx` |
| i18n | `app/lib/i18n.ts`, `app/lib/i18n.server.ts`, `app/i18n/*` |
| Launch lock | `app/lib/launch.ts`, `app/lib/launch.server.ts`, `app/routes/countdown.tsx` |
| Bot protection / forms | `app/routes/($locale).contact-us._index.tsx`, `app/lib/newsletter.server.ts` |
| Product pages | `app/routes/($locale).products.$handle.tsx`, `ProductDesktopLayout.tsx`, `ProductMobileLayout.tsx`, `app/lib/product.ts` |
| Config | `wrangler.jsonc`, `vite.config.ts`, `react-router.config.ts`, `.graphqlrc.ts` |
