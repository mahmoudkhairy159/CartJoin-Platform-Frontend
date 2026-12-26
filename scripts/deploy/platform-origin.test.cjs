const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { createServer } = require('node:net');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { test } = require('node:test');
const { startBridge } = require('../product-demo/server.cjs');
const { platformOrigin } = require('./platform-origin.cjs');

const root = resolve(__dirname, '../..');
const publicOrigin = 'https://platform.cartjoin.com';

test('the supplied demo service accepts the documented Platform origin and rejects unrelated origins', async t => {
  const unit = await readFile(join(__dirname, 'cartjoin-product-demo.service'), 'utf8');
  const origins = unit.match(/^Environment=PRODUCT_DEMO_PUBLIC_ORIGINS=(.+)$/m)[1];
  const socket = createServer();
  await new Promise((resolve, reject) => socket.on('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  const previous = process.env;
  t.after(() => { process.env = previous; });
  process.env = { ...previous, PRODUCT_DEMO_PUBLIC_ORIGINS: origins };
  process.env.PRODUCT_DEMO_PORT = String(port);
  const bridge = await startBridge();
  t.after(() => new Promise(resolve => bridge.close(resolve)));

  // Stop at payload validation. No browser, account, or remote bundle is needed.
  const request = origin => fetch('http://127.0.0.1:' + port + '/product-demo/sessions', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: '{}',
  });
  const accepted = await request(publicOrigin);
  assert.equal(accepted.status, 400);
  assert.equal((await accepted.json()).error, 'Unknown workspace');
  assert.equal((await request(publicOrigin + '.example.test')).status, 403);
});

test('the release checker accepts an explicit origin and rejects non-origin inputs', () => {
  assert.equal(platformOrigin('https://preview.example.test:9443/'), 'https://preview.example.test:9443');
  for (const value of ['ftp://example.test', 'https://example.test/path', 'https://example.test?x=1']) {
    assert.throws(() => platformOrigin(value), /PLATFORM_PUBLIC_ORIGIN/);
  }
});

test('release pages use the public origin by default and respect a configured origin', async t => {
  const output = await mkdtemp(join(tmpdir(), 'cartjoin-platform-origin-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  for (const configured of ['', 'https://preview.example.test:9443/']) {
    const expected = configured ? new URL(configured).origin : publicOrigin;
    const env = { ...process.env, PLATFORM_PUBLIC_ORIGIN: configured };
    env.PLATFORM_PUBLIC_ORIGIN = execFileSync(process.execPath, ['scripts/deploy/platform-origin.cjs'], {
      cwd: root, env, encoding: 'utf8',
    }).trim();
    assert.equal(env.PLATFORM_PUBLIC_ORIGIN, expected);
    await writeFile(join(output, 'index.html'), '<html><head><title>Fixture</title></head><body><app-root></app-root></body></html>');
    execFileSync(process.execPath, ['scripts/render-public-pages.mjs', output], { cwd: root, env });
    for (const lang of ['en', 'ar']) {
      const html = await readFile(join(output, lang, 'index.html'), 'utf8');
      assert.ok(html.includes('<link rel="canonical" href="' + expected + '/' + lang + '">'));
      assert.ok(html.includes('<meta property="og:url" content="' + expected + '/' + lang + '">'));
      assert.ok((await readFile(join(output, 'sitemap.xml'), 'utf8')).includes('<loc>' + expected + '/' + lang + '</loc>'));
    }
    assert.ok((await readFile(join(output, 'robots.txt'), 'utf8')).includes('Sitemap: ' + expected + '/sitemap.xml'));
  }
});
