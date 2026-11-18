# CartJoin Platform Frontend

Private global CartJoin website for services, Store/Marketplace comparison, versioned packages and assisted merchant applications. Tenant shops stay in `CartJoin-Storefront-Frontend`; their branding, catalog and commerce are isolated.

## Run and verify

Requires Bun and a Node.js version compatible with the installed Angular release.

```sh
bun install --frozen-lockfile
bun start
bun run test
bun run build
bun run typecheck
```

The development server uses port 4304. English and Arabic URLs are `/en`, `/ar`, `/en/plans`, `/ar/plans`, `/en/join` and `/ar/join`. Language switching preserves the selected page and RTL direction. Direct links, browser back/forward and application retry behavior are covered by tests.

`bun start` runs the Angular site on port 4304 and the isolated product-demo service on port 4315. The demo uses installed Chrome or Playwright Chromium (`bunx playwright install chromium`) and the built merchant, vendor and storefront Angular bundles. See [product-demo setup](scripts/product-demo/README.md) for bundle locations and origin configuration.

Serve the production build from `dist/cartjoin-platform/browser`. Use the following routing order.

1. Forward `/api/**` to Laravel and `/product-demo/**` to the renderer, retaining their paths. Include the public website origin in `PRODUCT_DEMO_PUBLIC_ORIGINS`.
2. Serve the generated indexes for `/docs/en`, `/docs/ar` and their trailing slash versions. Route deeper documentation URLs and documentation assets to the docs service. The localized roots open the product guides. Existing articles keep their original URLs.
3. Serve localized HTML and static assets before the SPA fallback. Serve `.mp4` as `video/mp4` with byte-range support and `.vtt` as `text/vtt`. Video players request a clip when a visitor chooses to watch.

The public tour library lives at `/en/workspace#guides` and `/ar/workspace#guides`. Its English and Arabic clip captions are built from the same steps as the interactive guides. After changing source captures or steps, regenerate videos with `python scripts/render-tour-clips.py` (Pillow and FFmpeg required for regeneration).

## API and application behavior

Published package versions come from `GET /api/platform/v1/plans`. A published annual offer takes priority in its currency. When that currency has only monthly billing, the yearly view shows the cost of twelve monthly payments and keeps the application linked to the published monthly plan. `POST /api/platform/v1/merchant-applications` sends business/owner contact details, requested mode, optional package and a stable request key. Unchanged retries reuse the key; corrected data creates a new key. A receipt means received for review, never automatic merchant access or payment acceptance.

Provisioning and owner handover belong to the protected admin/tenant workflows. Credentials and real provider secrets are absent from this app. Captured packages are marked test examples and no real charge occurs.

## Boundaries

Customers retain one global identity; store baskets, invoices, addresses, rewards and balances stay private. Merchant application approval is separate from customer sign-in. Discovery currently shows an honest pending-publication state and requires the later opt-in/approval backend controls. Purchases complete at the selected tenant; no cross-tenant cart or shared monetary balance is introduced.


The public feature and pricing pages have English and Arabic static HTML, description, canonical and alternate-language metadata and WebPage JSON-LD. Set PLATFORM_PUBLIC_ORIGIN to the externally served HTTP(S) origin when building to emit absolute URLs, sitemap.xml and its robots.txt reference. Public account, status and application forms are marked noindex.

The three-step application retains input while navigating back. Status lookup posts the receipt UUID and original phone to /api/platform/v1/merchant-applications/status. Customer sign-in uses /api/platform/v1/customer/login and validates or revokes the per-tab session through /api/platform/v1/customer/session. It exposes the display name. Store accounts retain their own commerce and permission checks.
