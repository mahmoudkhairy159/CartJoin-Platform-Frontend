// Capture public walkthrough frames from the locally built demo bundles.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright');
const { prepareGuest, targets } = require('./guest-fixtures.cjs');

const root = path.resolve(__dirname, '../../public/guided-screens');
const args = process.argv.slice(2);
function option(name, fallback) {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args[i + 1];
}
const out = path.resolve(option('--out', root));
const only = option('--only', '');
if (args.some((arg, i) => (arg === '--only' || arg === '--out') && !args[i + 1])) throw Error('Missing option value');

// Explicit route-only states, checked against the current app route tables.
// Interaction-dependent frames remain in the manifest as skips.
const routes = {
  'tenant-dashboard.webp': '/dashboard',
  'tenant-screen-products.webp': '/products',
  'tenant-screen-categories.webp': '/categories',
  'tenant-screen-brands.webp': '/brands',
  'tenant-screen-inventory.webp': '/inventory/balances',
  'tenant-screen-orders.webp': '/orders',
};
const tenantScreens = {
  access: 'tenant-roles', attributes: 'attributes', audit: 'audit-logs', banners: 'banners',
  cms: 'cms/pages', commission: 'commissions', customers: 'users', dashboards: 'dashboard',
  'flash-sales': 'flash-sales', 'gift-cards': 'gift-cards', invoices: 'invoices',
  loyalty: 'loyalty/program', notifications: 'notifications/inbox', payments: 'payments',
  pricing: 'product-prices', products: 'products', promotions: 'promotions',
  refunds: 'refunds', reports: 'reports/revenue', returns: 'returns', reviews: 'reviews',
  search: 'search-query-log', seo: 'seo/redirects', settings: 'settings', settlements: 'settlements',
  'shipping-providers': 'shipping-providers', shipping: 'shipments', storefront: 'storefront/settings',
  support: 'support-tickets', 'tax-currency': 'taxes', team: 'tenant-admins',
  tenants: 'my-store', vendors: 'tenant-vendors', wallet: 'wallet/accounts', webhooks: 'webhooks',
  'reference-tags': 'reference-data',
};
const vendorScreens = {
  access: 'vendor-roles', brands: 'brands', categories: 'categories', commission: 'commissions',
  dashboards: 'dashboard', 'flash-sales': 'flash-sales', inventory: 'inventory',
  invoices: 'invoices', notifications: 'notifications/inbox', orders: 'orders',
  products: 'products', refunds: 'refunds', reports: 'reports/revenue', returns: 'returns',
  reviews: 'reviews', settings: 'store-configuration', settlements: 'settlements',
  shipping: 'shipping', 'tax-currency': 'taxes', team: 'vendor-staff',
  'vendor-profile': 'vendor-profile', vendors: 'workspace-terms',
};
const customerScreens = {
  access: 'account/profile', 'brand-filter': 'brands', cart: 'cart', checkout: 'checkout',
  cms: 'journal', dashboards: 'account', 'gift-cards': 'account/gift-cards',
  'help-centre': 'faqs', invoices: 'account/invoices/42', loyalty: 'account/loyalty',
  notifications: 'account/notifications', orders: 'account/orders', payments: 'account/payments',
  returns: 'account/returns', reviews: 'account/reviews', search: 'shop',
  shipping: 'track/CJ-DEMO-0041', storefront: '', support: 'account/support',
  tenants: 'branches', vendors: 'vendor', wallet: 'account/wallet', wishlist: 'account/wishlist',
  'flash-sales': 'flash',
};
for (const [name, route] of Object.entries(tenantScreens)) routes[`tenant-screen-${name}.webp`] = '/' + route;
for (const [name, route] of Object.entries(vendorScreens)) routes[`vendor-screen-${name}.webp`] = '/' + route;
for (const [name, route] of Object.entries(customerScreens)) {
  for (const suffix of ['', '-ar']) routes[`customer-screen-${name}${suffix}.webp`] = '/' + route;
}
Object.assign(routes, {
  'vendor-dashboard.webp': '/dashboard', 'tenant-products.webp': '/products',
  'tenant-returns.webp': '/returns', 'tenant-stock-levels.webp': '/inventory/balances',
  'tenant-stock-locations.webp': '/inventory/locations',
  'tenant-stock-movements.webp': '/inventory/movements',
  'tenant-stock-filters.webp': '/inventory/balances',
  'tenant-product-detail.webp': '/products/18', 'tenant-return-detail.webp': '/returns/12',
  'tenant-subscription-en.webp': '/subscription',
  'tenant-subscription-ar.webp': '/subscription',
  'tenant-subscription-paid-en.webp': '/subscription',
  'tenant-subscription-paid-ar.webp': '/subscription',
  'customer-account-overview.webp': '/account',
  'customer-invoice-detail.webp': '/account/invoices/42',
  'customer-guest-confirm-en.webp': '/checkout/confirm/42',
  'customer-guest-confirm-ar.webp': '/checkout/confirm/42',
  'guest-tracking-form-en.webp': '/track',
  'guest-tracking-form-ar.webp': '/track',
  'tenant-packing-en-confirmed.webp': '/fulfillment/orders/41',
  'tenant-packing-ar-confirmed.webp': '/fulfillment/orders/41',
  'tenant-packing-en-draft.webp': '/fulfillment/orders/42',
  'tenant-packing-ar-draft.webp': '/fulfillment/orders/42',
  'customer-screen-products.webp': '/product/beauty-electric-heater-1800w-mvr-1800bl',
  'customer-screen-products-ar.webp': '/product/beauty-electric-heater-1800w-mvr-1800bl',
  'customer-screen-vendor-detail.webp': '/vendor/noor-atelier',
  'customer-screen-vendor-detail-ar.webp': '/vendor/noor-atelier',
  'customer-screen-faq-answer.webp': '/faqs/1',
});
// Add language variants only when they represent the same route-only state.
for (const [image, route] of Object.entries(routes)) {
  if (image.startsWith('tenant-screen-') || image.startsWith('vendor-screen-')) {
    routes[image.replace(/\.webp$/, '-ar.webp')] ||= route;
  }
}

function manifest() {
  const entries = new Map();
  for (const file of fs.readdirSync(root).filter(f => f.endsWith('.json'))) {
    const guide = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    for (const step of guide.steps || []) {
      for (const field of ['image', 'imageAr']) {
        const image = step[field];
        if (!image || !/^(tenant|vendor|customer|checkout|guest|discovery)-/.test(image)) continue;
        const role = /^(tenant|vendor)-/.exec(image)?.[1] || 'user';
        const lang = field === 'imageAr' || /-ar\.webp$/.test(image) ? 'ar' : 'en';
        const size = guide.sizes?.[image];
        const entry = entries.get(image) || { image, role, lang, path: routes[image] || null,
          viewport: size || null, interactions: [], focusSelector: null, uses: [] };
        entry.viewport ||= size;
        entry.uses.push({ guide: file, title: step.title?.[lang] });
        entries.set(image, entry);
      }
    }
  }
  return [...entries.values()].sort((a, b) => a.image.localeCompare(b.image));
}

async function webpFromPng(page, png, width, height, quality) {
  const bytes = fs.readFileSync(png);
  return page.evaluate(async ({ base64, width, height, quality }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + base64;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/webp', quality / 100).split(',')[1];
  }, { base64: bytes.toString('base64'), width, height, quality });
}

let ffmpegAvailable = true;
async function convert(page, png, entry) {
  const sizes = [[entry.viewport.width, '', 82], [960, '-960w', 80], [480, '-480w', 78]];
  for (const [width, suffix, quality] of sizes) {
    const height = Math.round(entry.viewport.height * width / entry.viewport.width);
    const target = path.join(out, entry.image.replace(/\.webp$/, suffix + '.webp'));
    if (ffmpegAvailable) {
      const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', `scale=${width}:${height}:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(quality), target], { encoding: 'utf8' });
      if (!ff.error && ff.status === 0) continue;
      if (ff.error && !['ENOENT', 'EPERM'].includes(ff.error.code)) throw Error(`ffmpeg failed: ${ff.stderr || ff.error}`);
      if (!ff.error && ff.status !== 0) throw Error(`ffmpeg failed: ${ff.stderr}`);
      ffmpegAvailable = false;
    }
    const data = await webpFromPng(page, png, width, height, quality);
    fs.writeFileSync(target, Buffer.from(data, 'base64'));
  }
}

async function main() {
  const entries = manifest().filter(e => !only || only.split(',').some(prefix => e.image.startsWith(prefix)));
  fs.mkdirSync(out, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cartjoin-guided-'));
  let captured = 0, skipped = 0;
  const browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  try {
    for (const entry of entries) {
      if (!entry.path || !entry.viewport) {
        console.log(`SKIP ${entry.image}: ${!entry.path ? 'route and interaction state not verified' : 'viewport unknown'}`);
        skipped++; continue;
      }
      const context = await browser.newContext({ viewport: entry.viewport, deviceScaleFactor: 1,
        locale: entry.lang === 'ar' ? 'ar-EG' : 'en-GB', serviceWorkers: 'block',
        reducedMotion: 'reduce', colorScheme: 'light' });
      try {
        await prepareGuest(context, entry.role, entry.lang);
        const page = await context.newPage();
        const failedReads = [];
        page.on('response', response => {
          if (response.status() >= 400 && /\/api\//.test(response.url())) failedReads.push(`${response.status()} ${new URL(response.url()).pathname}`);
        });
        await page.goto(targets[entry.role] + entry.path + '?lang=' + entry.lang, { waitUntil: 'domcontentloaded' });
        await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(900);
        await page.locator('[class*="skeleton"]:visible').first().waitFor({ state: 'hidden', timeout: 4000 }).catch(() => {});
        const pathname = new URL(page.url()).pathname;
        if (pathname !== entry.path) throw Error(`redirected to ${pathname}, expected ${entry.path}`);
        const heading = page.locator('h1:visible, [role="heading"][aria-level="1"]:visible').first();
        if ((!await heading.count() || !(await heading.innerText()).trim()) && !(await page.title()).trim()) throw Error('no visible page heading or page title');
        const skeleton = page.locator('[class*="skeleton"]:visible').first();
        if (await skeleton.count()) throw Error(`visible skeleton after wait: ${(await skeleton.evaluate(el => el.outerHTML)).slice(0, 180)}${failedReads.length ? ' | API ' + failedReads.join(', ') : ''}`);
        const state = await page.locator('body').innerText();
        const errorText = state.match(/\b422\b|could not|can't find|not found|unavailable|Try again|Something went wrong|Failed to load|Loading\.\.\./i);
        if (failedReads.length || errorText || !state.trim()) throw Error(`page error or loading state${errorText ? ': ' + state.slice(Math.max(0, errorText.index - 45), errorText.index + 100).replace(/\s+/g, ' ') : ''}${failedReads.length ? ' | API ' + failedReads.join(', ') : ''}`);
        const png = path.join(tmp, entry.image + '.png');
        await page.screenshot({ path: png });
        await convert(page, png, entry);
        console.log(`CAPTURED ${entry.image} ${entry.path} ${entry.viewport.width}x${entry.viewport.height} | ${entry.uses.map(u => `${u.guide}: ${u.title}`).join(' ; ')}`);
        captured++;
      } catch (error) {
        console.log(`SKIP ${entry.image}: ${error.message}`);
        skipped++;
      } finally { await context.close(); }
    }
  } finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`TOTAL ${entries.length}: captured ${captured}, skipped ${skipped}`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
