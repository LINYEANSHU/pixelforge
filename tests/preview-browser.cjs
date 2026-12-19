// Optional browser regression. Install playwright-core and set CHROME_PATH to a local browser.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

async function check(browser, file) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const queue = [];
    window.requestAnimationFrame = fn => queue.push(fn);
    window.frameAt = ms => queue.splice(0).forEach(fn => fn(ms));
  });
  await page.goto(pathToFileURL(path.resolve(__dirname, '..', file)).href);
  const download = page.waitForEvent('download', { timeout: 8000 });
  const values = await page.evaluate(() => {
    const el = id => document.getElementById(id);
    el('tgl-eco').checked = true;
    el('tgl-eco').dispatchEvent(new Event('change'));
    window.frameAt(0);
    window.frameAt(1000 / 60);
    const shown = +el('scrub').value;
    // A 60 Hz screen has a second tick before the next 30 FPS preview draw.
    window.frameAt(2000 / 60);
    const skipped = +el('scrub').value;
    el('exp-frame').click();
    el('btn-play').click();
    el('btn-project-save').click();
    const saved = JSON.parse(localStorage.getItem('pf.project')).preview.frame;
    el('btn-next').click();
    return { shown, skipped, saved, next: +el('scrub').value };
  });
  const output = await download;
  assert.equal(values.shown, 1);
  assert.equal(values.skipped, values.shown);
  assert.equal(values.saved, values.shown);
  assert.equal(values.next, values.shown + 1);
  assert.ok(output.suggestedFilename().endsWith('_0001.png'));
  await page.close();
  console.log('Visible frame matches paused save, export and step:', file);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  try {
    await check(browser, 'index.html');
    await check(browser, 'dist/pixelforge-standalone.html');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
