// Run after bun run build, with Caddy on PATH or CADDY_BIN set to the executable.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { readFile, readdir } = require('node:fs/promises');
const { createServer } = require('node:http');
const { join, resolve } = require('node:path');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');

const root = resolve(__dirname, '../../dist/cartjoin-platform/browser');
const host = '127.0.0.1';

async function listen(server) {
  server.listen(0, host);
  await once(server, 'listening');
  return server.address().port;
}

test('compressed Platform pages cache only fingerprinted files and preserve proxied responses', async t => {
  const origin = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.end(req.url);
  });
  const upstream = await listen(origin);
  t.after(() => origin.close());
  const reservation = createServer();
  const port = await listen(reservation);
  const url = 'http://' + host + ':' + port;
  const site = (await readFile(join(__dirname, 'platform.Caddyfile'), 'utf8'))
    .replace(':8907 {', url + ' {')
    .replace(/127\.0\.0\.1:(8901|4315|3100)\b/g, host + ':' + upstream);
  assert.ok(site.includes(url) && !site.includes(':8907'));
  reservation.close();
  await once(reservation, 'close');

  // Run an isolated server without the admin endpoint or persisted configuration.
  const caddy = spawn(process.env.CADDY_BIN || 'caddy', ['run', '--config', '-', '--adapter', 'caddyfile'], {
    env: { ...process.env, CARTJOIN_PLATFORM_ROOT: root.replaceAll('\\', '/') },
    windowsHide: true,
  });
  let log = '';
  caddy.stderr.on('data', bytes => { log += bytes; });
  caddy.on('error', error => { log += error.message; });
  t.after(() => { caddy.kill(); });
  caddy.stdin.end('{\n admin off\n persist_config off\n}\n' + site);
  for (let i = 0; i < 100; i++) {
    try {
      const ready = await fetch(url + '/en', { method: 'HEAD' });
      assert.equal(ready.status, 200);
      break;
    } catch (error) {
      if (i === 99 || caddy.exitCode !== null || !caddy.pid) assert.fail(log || error.message);
      await delay(50);
    }
  }

  const immutable = 'public, max-age=31536000, immutable';
  const files = await readdir(root);
  const scripts = files.filter(file => /\.(js|css)$/.test(file));
  assert.ok(scripts.some(file => file.startsWith('main-')));
  assert.ok(scripts.some(file => file.startsWith('styles-')));
  assert.ok(scripts.some(file => file.startsWith('chunk-')));
  const fonts = (await readdir(join(root, 'media'))).filter(file => file.endsWith('.woff2'));
  assert.ok(fonts.length);
  for (const file of [...scripts, ...fonts.map(file => 'media/' + file)]) {
    const response = await fetch(url + '/' + file, { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(response.status, 200, file);
    assert.equal(response.headers.get('cache-control'), immutable, file);
    const original = await readFile(join(root, file));
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), original, file);
    if (scripts.includes(file) && original.length > 512) {
      assert.equal(response.headers.get('content-encoding'), 'gzip', file);
    }
  }

  const compressed = await fetch(url + '/en', { method: 'HEAD', headers: { 'Accept-Encoding': 'zstd' } });
  assert.equal(compressed.headers.get('content-encoding'), 'zstd');
  for (const lang of ['en', 'ar']) {
    const alias = await fetch(url + '/docs/' + lang + '/?source=test', { redirect: 'manual' });
    assert.equal(alias.status, 301);
    assert.equal(alias.headers.get('location'), '/docs/' + lang + '?source=test');
    for (const path of ['/' + lang, '/' + lang + '/features', '/docs/' + lang]) {
      const response = await fetch(url + path, { headers: { 'Accept-Encoding': 'gzip' } });
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get('content-encoding'), 'gzip', path);
      assert.notEqual(response.headers.get('cache-control'), immutable, path);
      assert.match(await response.text(), new RegExp('lang="' + lang + '"'));
    }
    const clip = '/tour-media/' + lang + '/f-user-cart';
    const video = await fetch(url + clip + '.mp4', { headers: { Range: 'bytes=0-63' } });
    assert.equal(video.status, 206);
    assert.equal((await video.arrayBuffer()).byteLength, 64);
    const captions = await fetch(url + clip + '.vtt');
    assert.match(captions.headers.get('content-type'), /^text\/vtt/);
    assert.match(await captions.text(), /^WEBVTT/);
    const missing = await fetch(url + '/' + lang + '/missing');
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), lang === 'ar' ? /الصفحة/ : /Page not found/);
  }
  for (const path of ['/guided-screens/inventory.json', '/cartjoin-mark.svg', '/tour-screens/user-shop-native-en.webp']) {
    const response = await fetch(url + path, { method: 'HEAD' });
    assert.equal(response.status, 200, path);
    assert.notEqual(response.headers.get('cache-control'), immutable, path);
  }
  const missing = await fetch(url + '/chunk-00000000.js');
  assert.equal(missing.status, 404);
  assert.notEqual(missing.headers.get('cache-control'), immutable);
  for (const path of ['/api/example', '/product-demo/example', '/docs/en/start', '/docs/_next/example.js']) {
    const response = await fetch(url + path);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(await response.text(), path);
  }
});
