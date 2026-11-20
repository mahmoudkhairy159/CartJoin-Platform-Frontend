# Product demo renderer

The platform opens the actual CartJoin tenant dashboard, vendor dashboard or storefront in an isolated Chromium context for each visitor. The platform viewer displays its native-resolution frames and forwards clicks, typing, scrolling and keyboard input. Sample orders, products and accounts support the tour in English and Arabic.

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

With Chromium and the merchant bundle available, run `bun run test:tour` to check the catalog’s shared action styling and import link in English and Arabic.

## Visitor requests

| Method and path | Body | Result |
| --- | --- | --- |
| `POST /product-demo/sessions` | `role` of `tenant`, `vendor` or `user`, `lang` of `en` or `ar`, optional `view`, optional integer `width` and `height` | `201` with the first frame and an opaque session ID |
| `POST /product-demo/sessions/:id/action` | One action such as `{"type":"click","x":0.4,"y":0.5}` or `{"type":"resize","width":1440,"height":900}` | Updated frame from the same open page |
| `DELETE /product-demo/sessions/:id` | Empty | Closes the context and discards its state |

An optional starting view opens the corresponding page in the compiled app. The merchant workspace accepts `catalog` and `orders`, the storefront accepts `shop` and `gift-cards`, and the vendor workspace accepts `settlements`. Omitting `view` opens the role's home as usual. The same view names work with the `view` action. The gift-card demo illustrates card history and the purchase form using sample data. It cannot issue redeemable codes or send payments.

Frames include PNG image data, native viewport dimensions, the current path and a list of visible controls that keyboard users can activate. Pointer coordinates are normalized from 0 to 1. The service serializes actions per session. Limits include 12 simultaneous sessions, 12 minutes idle time, 45 minutes total, 30 session-start requests per minute, 90 actions per session per minute, and a 4 KiB JSON request body. Viewports range from 320 to 2560 pixels per side with a maximum area of 4,096,000 pixels.

## Sample data and artwork

The browser uses a virtual origin for each role. API reads and supported temporary actions resolve from private synthetic fixtures in memory. The adapter discards each session when its browser context closes. The JSON files in `fixtures` contain response shapes with type placeholders. Compiled assets can come from disk or an explicitly configured static origin. The only requests a configured origin receives are static file reads, without browser cookies, tokens or query parameters.

The sample product photograph is *Tea Bowl*, Japan, c. 1600, glazed stoneware (Karatsu ware), accession 1983.158. Gift of Iwao and Takako Setsu in honor of Dr. and Mrs. Sherman E. Lee. The Cleveland Museum of Art releases the image under CC0. [Museum collection](https://www.clevelandart.org/art/1983.158) · [Open-access record](https://openaccess-api.clevelandart.org/api/artworks/151303)

The linen photograph is *Napkin*, Dresden, 1867, linen damask, accession 1921.1146, gift of Mrs. Roger Conant Hatch. The Cleveland Museum of Art releases the image under CC0. [Museum collection](https://www.clevelandart.org/art/1921.1146)

The wooden spoon photograph is *Spoon*, Egypt, ca. 1200–1080 BCE, accession 22.1.676, Rogers Fund and Edward S. Harkness Gift, 1922. The Metropolitan Museum of Art makes this public-domain image available through its Open Access program. [Museum collection](https://www.metmuseum.org/art/collection/search/568374)
