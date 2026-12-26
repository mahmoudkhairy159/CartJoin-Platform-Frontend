const { readFile, realpath, stat } = require('node:fs/promises');
const path = require('node:path');

const repositories = {
  tenant: ['CartJoin-Tenant-Dashboard-Frontend', 'Angular-Multitenancy-Ecommerce-Tenant-Dashboard-Frontend'],
  vendor: ['CartJoin-Vendor-Dashboard-Frontend', 'Angular-Multitenancy-Ecommerce-Vendor-Dashboard-Frontend'],
  user: ['CartJoin-Customer-Frontend', 'CartJoin-Storefront-Frontend', 'Angular-Multitenancy-Ecommerce-Storefront-Frontend']
};
const targets = Object.freeze(
  Object.fromEntries(
    Object.keys(repositories).map((role) => [role, 'https://' + role + '.cartjoin-demo.invalid'])
  )
);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon'
};
const roots = new Map();
const maxAsset = 16 * 1024 * 1024;

function bundleOrigin(role) {
  const value = process.env['PRODUCT_DEMO_' + role.toUpperCase() + '_ORIGIN'];
  if (!value) return;
  const url = new URL(value);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.hash ||
    url.search
  ) {
    throw new Error('Bundle origin must be an HTTP(S) origin without a path or credentials');
  }
  return url.origin;
}

async function bundleRoot(role) {
  if (roots.has(role)) return roots.get(role);
  const override = process.env['PRODUCT_DEMO_' + role.toUpperCase() + '_BUNDLE'];
  let dir = override;
  if (!dir) {
    for (const name of repositories[role]) {
      const repo = path.resolve(__dirname, '../../..', name);
      try {
        const config = JSON.parse(await readFile(path.join(repo, 'angular.json'), 'utf8'));
        const [project] = Object.keys(config.projects);
        const build = path.join(repo, 'dist', project, 'browser');
        if (!(await stat(path.join(build, 'index.html'))).isFile()) continue;
        dir = build;
        break;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
    if (!dir) throw new Error('Missing Angular build for ' + role);
  }
  const root = await realpath(dir);
  roots.set(role, root);
  return root;
}

async function asset(role, pathname, contentType) {
  const upstream = bundleOrigin(role);
  if (upstream) {
    // A configured static origin serves the bundle. No visitor path, query, cookies or headers reach it.
    const response = await fetch(upstream + '/' + pathname, {
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok || Number(response.headers.get('content-length')) > maxAsset)
      throw new Error('Unavailable bundle asset');
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > maxAsset) throw new Error('Oversized bundle asset');
      chunks.push(chunk);
    }
    return { body: Buffer.concat(chunks), contentType };
  }
  const root = await bundleRoot(role);
  const file = await realpath(path.join(root, pathname));
  const relative = path.relative(root, file);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative))
    throw new Error('Invalid bundle asset');
  if ((await stat(file)).size > maxAsset) throw new Error('Oversized bundle asset');
  return { body: await readFile(file), contentType };
}

async function serveBundle(route, role, url) {
  const req = route.request();
  if (!['HEAD', 'GET'].includes(req.method())) return route.abort('blockedbyclient');
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname).slice(1);
  } catch {
    return route.abort('blockedbyclient');
  }
  const isDocument = req.resourceType() === 'document';
  if (isDocument) pathname = 'index.html';
  const ext = path.posix.extname(pathname).toLowerCase();
  // Only compiled bundle assets can be looked up on the configured origin.
  const nestedAsset = /^(assets|media|i18n|fonts|images|icons)\//.test(pathname);
  if (
    !Object.hasOwn(mime, ext) ||
    (!isDocument && ext === '.html') ||
    (pathname.includes('/') && !nestedAsset) ||
    !pathname.split('/').every((part) => /^[a-z0-9][a-z0-9_.@ -]*$/i.test(part))
  )
    return route.abort('blockedbyclient');
  try {
    const response = await asset(role, pathname, mime[ext]);
    if (role === 'user' && /^i18n\/(en|ar)\.json$/.test(pathname)) {
      const messages = JSON.parse(response.body);
      // The storefront translation pipe receives no count on the bag screen.
      if (typeof messages.cart?.secure === 'string' && messages.cart.secure.includes('{{count}}')) {
        messages.cart.secure = pathname === 'i18n/ar.json' ? 'إتمام الشراء داخل المتجر' : 'Checkout in this store';
        response.body = JSON.stringify(messages);
      }
    }
    return await route.fulfill(response);
  } catch {
    return route.fulfill({
      status: 404,
      contentType: 'text/plain',
      body: 'Demo bundle asset unavailable'
    });
  }
}
module.exports = { targets, serveBundle };
