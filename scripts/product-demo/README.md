# Product demo renderer

The public Features page and product tour start with local English and Arabic previews. Product search, list and grid layouts, the sample cart, card activity, order details and seller earnings work without a renderer. Opening a product, switching tabs or following tour steps from a preview must not create a session.

**Open live demo** loads the viewer on demand. It opens the CartJoin tenant dashboard, vendor dashboard or storefront in an isolated Chromium context. The viewer displays native-resolution frames and forwards clicks, typing, scrolling and keyboard input. **Back to preview** releases the session. The live demo has its own basket and offers. Preview quantities stay in memory in the current sample store and use prices before offers.

## Run locally

1. Install the platform's dependencies, including Playwright, and install the matching Chromium browser with `bunx playwright install chromium`. An existing Chrome installation can be selected with `PRODUCT_DEMO_BROWSER_CHANNEL=chrome`.
2. Build the tenant dashboard, vendor dashboard and storefront using their normal production builds in sibling repositories. The service finds the first Angular project in each sibling's `angular.json` and reads its compiled `dist/<project>/browser` directory.
3. From the platform root, run `node scripts/product-demo/server.cjs`. Start the platform with its development proxy and open the dashboard demo at the platform origin.

The service listens on loopback port 4315. Proxy `/product-demo` to it without stripping the prefix. Preserve the browser's `Origin` header. The default accepted platform origins are `http://localhost:4304` and `http://127.0.0.1:4304`.

| Setting | Use |
| --- | --- |
| `PRODUCT_DEMO_PORT` | Internal renderer port |
| `PRODUCT_DEMO_PUBLIC_ORIGINS` | Comma-separated list of exact public platform origins |
| `PRODUCT_DEMO_BROWSER_CHANNEL` | An installed Playwright Chromium channel |
| `PRODUCT_DEMO_TENANT_BUNDLE`, `PRODUCT_DEMO_VENDOR_BUNDLE`, `PRODUCT_DEMO_USER_BUNDLE` | Compile-output directory for a role, overriding sibling discovery |
| `PRODUCT_DEMO_TENANT_ORIGIN`, `PRODUCT_DEMO_VENDOR_ORIGIN`, `PRODUCT_DEMO_USER_ORIGIN` | Optional server-configured origins for compiled static bundles. An origin overrides local directory lookup for that role. The renderer also answers a bundle’s absolute API requests for its own role from local sample data. |

With Chromium and the tenant dashboard build available, run `bun run test:tour` to check the catalog’s shared action styling and import link in English and Arabic. The same command decodes the sample product photos and tour images to check dimensions and the 480w and 960w sources.

The sample storefront invoice includes a read-only order change history with no eligible items. Only orders belonging to the requested invoice can open that history. Run `node --test scripts/product-demo/guest-fixtures.test.cjs` to check the sample API responses and rejected writes.

The renderer looks for `CartJoin-Tenant-Dashboard-Frontend`, `CartJoin-Vendor-Dashboard-Frontend` and `CartJoin-Customer-Frontend` first. It also recognizes the GitHub clone name `CartJoin-Storefront-Frontend` and the earlier `Angular-Multitenancy-Ecommerce-*` directories. If you keep multiple copies, choose the intended build using the bundle settings above.

## Visitor requests

| Method and path | Body | Result |
| --- | --- | --- |
| `POST /product-demo/sessions` | `role` of `tenant`, `vendor` or `user`, `lang` of `en` or `ar`, optional `view`, optional integer `width` and `height` | `201` with the first frame and an opaque session ID |
| `POST /product-demo/sessions/:id/action` | One action such as `{"type":"click","x":0.4,"y":0.5}` or `{"type":"resize","width":1440,"height":900}` | Updated frame from the same open page |
| `DELETE /product-demo/sessions/:id` | Empty | Closes the context and discards its state |

An optional starting view opens the corresponding page in the compiled app. The merchant workspace accepts `catalog` and `orders`, the storefront accepts `shop` and `gift-cards`, and the vendor workspace accepts `settlements`. Omitting `view` opens the role's home as usual. The same view names work with the `view` action. The gift-card demo illustrates card history and the purchase form using sample data. It cannot issue redeemable codes or send payments.

Frames include PNG image data, native viewport dimensions, the current path and a list of visible controls that keyboard users can activate. Pointer coordinates are normalized from 0 to 1. The service serializes actions per session. Limits include 12 simultaneous sessions, 12 minutes idle time, 45 minutes total, 30 session-start requests per minute, 90 actions per session per minute, and a 4 KiB JSON request body. Viewports range from 320 to 2560 pixels per side with a maximum area of 4,096,000 pixels.

## Sample data and artwork

The browser uses a virtual origin for each role. API reads and supported temporary actions resolve from synthetic fixtures in memory. The adapter discards each session when its browser context closes. The previews and renderer share the public examples in `fixtures/catalog.json` and `fixtures/activity.json`. Keep these limited to sample data. Angular copies the product WebPs to `/guest-media/`. The role-specific response templates stay on the server. Compiled assets can come from disk or an explicitly configured static origin. The only requests a configured origin receives are static file reads, without browser cookies, tokens or query parameters.

The sample product photographs are supplied by the CartJoin owner for demonstration. The store, seller and brand names are invented.
