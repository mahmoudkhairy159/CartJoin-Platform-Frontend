const assert = require('node:assert/strict');
const { existsSync, readFileSync } = require('node:fs');
const { basename, join } = require('node:path');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');
const { prepareGuest, targets } = require('./guest-fixtures.cjs');

let browser;
before(async () => {
  const channel = process.env.PRODUCT_DEMO_BROWSER_CHANNEL ||
    (existsSync(chromium.executablePath()) ? undefined : 'chrome');
  browser = await chromium.launch({ channel });
});
after(async () => { await browser?.close(); });

test('localized tour photos and responsive screen sizes match the files served to visitors', async () => {
  const captures = require('../../src/app/guides/tour-images.json');
  const dimensions = require('../../src/app/guides/screen-image-dimensions.json');
  const originals = new Set([...Object.keys(dimensions), ...Object.values(captures).flatMap(Object.values)]);
  const page = await browser.newPage();
  async function check(file, width, height) {
    const data = readFileSync(file).toString('base64');
    const size = await page.evaluate(async base64 => {
      const photo = new Image();
      photo.src = 'data:image/webp;base64,' + base64;
      await photo.decode();
      return [photo.naturalWidth, photo.naturalHeight];
    }, data);
    assert.equal(size[0], width, file);
    if (height) assert.equal(size[1], height, file);
  }
  try {
    for (const { image, width, height } of require('./fixtures/catalog.json')) {
      await check(join(__dirname, 'fixtures', basename(image)), width, height);
    }
    for (const src of originals) {
      const [width, height] = dimensions[src] ?? [1440, 900];
      const file = join(__dirname, '../../public', src);
      await check(file, width, height);
      for (const candidate of [480, 960]) {
        if (candidate < width) await check(file.replace(/\.webp$/, '-' + candidate + 'w.webp'), candidate);
      }
    }
  } finally {
    await page.close();
  }
});

for (const [lang, width] of [['en', 1366], ['ar', 390]]) {
  test(`the ${lang} catalog centers the import label and opens the import form`, async () => {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      serviceWorkers: 'block',
    });
    try {
      await prepareGuest(context, 'tenant', lang);
      const page = await context.newPage();
      await page.goto(targets.tenant + '/products?lang=' + lang);
      const link = page.locator('app-action-button a[href="/products/import"]');
      await link.waitFor();
      await link.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);

      // Read both boxes in one frame while the page can still be sliding into view.
      const { button, label } = await link.evaluate(element => ({
        button: element.getBoundingClientRect().toJSON(),
        label: element.querySelector('.mdc-button__label')?.getBoundingClientRect().toJSON(),
      }));
      assert.ok(label);
      assert.ok(button.height >= 44);
      const topGap = label.y - button.y;
      const bottomGap = button.y + button.height - label.y - label.height;
      assert.ok(Math.abs(topGap - bottomGap) <= 2, `Label gaps: ${topGap}px and ${bottomGap}px`);

      // The lower half of the control should work even when the pointer is below the label.
      await link.click({ position: { x: button.width / 2, y: button.height - 5 } });
      await page.waitForURL(url => url.pathname === '/products/import');
      await page.locator('app-product-import input[type="file"]').waitFor();
    } finally {
      await context.close();
    }
  });
}
