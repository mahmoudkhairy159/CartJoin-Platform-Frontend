const assert = require('node:assert/strict');
const { test } = require('node:test');
const { prepareGuest, targets } = require('./guest-fixtures.cjs');
const { model } = require('./fixtures/model.cjs');
const catalog = require('./fixtures/catalog.json');
const { copyFile, mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');

test('the demo skips an unbuilt checkout when a sibling storefront build is available', async (t) => {
  for (const key of ['PRODUCT_DEMO_USER_BUNDLE', 'PRODUCT_DEMO_USER_ORIGIN']) {
    const previous = process.env[key];
    delete process.env[key];
    if (previous !== undefined) t.after(() => { process.env[key] = previous; });
  }
  const workspace = await mkdtemp(path.join(tmpdir(), 'cartjoin-demo-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const script = path.join(workspace, 'platform/scripts/product-demo/bundles.cjs');
  await mkdir(path.dirname(script), { recursive: true });
  await copyFile(require.resolve('./bundles.cjs'), script);
  for (const name of ['CartJoin-Customer-Frontend', 'CartJoin-Storefront-Frontend']) {
    const repo = path.join(workspace, name);
    await mkdir(repo);
    await writeFile(path.join(repo, 'angular.json'), JSON.stringify({ projects: { shop: {} } }));
  }
  const built = path.join(workspace, 'CartJoin-Storefront-Frontend/dist/shop/browser');
  await mkdir(built, { recursive: true });
  await writeFile(path.join(built, 'index.html'), 'storefront fixture');
  const { serveBundle } = require(script);
  const response = await serveBundle({
    request: () => ({ method: () => 'GET', resourceType: () => 'document' }),
    fulfill: result => result,
  }, 'user', new URL(targets.user));
  assert.equal(response.body.toString(), 'storefront fixture');
});

async function fixtureRouter(role, lang = 'en') {
  let handler;
  await prepareGuest({
    addInitScript() {},
    route(_pattern, handle) { handler = handle; }
  }, role, lang);
  return (url, resourceType = 'fetch', options = {}) => handler({
    request: () => ({
      url: () => url,
      method: () => options.method ?? 'GET',
      headers: () => options.headers ?? {},
      postDataJSON: () => options.body,
      resourceType: () => resourceType
    }),
    abort: reason => ({ blocked: reason }),
    fulfill: response => response
  });
}

test('the preview and live catalog share localized products, inventory and photos', async () => {
  const route = await fixtureRouter('user');
  for (const lang of ['en', 'ar']) {
    const { products, balances } = model(lang);
    assert.equal(products.length, catalog.length);
    for (const item of catalog) {
      const product = products.find((p) => p.id === item.id);
      assert.equal(product.name, item[lang]);
      assert.equal(product.sku, item.sku);
      assert.equal(product.price, item.price.toFixed(2));
      assert.equal(product.variants[0].quantity_available, item.stock);
      assert.equal(balances.find((b) => b.product_id === item.id).available, item.stock);
      assert.equal(product.image_url, item.image);
    }
  }
  for (const { image } of catalog) {
    const response = await route(targets.user + image, 'image');
    assert.equal(response.contentType, 'image/webp');
    assert.equal(response.path, require.resolve('./fixtures/' + path.basename(image)));
  }
});

for (const role of ['tenant', 'vendor', 'user']) {
  test(`${role} bundles get the same session fixtures from relative and compiled API addresses`, async () => {
    const route = await fixtureRouter(role);
    const path = `/api/${role}/v1/${role === 'user' ? 'me/get' : 'auth/get-info'}`;
    const local = await route(targets[role] + path);
    assert.equal(local.status, 200);
    assert.ok(JSON.parse(local.body).data.id);
    for (const type of ['fetch', 'xhr']) {
      const absolute = await route('http://localhost:8000' + path, type);
      assert.equal(absolute.status, 200);
      assert.equal(absolute.body, local.body);
      assert.equal(absolute.headers['access-control-allow-origin'], targets[role]);
    }
  });
}

test('a merchant on an active plan gets plan access and a complete setup checklist', async () => {
  const route = await fixtureRouter('tenant');
  const read = async (path) => {
    const local = await route(targets.tenant + '/api/tenant/v1/' + path);
    const absolute = await route('http://localhost:8000/api/tenant/v1/' + path);
    assert.equal(local.status, 200);
    assert.equal(absolute.status, 200);
    assert.equal(absolute.body, local.body);
    return JSON.parse(local.body).data;
  };
  const access = await read('feature-access');
  assert.ok(access.actions.some(({ key }) => key === 'tenant.catalog.create'));
  assert.ok(access.actions.every(({ available }) => available === true));
  const setup = await read('onboarding');
  assert.equal(setup.ready, true);
  assert.ok(Object.values(setup.steps).every(Boolean));

  const billing = await read('subscription');
  assert.equal(billing.subscription.plan.name, 'Marketplace');
  assert.equal(billing.subscription.plan.price, '1499.00');
  assert.equal(billing.subscription.status_label, 'Active');
  assert.equal(billing.service_access.state, 'active');
  assert.equal(billing.new_sales_allowed, true);
  assert.equal(billing.legacy_access, false);
  assert.deepEqual(
    [billing.usage.products, billing.usage.staff, billing.usage.vendors],
    [access.quotas.products.used, access.quotas.staff.used, access.quotas.vendors.used]
  );
  assert.ok(Date.parse(billing.subscription.period_ends_at) > Date.parse(billing.subscription.period_starts_at));
  const offers = await read('subscription/plans?page=1&per_page=20');
  assert.ok(offers.items.some(({ id }) => id === billing.subscription.plan.id));
  const bills = await read('subscription/invoices');
  assert.equal(bills.items.length, 1);
  assert.equal(bills.items[0].total, billing.subscription.plan.price);
  assert.equal(bills.items[0].failure_code, null);
  assert.ok(bills.items[0].paid_at);
  const receipt = await route(targets.tenant + '/api/tenant/v1/subscription/invoices/1/receipt');
  assert.match(receipt.contentType, /^text\/csv/);
  assert.match(receipt.body, new RegExp('\\n' + bills.items[0].number + ',EGP,'));
});

for (const role of ['tenant', 'vendor']) {
  test(`${role} fulfilment records agree with the sample orders`, async () => {
    const route = await fixtureRouter(role);
    const api = targets[role] + `/api/${role}/v1/`;
    const read = async (path) => JSON.parse((await route(api + path)).body).data;
    const order = await read('orders/41');
    const record = await read('shipping/orders/41/packing');
    assert.equal(record.order_number, order.order_number);
    assert.deepEqual(record.items.map(({ id, sku, quantity }) => [id, sku, quantity]),
      order.items.map(({ id, sku, quantity }) => [id, sku, quantity]));
    assert.equal(record.order_ready, true);
    assert.equal(record.status, 2);
    assert.match(record.content_fingerprint, /^[a-f0-9]{64}$/);
    assert.deepEqual(record.allocations, [{ shipment_id: record.parcels[0].id, order_item_id: order.items[0].id, quantity: 1 }]);
    assert.equal(record.physical_progress.dispatched_quantity, record.physical_progress.required_quantity);
    assert.deepEqual(await read('shipping/orders/41/packing/events?before_id=1'), { items: [], next_before_id: null });

    const pending = await read('shipping/orders/42/packing');
    assert.equal(pending.order_blocked_code, 'order_state');
    assert.deepEqual(pending.parcels, []);
    assert.equal((await route(api + 'shipping/orders/999/packing')).status, 404);
  });
}

test('route-only guide reads use the current heater and order samples', async () => {
  const tenant = await fixtureRouter('tenant');
  const vendor = await fixtureRouter('vendor');
  const user = await fixtureRouter('user');
  const read = async (route, role, resource) => {
    const response = await route(targets[role] + `/api/${role}/v1/${resource}`);
    assert.equal(response.status, 200, resource);
    return JSON.parse(response.body).data;
  };
  const settlement = (await read(tenant, 'tenant', 'settlements')).items[0];
  assert.equal(settlement.gross_amount, '40676.00');
  assert.equal(settlement.net_amount, '36608.40');
  assert.deepEqual((await read(tenant, 'tenant', 'tenant-roles')).items, []);
  assert.deepEqual((await read(vendor, 'vendor', 'vendor-roles')).items, []);
  assert.equal((await read(user, 'user', 'storefront/stock-watches/118')).watching, false);
  const progress = await read(user, 'user', 'shipments/orders/42/progress');
  assert.equal(progress.required_quantity, 1);
  assert.deepEqual(progress.parcels, []);
});

for (const [lang, question, answer] of [
  ['en', ' ORDER ', 'collection desk'],
  ['ar', 'طلبي', 'الاستلام']
]) {
  test(`shopper FAQ search keeps matching questions and answers within the selected category (${lang})`, async () => {
    const route = await fixtureRouter('user', lang);
    const search = async (term, category = '1', page = '1') => {
      const query = new URLSearchParams({ search: term, category_id: category, page, per_page: '1' });
      const response = await route(targets.user + '/api/user/v1/faqs?' + query);
      assert.equal(response.status, 200);
      return JSON.parse(response.body).data;
    };
    for (const term of [question, answer]) {
      const result = await search(term);
      assert.deepEqual(result.items.map(item => item.id), [1]);
      assert.equal(result.pagination.total, 1);
    }
    assert.deepEqual((await search(question, '2')).items, []);
    assert.deepEqual((await search('unrelated')).items, []);
    const secondPage = await search(question, '1', '2');
    assert.deepEqual(secondPage.items, []);
    assert.equal(secondPage.pagination.total, 1);
  });
}

test('the shopper confirmation reads a paid invoice for the sample order', async () => {
  const route = await fixtureRouter('user');
  const api = targets.user + '/api/user/v1/';
  const read = async (path) => JSON.parse((await route(api + path)).body).data;
  const invoice = await read('invoices/42');
  assert.equal(invoice.status, 3);
  assert.equal(invoice.orders[0].order_number, 'CJ-DEMO-0042');
  assert.equal(invoice.grand_total, invoice.orders[0].grand_total);
  assert.equal((await read('invoices/42/payment-action')).state, 'paid');
  assert.equal((await route(api + 'invoices/999/payment-action')).status, 422);
});

test('the invoice tour shows an empty change history for the matching sample order only', async () => {
  const route = await fixtureRouter('user');
  const url = (invoice, order) =>
    targets.user + '/api/user/v1/invoices/' + invoice + '/orders/' + order + '/change-requests?page=1';
  const response = await route(url(42, 42));
  assert.equal(response.status, 200);
  const page = JSON.parse(response.body).data;
  assert.deepEqual(page.items, []);
  assert.deepEqual(page.eligible_items, []);
  assert.equal(page.pagination.total, 0);
  assert.equal((await route(url(42, 43))).status, 404);
  assert.equal((await route(url(999, 42))).status, 404);
  assert.equal((await route(url(42, 42), 'fetch', { method: 'POST' })).status, 422);
});

test('foreign documents, scripts, media, other guards and unrelated endpoints stay blocked', async () => {
  const route = await fixtureRouter('tenant');
  const host = 'https://outside.example';
  for (const [path, type] of [
    ['/api/tenant/v1/auth/get-info', 'document'],
    ['/api/tenant/v1/auth/get-info', 'script'],
    ['/guest-media/electric-heater.webp', 'image'],
    ['/api/vendor/v1/auth/get-info', 'fetch'],
    ['/api/admin/v1/auth/get-info', 'xhr'],
    ['/session', 'fetch']
  ]) {
    assert.deepEqual(await route(host + path, type), { blocked: 'blockedbyclient' });
  }
});

test('buyer display and cart fixtures apply the same quantity-qualified price', async () => {
  const route = await fixtureRouter('user');
  const api = targets.user + '/api/user/v1';
  const headers = { authorization: 'Bearer fixture' };
  const single = api + '/products/118/price-quote?mode=display';
  const guest = JSON.parse((await route(single + '&quantity=6')).body).data;
  const one = JSON.parse((await route(single + '&quantity=1', 'fetch', { headers })).body).data;
  assert.equal(guest.payable_unit_amount, one.payable_unit_amount);

  const batch = await route(api + '/price-quotes/display', 'fetch', {
    method: 'POST', headers, body: { variant_ids: [118, 123456], quantity: 6 }
  });
  const { quotes } = JSON.parse(batch.body).data;
  assert.equal(quotes.length, 1);
  assert.equal(quotes[0].payable_unit_amount, '3000.00');
  assert.notEqual(quotes[0].payable_unit_amount, guest.payable_unit_amount);

  const cart = await route(api + '/cart/items/118', 'fetch', {
    method: 'PUT', headers, body: { quantity: 6 }
  });
  const basket = JSON.parse(cart.body).data;
  assert.equal(basket.items[0].unit_price, quotes[0].payable_unit_amount);
  const shipping = await route(api + '/cart/shipping-estimate', 'fetch', {
    method: 'POST', headers, body: {}
  });
  const checkoutQuote = JSON.parse(shipping.body).data[0].quote;
  assert.equal(checkoutQuote.grand_total, basket.grand_total);
  assert.match(checkoutQuote.revision, /^[a-f0-9]{64}$/);
});

test('CMS demo returns localized page content and a typed nested menu like the live API', async () => {
  const route = await fixtureRouter('user');
  const api = targets.user + '/api/user/v1/cms';
  const headers = { 'accept-language': 'ar' };
  const data = async (path) => JSON.parse((await route(api + path, 'fetch', { headers })).body).data;

  const page = await data('/pages/an-almatjar');
  assert.equal(page.content_locale, 'ar');
  assert.equal(page.localized_paths.en, '/page/about-the-studio');
  assert.match(page.content, /متجر سِدر/);
  assert.equal(page.body, undefined);
  assert.match(page.blocks[0].rendered_html, /<strong>/);

  const header = await data('/navigation-menus/header');
  assert.equal(header.tree[0].href, null);
  const nested = header.tree[0].children[0];
  assert.equal(nested.href, page.localized_paths.ar);
  assert.equal(nested.url, null);
  assert.equal(nested.parent_id, header.tree[0].id);

  assert.equal((await data('/content-blocks?placement=journal'))[0].key, 'journal_studio_notes');
  assert.deepEqual(await data('/content-blocks?placement=unassigned'), []);
});

test('a demo campaign can be scheduled and cancelled, and inbox dismissal survives refresh', async () => {
  const route = await fixtureRouter('tenant');
  const api = targets.tenant + '/api/tenant/v1';
  const headers = { authorization: 'Bearer fixture' };
  const call = async (path, method = 'GET', body) => {
    const response = await route(api + path, 'fetch', { method, body, headers });
    assert.equal(response.status, 200);
    return JSON.parse(response.body).data;
  };
  const input = {
    purpose: 'offers', audience_mode: 'all', user_type: 1, channels: ['email'],
    translations: { en: { title: 'Offer', message: 'Today' }, ar: { title: 'عرض', message: 'اليوم' } }
  };
  const campaign = await call('/notification-campaigns', 'POST', input);
  assert.deepEqual(campaign.channel_availability, { email: true });
  assert.equal(campaign.schedule_timezone, 'Africa/Cairo');
  assert.equal(campaign.status, 'draft');
  assert.equal((await call('/notification-campaigns/' + campaign.id + '/schedule', 'POST', { scheduled_at: '2099-01-01T12:00:00Z' })).status, 'scheduled');
  assert.equal((await call('/notification-campaigns/' + campaign.id + '/cancel', 'POST', {})).status, 'cancelled');

  await call('/notification-campaigns/test', 'POST', input);
  const inbox = await call('/notifications');
  assert.ok((inbox.items ?? inbox.data).some(({ id }) => id === 3));
  const read = await call('/notifications/3/mark-as-read', 'POST', {});
  assert.equal(read.unread_count, inbox.unread_count - 1);
  await call('/notifications/3/dismiss', 'POST', {});
  const refreshed = await call('/notifications');
  assert.ok(!(refreshed.items ?? refreshed.data).some(({ id }) => id === 3));
});
