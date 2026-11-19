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

test('foreign documents, scripts, media, other guards and unrelated endpoints stay blocked', async () => {
  const route = await fixtureRouter('tenant');
  const host = 'https://outside.example';
  for (const [path, type] of [
    ['/api/tenant/v1/auth/get-info', 'document'],
    ['/api/tenant/v1/auth/get-info', 'script'],
    ['/guest-media/tea-bowl.jpg', 'image'],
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
