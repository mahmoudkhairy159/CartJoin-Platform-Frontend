const http = require('node:http');
const { existsSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { chromium } = require('playwright');
const { prepareGuest, targets } = require('./guest-fixtures.cjs');
const views = require('./views.json');

const sessions = new Map();
const roles = new Set(['tenant', 'vendor', 'user']);
const idleLimit = 12 * 60 * 1000;
const maxLife = 45 * 60 * 1000;
const prefix = '/product-demo';
const editableSelector = [
  'textarea:not(:read-only):enabled',
  'input:is(:not([type]),[type=text],[type=search],[type=email],[type=tel],[type=url],[type=number]):not(:read-only):enabled',
  '[contenteditable=true]', '[contenteditable=""]', '[contenteditable=plaintext-only]'
].join(',');
let browserPromise;
let opening = 0;
function browser() {
  const channel =
    process.env.PRODUCT_DEMO_BROWSER_CHANNEL ||
    (existsSync(chromium.executablePath()) ? undefined : 'chrome');
  if (!browserPromise)
    browserPromise = chromium
      .launch({
        channel,
        headless: true,
        args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND']
      })
      .then((instance) => {
        instance.on('disconnected', () => {
          browserPromise = undefined;
          for (const id of sessions.keys()) void closeSession(id);
        });
        return instance;
      })
      .catch((error) => {
        browserPromise = undefined;
        throw error;
      });
  return browserPromise;
}
function accountHome(role, lang) {
  const route = role === 'user' ? '/' : '/dashboard';
  return targets[role] + route + '?lang=' + lang;
}
function destination(role, view) {
  if (typeof view !== 'string' || !Object.hasOwn(views, view) || views[view].role !== role)
    fail('Unknown workspace destination');
  return views[view];
}
async function closeSession(id) {
  const s = sessions.get(id);
  if (s) {
    sessions.delete(id);
    await s.context.close().catch(() => {});
  }
}
function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
async function readJson(req) {
  if ((req.headers['content-type'] || '').split(';')[0].trim() !== 'application/json')
    fail('JSON required', 415);
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) fail('Request is too large', 413);
    chunks.push(chunk);
  }
  let input;
  try {
    input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    fail('Invalid JSON');
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Expected a JSON object');
  return input;
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function viewportFor(input, defaults = false) {
  const width = defaults && input.width === undefined ? 1200 : input.width;
  const height = defaults && input.height === undefined ? 760 : input.height;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 320 ||
    height < 320 ||
    width > 2560 ||
    height > 2560 ||
    width * height > 4096000
  )
    fail('Unsupported viewport dimensions');
  return { width, height };
}
function pointFor(page, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1)
    fail('Invalid screen position');
  const { width, height } = page.viewportSize();
  return { x: clamp(x * width, 0, width - 1), y: clamp(y * height, 0, height - 1) };
}
// The compact dashboard places its toolbar in normal flow below the reserved desktop header space.
async function alignDashboardStart(page, role, startingPath = '/dashboard') {
  if (role === 'user' || page.viewportSize().width >= 1200 || new URL(page.url()).pathname !== startingPath) return;
  await page.evaluate(() => {
    const header = document.querySelector('app-header .header-area');
    if (!header || window.scrollY || getComputedStyle(header).position === 'fixed') return;
    const offset = header.getBoundingClientRect().top;
    if (offset > 0) window.scrollBy({ top: offset, behavior: 'instant' });
  });
}
async function frame(s) {
  const page = s.page;
  await page.waitForTimeout(90);
  await page.waitForLoadState('networkidle', { timeout: 1000 }).catch(() => {});
  const current = new URL(page.url());
  if (current.origin !== targets[s.role] || /^\/(?:auth|login)(?:\/|$)/.test(current.pathname)) {
    await page.goto(accountHome(s.role, s.lang), { waitUntil: 'domcontentloaded', timeout: 9000 });
    await page.waitForLoadState('networkidle', { timeout: 1600 }).catch(() => {});
    if (/\/(?:auth\/login|login)(?:[/?#]|$)/.test(page.url()))
      fail('The sample workspace is starting up', 503);
  }
  const data = await page.evaluate(({ showOptions, editableSelector }) => {
    document
      .querySelectorAll('[data-cj-action]')
      .forEach((el) => el.removeAttribute('data-cj-action'));
    const list = [];
    const seen = new Set();
    const candidates = document.querySelectorAll(
      'a[href],button,[role=button],[role=menuitem],[role=tab],[role=option],input:not([type=hidden]):not([type=password]),textarea,select,summary,[tabindex="0"]:not(tr):not([role=row]),[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only]'
    );
    function fieldName(el) {
      const labelledBy = el.getAttribute('aria-labelledby')?.split(/\s+/)
        .map(id => document.getElementById(id)?.textContent?.trim()).filter(Boolean).join(' ');
      const label = el.labels?.[0]?.cloneNode(true);
      label?.querySelectorAll('select,input,textarea,button,[aria-hidden="true"]').forEach(node => node.remove());
      return labelledBy || el.getAttribute('aria-label') || label?.textContent?.trim() ||
        el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('name') || '';
    }
    for (const el of candidates) {
      if (el.matches(':disabled,[aria-disabled=true]') || el.closest('[hidden],[inert]')) continue;
      const r = el.getBoundingClientRect();
      if (
        r.width < 2 ||
        r.height < 2 ||
        r.bottom <= 0 ||
        r.top >= innerHeight ||
        r.right <= 0 ||
        r.left >= innerWidth ||
        getComputedStyle(el).visibility === 'hidden'
      )
        continue;
      const x = Math.min(innerWidth - 1, Math.max(1, r.left + r.width / 2)),
        y = Math.min(innerHeight - 1, Math.max(1, r.top + r.height / 2));
      const top = document.elementFromPoint(x, y);
      if (top && !el.contains(top) && !top.contains(el)) continue;
      const label = (
        el.getAttribute('aria-label') ||
        (el.matches('input,textarea,select,[contenteditable]') && fieldName(el)) ||
        el.innerText?.trim() ||
        (el.matches('a[href],button') && el.querySelector('img[alt]')?.alt.trim()) ||
        el.getAttribute('placeholder') ||
        el.getAttribute('title') ||
        el.getAttribute('name') ||
        ''
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 110);
      if (!label) continue;
      const signature = label + Math.round(x) + ':' + Math.round(y);
      if (seen.has(signature)) continue;
      seen.add(signature);
      const chrome = el.closest('app-sidebar,app-header,app-tabbar,app-footer,app-nav-search');
      const outerNav =
        !el.closest('main,[role=main]') &&
        el.closest('nav,aside,header,footer,[role=navigation],[role=banner]');
      const id = String(list.length + 1);
      el.setAttribute('data-cj-action', id);
      list.push({
        id,
        label,
        kind: el.tagName.toLowerCase(),
        group: chrome || outerNav ? 'navigation' : 'screen'
      });
      if (list.length >= 150) break;
    }
    const select = document.activeElement;
    let selectMenu;
    if (
      showOptions && select instanceof HTMLSelectElement
    ) {
      const target = select.getAttribute('data-cj-action') || String(list.length + 1);
      select.setAttribute('data-cj-action', target);
      const items = Array.from(select.options).map((option, i) => ({
        id: target + '-' + i,
        label: option.label,
        selected: option.selected,
        disabled: option.disabled
      }));
      selectMenu = {
        label: fieldName(select),
        items
      };
    }
    const textField = select?.matches(editableSelector) ? fieldName(select).slice(0, 110) : null;
    return { actions: list, title: document.title, path: location.pathname, selectMenu, textField };
  }, { showOptions: Boolean(s.openSelect), editableSelector });
  const shot = await page.screenshot({
    type: 'png',
    animations: 'disabled',
    scale: 'css',
    timeout: 7000
  });
  s.seen = Date.now();
  return {
    ...data,
    ...page.viewportSize(),
    id: s.id,
    canBack: s.trail.length > 1,
    image: 'data:image/png;base64,' + shot.toString('base64')
  };
}
async function openSession(body) {
  if (!roles.has(body.role) || !['en', 'ar'].includes(body.lang)) fail('Unknown workspace');
  const view = body.view === undefined ? null : destination(body.role, body.view);
  const viewport = viewportFor(body, true);
  if (sessions.size + opening >= 12) fail('All local preview sessions are busy', 429);
  opening++;
  let context;
  try {
    const b = await browser();
    context = await b.newContext({
      viewport,
      deviceScaleFactor: 1,
      locale: body.lang === 'ar' ? 'ar-EG' : 'en-GB',
      serviceWorkers: 'block',
      acceptDownloads: false,
      reducedMotion: 'reduce'
    });
    await prepareGuest(context, body.role, body.lang);
    await context.addInitScript(() => {
      document.addEventListener(
        'click',
        (event) => {
          const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
          if (link && link.target === '_blank' && link.origin === location.origin)
            link.target = '_self';
        },
        true
      );
    });
    const page = await context.newPage();
    page.setDefaultTimeout(3500);
    page.on('dialog', (dialog) => dialog.dismiss().catch(() => {}));
    context.on('page', (popup) => {
      if (popup !== page) popup.close().catch(() => {});
    });
    const start = view ? targets[body.role] + view.path + '?lang=' + body.lang : accountHome(body.role, body.lang);
    const now = Date.now();
    const s = {
      id: randomUUID(),
      context,
      page,
      role: body.role,
      lang: body.lang,
      seen: now,
      created: now,
      trail: [start],
      queue: Promise.resolve(),
      pending: 0,
      actions: []
    };
    await page.goto(start, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page
      .locator(view ? view.component : body.role === 'user' ? 'h1' : '#dashboard-title')
      .first()
      .waitFor({ state: view ? 'attached' : 'visible', timeout: 30000 });
    await page.evaluate(() => document.fonts.ready);
    await alignDashboardStart(page, s.role, view?.path);
    // Frame the item named in the tour cue when the native filters push it below the fold.
    if (body.view === 'shop') {
      await page.evaluate(() => {
        const card = document.querySelector('app-shop app-product-card');
        if (!card) return;
        const bounds = card.getBoundingClientRect();
        if (bounds.bottom <= window.innerHeight) return;
        if (window.innerWidth < 600) {
          const photo = card.querySelector('img');
          if (photo && bounds.top > window.innerHeight * 0.6) {
            photo.scrollIntoView({ block: 'center', behavior: 'instant' });
          }
        } else if (bounds.height <= window.innerHeight * 0.85) {
          card.scrollIntoView({ block: 'end', behavior: 'instant' });
        }
      });
    }
    const initial = await frame(s);
    sessions.set(s.id, s);
    return initial;
  } catch (error) {
    if (context) await context.close().catch(() => {});
    throw error;
  } finally {
    opening--;
  }
}
const keys = new Set([
  'Tab',
  'Shift+Tab',
  'Enter',
  'Escape',
  'Space',
  'ArrowDown',
  'ArrowUp',
  'ArrowLeft',
  'ArrowRight',
  'Backspace',
  'Delete',
  'Home',
  'End',
  'PageDown',
  'PageUp'
]);
async function interact(s, body) {
  const p = s.page;
  let link;
  if (body.type !== 'resize') s.openSelect = false;
  switch (body.type) {
    case 'resize': {
      const next = viewportFor(body);
      const current = p.viewportSize();
      if (current.width !== next.width || current.height !== next.height) {
        await p.setViewportSize(next);
        await p.waitForFunction(
          (size) => innerWidth === size.width && innerHeight === size.height,
          next,
          { timeout: 2500 }
        );
        await alignDashboardStart(p, s.role);
      }
      break;
    }
    case 'click': {
      const { x, y } = pointFor(p, body.x, body.y);
      const control = await p.evaluate(
        ({ x, y }) => {
          const element = document.elementFromPoint(x, y)?.closest('a[href],button,input,select,textarea,[role=button]');
          const select = element?.matches('select:not(:disabled)') ?? false;
          if (select) element.focus();
          return { select, href: element instanceof HTMLAnchorElement ? element.href : null };
        },
        { x, y }
      );
      s.openSelect = control.select;
      link = control.href;
      if (!s.openSelect) await p.mouse.click(x, y);
      break;
    }
    case 'activate': {
      const option = String(body.id).match(/^(\d{1,3})-(\d{1,4})$/);
      if (option) {
        await p.keyboard.press('Escape');
        await p
          .locator('select[data-cj-action="' + option[1] + '"]')
          .selectOption({ index: Number(option[2]) });
        break;
      }
      if (!/^\d{1,3}$/.test(body.id)) fail('Invalid control');
      const target = p.locator('[data-cj-action="' + body.id + '"]').first();
      const control = await target.evaluate(el => ({
        tag: el.localName,
        href: el instanceof HTMLAnchorElement ? el.href : null
      }));
      s.openSelect = control.tag === 'select';
      link = control.href;
      const preClickPath = new URL(p.url()).pathname;
      // A freshly rendered screen may not have bound its router listeners yet,
      // so the first click can be swallowed. Verify the navigation actually
      // happened and retry before reporting the (unchanged) screen.
      for (let attempt = 0; attempt < 3; attempt++) {
        if (s.openSelect) await target.focus();
        else if (control.tag === 'a') await target.press('Enter');
        else await target.click({ timeout: 2200 });
        if (s.openSelect || link) break;
        const moved = await p
          .waitForURL(url => url.pathname !== preClickPath, { waitUntil: 'commit', timeout: 2500 })
          .then(() => true)
          .catch(() => false);
        if (moved) break;
      }
      break;
    }
    case 'key':
      if (!keys.has(body.key)) fail('Unsupported key');
      await p.keyboard.press(body.key);
      break;
    case 'text': {
      if (typeof body.text !== 'string' || body.text.length > 400) fail('Invalid input');
      const editable = await p.evaluate(selector => document.activeElement?.matches(selector), editableSelector);
      if (editable) await p.keyboard.insertText(body.text);
      break;
    }
    case 'scroll': {
      const dx = body.dx ?? 0,
        dy = body.dy ?? 0;
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) fail('Invalid scroll');
      const { x, y } = pointFor(p, body.x ?? 0.68, body.y ?? 0.62);
      await p.mouse.move(x, y);
      await p.mouse.wheel(clamp(dx, -1200, 1200), clamp(dy, -1200, 1200));
      break;
    }
    case 'view': {
      const view = destination(s.role, body.view);
      await p.goto(targets[s.role] + view.path + '?lang=' + s.lang, { waitUntil: 'domcontentloaded' });
      await p.locator(view.component).first().waitFor({ state: 'attached' });
      break;
    }
    case 'home':
      await p.goto(accountHome(s.role, s.lang), { waitUntil: 'domcontentloaded' });
      await alignDashboardStart(p, s.role);
      break;
    case 'back':
      if (s.trail.length > 1) {
        s.trail.pop();
        await p.goto(s.trail.at(-1), { waitUntil: 'domcontentloaded' });
      }
      break;
    default:
      fail('Unknown action');
  }
  // A lazy Angular route may still show the previous screen when the native click returns.
  if (link) {
    const destination = new URL(link);
    if (destination.origin === targets[s.role] && destination.pathname !== new URL(p.url()).pathname) {
      await p.waitForURL(url => url.pathname === destination.pathname, {
        waitUntil: 'commit',
        timeout: 3000
      }).catch(() => {});
    }
  }
  const response = await frame(s);
  if (p.url() !== s.trail.at(-1)) {
    s.trail.push(p.url());
    if (s.trail.length > 40) s.trail.shift();
  }
  response.canBack = s.trail.length > 1;
  return response;
}
async function main() {
  const port = Number(process.env.PRODUCT_DEMO_PORT || 4315);
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail('Invalid PRODUCT_DEMO_PORT');
  const allowed = new Set(
    (process.env.PRODUCT_DEMO_PUBLIC_ORIGINS || 'http://localhost:4304,http://127.0.0.1:4304')
      .split(',')
      .map((value) => {
        const url = new URL(value.trim());
        if (
          !['https:', 'http:'].includes(url.protocol) ||
          url.username ||
          url.password ||
          url.hash ||
          url.search ||
          url.pathname !== '/'
        )
          fail('Invalid public platform origin');
        return url.origin;
      })
  );
  let starts = [];
  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const reply = (status, data) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    if (!allowed.has(origin)) return reply(403, { error: 'Platform origin required' });
    try {
      const path = req.url.split('?')[0];
      if (path === prefix + '/sessions' && req.method === 'POST') {
        const now = Date.now();
        starts = starts.filter((time) => now - time < 60000);
        if (starts.length >= 30) fail('Please try again shortly', 429);
        starts.push(now);
        const session = await openSession(await readJson(req));
        sessions.get(session.id).origin = origin;
        if (res.destroyed) return await closeSession(session.id);
        return reply(201, session);
      }
      const match = path.match(/^\/product-demo\/sessions\/([a-f0-9-]{36})(\/action)?$/);
      if (!match || sessions.get(match[1])?.origin !== origin)
        return reply(404, { error: 'Session expired' });
      const s = sessions.get(match[1]);
      if (req.method === 'DELETE' && !match[2]) {
        await closeSession(s.id);
        return reply(200, {});
      }
      if (req.method !== 'POST' || !match[2]) return reply(405, { error: 'Unsupported action' });
      const now = Date.now();
      if (now - s.seen > idleLimit || now - s.created > maxLife) {
        await closeSession(s.id);
        return reply(404, { error: 'Session expired' });
      }
      const body = await readJson(req);
      s.actions = s.actions.filter((time) => now - time < 60000);
      if (s.actions.length >= 90 || s.pending >= 2) fail('Please try again shortly', 429);
      s.actions.push(now);
      s.pending++;
      s.seen = now;
      const result = s.queue.then(() => interact(s, body));
      s.queue = result.catch(() => {});
      try {
        reply(200, await result);
      } finally {
        s.pending--;
      }
    } catch (error) {
      reply(error.status || 503, {
        error: error.status ? error.message : 'This screen could not be opened'
      });
    }
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 15000;
  server.keepAliveTimeout = 5000;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  console.log('CartJoin product demo listening on http://127.0.0.1:' + port + prefix);
  const timer = setInterval(() => {
    const now = Date.now();
    for (const s of sessions.values())
      if (now - s.seen > idleLimit || now - s.created > maxLife) void closeSession(s.id);
  }, 60000);
  timer.unref();
  async function stop() {
    clearInterval(timer);
    server.close();
    await Promise.all([...sessions.keys()].map(closeSession));
    if (browserPromise) await (await browserPromise).close();
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  return server;
}
module.exports = { startBridge: main };
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
