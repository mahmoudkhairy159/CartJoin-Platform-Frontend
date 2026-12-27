# CartJoin — Merchant platform

Merchants compare plans, apply to open a store or marketplace, and track their applications in English or Arabic.

[![CI](https://github.com/mahmoudkhairy159/CartJoin-Platform-Frontend/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/mahmoudkhairy159/CartJoin-Platform-Frontend/actions/workflows/ci.yml)

[Storefront](https://cartjoin.com) · [Merchant platform](https://platform.cartjoin.com/) · [Laravel API](https://github.com/mahmoudkhairy159/CartJoin-Backend) · [Product guides](https://github.com/mahmoudkhairy159/CartJoin-Client-Docs)

A merchant can change language partway through an application. The [application tests](src/app/app.spec.ts) cover keeping the selected plan, ignoring late responses in the old language and retrying an application when a plan retires. The [directory tests](src/app/discovery/store-directory.spec.ts) check that store listings work independently of product offers.

![English pricing page comparing the store and marketplace plans](https://raw.githubusercontent.com/mahmoudkhairy159/CartJoin-Platform-Frontend/fa359d47885c6f9ac085aa5cff8fad8e390212f2/public/guided-screens/platform-plans-en-960w.webp)


## Try it live — demo accounts

Every surface is deployed and bilingual (English / Arabic). Log in with these demo accounts:

| Surface | Link | Login (identity) | Password |
| --- | --- | --- | --- |
| Storefront — shop as a customer | [cartjoin.com](https://cartjoin.com) | `demo.user@cartjoin.test` | `Cartjoin@12345` |
| Admin dashboard | [admin.cartjoin.com](https://admin.cartjoin.com) | `demo.admin@cartjoin.test` | `Cartjoin@12345` |
| Tenant dashboard | [tenant.cartjoin.com](https://tenant.cartjoin.com) | `demo.tenant@cartjoin.test` | `Cartjoin@12345` |
| Vendor dashboard | [vendor.cartjoin.com](https://vendor.cartjoin.com) | `demo.vendor@cartjoin.test` | `Cartjoin@12345` |
| API | [app.cartjoin.com](https://app.cartjoin.com) | — | — |
| Merchant onboarding | [platform.cartjoin.com/en](https://platform.cartjoin.com/en) | — | — |
| Client guides | [docs.cartjoin.com/docs/en](https://docs.cartjoin.com/docs/en) | — | — |

The storefront login accepts the demo email or any registered mobile. Data resets with each deployment — create your own test orders freely.


## Run and verify

Use Node.js 24.15+ (24.x) and the Bun version in `package.json`. Run the development server in a separate terminal.

```sh
bun install --frozen-lockfile
bun start
bun run test
bun run build
bun run typecheck
```

The development server uses port 4304. English and Arabic URLs are `/en`, `/ar`, `/en/plans`, `/ar/plans`, `/en/join` and `/ar/join`. Language switching preserves the selected page and RTL direction. Direct links, browser back/forward and application retry behavior are covered by tests.

On small screens the menu opens at the first link. Escape closes it and returns focus to the menu button. Selecting a page moves focus to the main content. Reduced motion disables the menu entrance and smooth page scrolling.

`bun start` runs the Angular site on port 4304 and the isolated product-demo service on port 4315. The demo uses installed Chrome or Playwright Chromium (`bunx playwright install chromium`) and the built merchant, vendor and storefront Angular bundles. See [product-demo setup](scripts/product-demo/README.md) for bundle locations and origin configuration.

For a second local preview, run `bun start --port 57954`. The launcher starts the renderer on 57955 and accepts the matching loopback site origin. Both previews forward all `/api/**` requests, including the store directory and application tracking, to the local Laravel server on port 8000. Set `PRODUCT_DEMO_PORT` to choose a different renderer port.

## Manual release on WSL2

On the configured Dell, run this command as `administrator` in WSL:

```sh
cd ~/my-projects/CartJoin-Platform-Frontend && git pull --ff-only origin master && ./scripts/deploy/deploy-platform.sh
```

The script installs locked dependencies and builds beside Caddy's existing `dist/cartjoin-platform/browser` root on port 8907. It uses `rsync` to publish assets before updating the HTML, so visitors can keep using open tabs. It restarts `cartjoin-product-demo` and checks the English and Arabic pages in Chromium. The checks verify that the Features and catalog previews load photos and support SKU search without a guest session. They then open the live demo and verify **Import products**. A failed check exits with an error. If a release fails during or after publishing, the script prints the location of the previous static build when one exists.

The release script, verification command and supplied demo service default to
`https://platform.cartjoin.com`. To use a different public host, export
`PLATFORM_PUBLIC_ORIGIN` before building and include that same exact origin
in `PRODUCT_DEMO_PUBLIC_ORIGINS` in `/etc/cartjoin/product-demo.env`. The
service accepts a comma-separated list for deployments serving multiple
hosts. Set only the origins you serve. Existing installations must update
the installed unit or its override and reload systemd before restarting
the renderer. An ordinary static release does not replace the installed unit.

### Dell setup

The release command needs `rsync` and the Chromium system libraries in WSL. On a fresh Dell setup, run the following as `administrator` after installing the project's locked dependencies. Later releases install the browser version required by Playwright automatically.

```sh
sudo apt-get install -y rsync
PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" bunx playwright install --with-deps chromium
```

Keep the platform dependencies installed in the renderer checkout. It reads the three sibling production bundles from their respective `dist/<angular-project>/browser` directories. When a sibling build is unavailable locally, set its static origin in the optional `/etc/cartjoin/product-demo.env` file. These are the deployed CartJoin bundle origins on this host. Set only the roles that need a fallback. An explicitly configured origin takes precedence over the local directory for that role.

```ini
PRODUCT_DEMO_TENANT_ORIGIN=https://tenant.cartjoin.com
PRODUCT_DEMO_VENDOR_ORIGIN=https://vendor.cartjoin.com
PRODUCT_DEMO_USER_ORIGIN=https://cartjoin.com
```

The renderer fetches static files from configured origins without cookies or credentials. It intercepts the application API and uses per-visitor sample data. [Renderer settings](scripts/product-demo/README.md)

Install the supplied systemd unit on the WSL host. Its service user, working directory and browser cache match the checkout above. If Node comes from a shell version manager, add its installed bin directory to the unit's `PATH` with `systemctl edit cartjoin-product-demo`. The service must be able to resolve `node` outside an interactive shell. [Renderer service unit](scripts/deploy/cartjoin-product-demo.service)

```sh
sudo install -m 0644 scripts/deploy/cartjoin-product-demo.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now cartjoin-product-demo
```

Restart `cartjoin-product-demo` after updating its code, dependencies or environment. It listens on `127.0.0.1:4315` and accepts the public HTTPS platform origin. A restart ends active sample sessions.

Use the supplied site block in place of the existing **port 8907 block only**. Keep the sibling sites and tunnel configuration in place. Its default file root is the platform build above. To publish a staged build, set `CARTJOIN_PLATFORM_ROOT` in Caddy's environment or change the root in this block. Validate the complete active configuration with `caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile`, then reload the host's running Caddy service. [Caddy site block](scripts/deploy/platform.Caddyfile)

| Public path | Handler |
| --- | --- |
| `/api` and descendants | Laravel on 8901 |
| `/product-demo` and descendants | Renderer on 4315, with the browser's `Origin` header |
| `/`, `/docs`, and legacy localized workspace paths | Permanent redirects to `/en` or the canonical localized guide index |
| `/docs/en`, `/docs/ar` | Platform's generated localized guide indexes |
| Other `/docs/*` paths, including `/docs/_next/*` and legacy media | Next.js docs on 3100 with the full path |
| Localized pages, tour media and app assets | Caddy serves the generated files and returns 404 for unknown paths |

The [Platform Caddy configuration](scripts/deploy/platform.Caddyfile) compresses static text and marks only existing, fingerprinted Angular scripts, styles and WOFF2 fonts immutable for one year. HTML, guide screenshots and clips keep stable URLs and remain eligible for revalidation. To verify locally after a build, run `node --test scripts/deploy/platform-static.test.cjs` with Caddy on PATH or set `CADDY_BIN` to its executable. The test uses a separate loopback listener and local stand-ins for all three upstreams.

Open `/docs/en`, `/docs/ar/`, a legacy article such as `/docs/en/start` and the shopper demo through the public site. Confirm the basket opens in a fresh browser. A range request for `/tour-media/en/f-user-cart.mp4` should return HTTP 206, and its matching `.vtt` should return `text/vtt`. Roll back a release by restoring the previous site block, static root and matching renderer revision, then reloading Caddy and restarting the renderer.

The public tour library lives at `/docs/en#guides` and `/docs/ar#guides`. Its English and Arabic clip captions are built from the same steps as the interactive guides. After changing source captures or steps, regenerate videos with `python scripts/render-tour-clips.py` (Pillow and FFmpeg required for regeneration).

Use complete Remix Icon class names in templates and TypeScript. After adding or removing an icon, run `node scripts/build-icon-subset.mjs`. The generated stylesheet embeds just the SVGs used by the platform. It requires no icon font download.

### Update the Dell for the storefront directory

Run these commands in the administrator's WSL shell once Caddy and the renderer service above are in place. The two migrations create the directory publication and review records. The scheduler and a worker consuming the `maintenance` queue keep featured products up to date.

```sh
set -e
cd ~/my-projects/CartJoin-Backend
git pull --ff-only origin master
php artisan migrate --force --path=Modules/Storefront/Database/migrations/2026_11_18_220000_create_discovery_publications.php
php artisan migrate --force --path=Modules/Storefront/Database/migrations/2026_11_18_221000_bind_discovery_reviews_to_source.php
php artisan optimize
php artisan queue:restart
php artisan route:list --path=api/platform/v1/discovery

cd ~/my-projects/CartJoin-Platform-Frontend
git pull --ff-only origin master
./scripts/deploy/deploy-platform.sh

site=https://platform.cartjoin.com
curl -fsS "$site/api/platform/v1/discovery/stores?after=0"
for page in /en/discover /ar/discover /docs/en /docs/ar; do
  curl -fsSL -o /dev/null -w '%{http_code} %{url_effective}\n' "$site$page"
done
```

A successful store response can contain an empty `data.stores` array. A merchant first opts in with a storefront domain, then a platform reviewer approves it. Eligible stores appear independently of whether they share any products. Open the localized Discover page to visit a listed shop or try the labeled sample storefront. Open the dashboard tour in a fresh browser to check guest interaction.

## API and application behavior

The English and Arabic homepages show a sample watch listing, a paid order and the seller’s share after commission. The three buttons work without a demo session. Changing language keeps the selected stage. The example uses illustrative prices and stock, and changes no records.

**Try the demo first** opens the sample catalog at `/docs/en#catalog` or `/docs/ar#catalog`. Search by name or SKU, switch between photos and a list, and open a product to see its price and stock. Choose **Next · Storefront** to try the sample cart. On `/en/features` and `/ar/features`, switch between shopping, order tracking and seller earnings. The previews work without the renderer. **Open live demo** starts a separate guest session with the full controls and saved-screen fallback. The preview cart uses base prices and stays in the current preview.

في [الكتالوج التجريبي](https://platform.cartjoin.com/docs/ar#catalog)، ابحث بالاسم أو رمز المنتج، وبدّل بين الصور والقائمة، وافتح المنتج لمراجعة سعره ومخزونه. اختر **التالي · واجهة المتجر** لتجربة السلة. تتيح [صفحة المزايا](https://platform.cartjoin.com/ar/features) تجربة التسوّق ومراجعة الطلبات ومستحقات البائع. تعرض السلة الأسعار قبل العروض، وتبقى محتوياتها في المعاينة فقط. اختر **افتح العرض المباشر** لبدء جلسة تجريبية منفصلة واستخدام الواجهة الكاملة.

The home page loads the shop photo and prices as their sections enter the viewport. A direct application without a selected offer requests plans at step two. Opening a plan link still checks the selection immediately. Customer sign-in works before the registration and recovery forms load. The seller application loads on first expansion and keeps its draft while collapsed.

The guide library loads the full feature index for directory searches and screen details. Starting a tour video requests its clip and captions. The live demo uses the first saved screen for loading and offline fallback. Keep capture paths in [the bilingual image map](src/app/guides/tour-images.json) and sizes in [the dimensions map](src/app/guides/screen-image-dimensions.json) synchronized when replacing images. Run `bun run test:tour` to verify responsive assets and both catalog imports.

[Deferred view tests](src/app/app-deferred.spec.ts) cover page loading and recovery. The initial bundle budget warns at 385 kB and fails at 410 kB. Publish the browser directory as one release so that every referenced JavaScript chunk is available.

Published package versions come from `GET /api/platform/v1/plans`. A published annual offer takes priority in its currency. When that currency has only monthly billing, the yearly view shows the cost of twelve monthly payments and keeps the application linked to the published monthly plan. `POST /api/platform/v1/merchant-applications` sends business/owner contact details, requested mode, optional package and a stable request key. Unchanged retries reuse the key; corrected data creates a new key. A receipt means received for review, never automatic merchant access or payment acceptance.

On `/en/status` and `/ar/status`, the application reference and phone are sent in the body of `POST /api/platform/v1/merchant-applications/status`. Phones and six-digit codes accept Western, Arabic-Indic and extended Arabic-Indic digits. The client normalizes them before submission, including when comparing application retries.

Submission and status lookup stop waiting after ten seconds. The form shows a receipt only when the response includes a usable reference and status. If a response is incomplete or delayed, retry with the same details to recover the original reference. The client retains the pending key in this tab and never submits automatically. [Recovery tests](src/app/application-retry.spec.ts) cover interrupted requests, incomplete replies and switching languages after a failure.

For **Changes requested** (7), [MerchantCorrection](src/app/merchant-correction.ts) requests a code from `correction-challenge`. The reference, phone, challenge ID and code accompany `documents/requested`, `documents/{reference}` and `resubmit` under the same API prefix. The applicant must review the requests, upload each outstanding document and explicitly accept any proposed plan before resubmitting. The request language determines which plan name appears.

Editing the code or receiving a new challenge clears the review details and acceptance. Changing applications or leaving the tracker discards the correction form and cancels pending requests. [Correction tests](src/app/merchant-correction.spec.ts) exercise these boundaries with Angular's HTTP test backend.

The owner sign-in link carries the workspace code and the selected `lang` value. A shared Tenant dashboard can use both on first visit. A saved dashboard language takes precedence over the link. A dedicated dashboard keeps its configured workspace.

Successful resubmission returns the existing application to **Submitted** (1). Authorized platform staff provision the store. At **Store created** (5), [owner setup](src/app/merchant-owner-setup.ts) uses a separate phone challenge to set a password and obtain the workspace code. Captured packages are marked test examples and no real charge occurs.

## Boundaries

Customers retain one global identity; store baskets, invoices, addresses, rewards and balances stay private. Merchant application approval is separate from customer sign-in. Discover reads reviewed storefronts from `GET /api/platform/v1/discovery/stores`. The Products and Sellers views use the separately reviewed offers from `GET /api/platform/v1/discovery`. Each feed has its own cursor. Storefront links open the merchant's approved domain in the visitor's language. Purchases complete at the selected tenant; no cross-tenant cart or shared monetary balance is introduced. The API rechecks store and offer eligibility on each request. A content or price change requires a new offer review.


The public home, features, plans, Discover and guide indexes have English and Arabic static HTML, canonical and alternate-language URLs, and WebPage structured data. Set `PLATFORM_PUBLIC_ORIGIN` to the public HTTP(S) origin when building. The generated platform sitemap covers both languages, and `robots.txt` lists it alongside the Client Docs sitemap. Account, status and application forms are marked noindex.

The three-step application retains input while navigating back. Status lookup posts the receipt UUID and original phone to /api/platform/v1/merchant-applications/status. Customer sign-in uses /api/platform/v1/customer/login and validates or revokes the per-tab session through /api/platform/v1/customer/session. It exposes the display name. Store accounts retain their own commerce and permission checks.

Each visit to Account checks the saved session before showing the customer name, purchases or Google account settings. If the check is interrupted, **Try again** checks the same session. **Sign in again** clears the saved credential in this tab and opens the sign-in form. A rejected session returns directly to sign-in, including when a private panel reports that the current session has expired. If the session list fails to load, choose **Show signed-in sessions** to refresh it.


## Opt-in discovery and customer purchase summaries

`GET /api/platform/v1/discovery?after=<cursor>` returns only allowlisted public offers backed by current store, offer, seller, subscription, publication and stock eligibility. The store directory can list an approved shop before it shares any products. The Products and Sellers tabs use the offers feed and its own cursor. The directory has no shared basket or payment. A one-minute scheduled reconciliation updates the projection; live guards hide stale or revoked records immediately even while the queue waits.

The customer account uses `GET /api/platform/v1/customer/purchases?page=1` with its central customer session. The endpoint returns only that authenticated user’s non-guest order summaries across stores, including inactive/nonpublic stores. It excludes operational notes, addresses, payment credentials, internal IDs, documents, provider evidence and balances. Signup-origin `users.tenant_id` never filters authentication or purchases. Guest history is not merged automatically. The frontend discards late responses when the customer session changes.

Discovery/private-summary coverage lives in `src/app/discovery/discovery.spec.ts`. Backend approval, permissions, workspace isolation and stale-source tests live in Storefront `DiscoveryTest.php`. Preview media is captured from seeded local development accounts; it does not prove live provider or commercial readiness.

Local-only discovery acceptance can use an exact loopback HTTP store origin (`localhost`, `127.0.0.1`, or IPv6 loopback). Backend submission and public-read guards reject such origins outside local/testing. Production still requires an approved HTTPS public origin. Shop handoffs use the storefront's real `/product/<slug>?lang=en|ar` route and `/?lang=en|ar`; they carry no credential or customer token. Captioned documentation clips are guided sequences of genuine local CUA screenshots, not continuous recordings or evidence of live transactions.
