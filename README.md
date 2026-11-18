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

The development proxy forwards `/api/**` to the local Laravel server on port 8000 and `/docs/**` to the docs app on port 3100. Deployment must configure equivalent API/docs routing and serve the generated localized HTML before an SPA fallback; no deployment is performed by this repository.

## API and application behavior

Published package versions come from `GET /api/platform/v1/plans`. `POST /api/platform/v1/merchant-applications` sends business/owner contact details, requested mode, optional package and a stable request key. Unchanged retries reuse the key; corrected data creates a new key. A receipt means received for review, never automatic merchant access or payment acceptance.

Provisioning and owner handover belong to the protected admin/tenant workflows. Credentials and real provider secrets are absent from this app. Captured packages are marked test examples and no real charge occurs.

## Boundaries

Customers retain one global identity; store baskets, invoices, addresses, rewards and balances stay private. Merchant application approval is separate from customer sign-in. Discovery currently shows an honest pending-publication state and requires the later opt-in/approval backend controls. Purchases complete at the selected tenant; no cross-tenant cart or shared monetary balance is introduced.


The public feature and pricing pages have English and Arabic static HTML, description, canonical and alternate-language metadata and WebPage JSON-LD. Set PLATFORM_PUBLIC_ORIGIN to the externally served HTTP(S) origin when building to emit absolute URLs, sitemap.xml and its robots.txt reference. Public account, status and application forms are marked noindex.

The three-step application retains input while navigating back. Status lookup posts the receipt UUID and original phone to /api/platform/v1/merchant-applications/status. Customer sign-in uses /api/platform/v1/customer/login and validates or revokes the per-tab session through /api/platform/v1/customer/session. It exposes the display name. Store accounts retain their own commerce and permission checks.
