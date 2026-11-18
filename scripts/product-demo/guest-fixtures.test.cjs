const assert = require('node:assert/strict');
const { test } = require('node:test');
const { prepareGuest, targets } = require('./guest-fixtures.cjs');

async function fixtureRouter(role) {
  let handler;
  await prepareGuest({
    addInitScript() {},
    route(_pattern, handle) { handler = handle; }
  }, role);
  return (url, resourceType = 'fetch') => handler({
    request: () => ({ url: () => url, method: () => 'GET', resourceType: () => resourceType }),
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
