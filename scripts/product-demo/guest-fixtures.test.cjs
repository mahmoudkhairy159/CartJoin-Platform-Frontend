const assert = require('node:assert/strict');
const { test } = require('node:test');
const { prepareGuest, targets } = require('./guest-fixtures.cjs');

async function fixtureRouter(role) {
  let handler;
  await prepareGuest({
    addInitScript() {},
    route(_pattern, handle) { handler = handle; }
  }, role);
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
  assert.equal(quotes[0].payable_unit_amount, '225.00');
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
