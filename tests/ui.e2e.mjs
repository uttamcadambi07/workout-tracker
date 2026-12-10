// End-to-end check in an iPhone-sized Chromium. Run: node tests/ui.e2e.mjs (with the app served on :8765)
import { createRequire } from 'module';
import assert from 'node:assert/strict';
import { execSync } from 'child_process';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium, devices } = require('playwright');

const URL = 'http://localhost:8765/index.html';
const SHOTS = process.env.SHOTS || '/tmp/shots';
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: process.env.DARK ? 'dark' : 'light' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const shot = name => page.screenshot({ path: `${SHOTS}/${process.env.DARK ? 'dark-' : ''}${name}.png`, fullPage: true });
const step = async (name, fn) => { await fn(); console.log('ok -', name); };
const act = (name, nth = 0) => page.locator(`[data-act="${name}"]`).nth(nth).click();

await page.goto(URL);
await page.waitForSelector('main h1');

await step('create a 2-session plan', async () => {
  await act('new-plan');
  await page.waitForURL(/#\/plans\/.+/);
  await page.locator('[data-field="name"][data-change="plan-field"]').fill('PPL block');
  await page.locator('[data-field="name"][data-change="plan-field"]').press('Tab');
  await page.locator('[data-change="session-name"]').first().fill('Push');
  await page.locator('[data-change="session-name"]').first().press('Tab');
  await act('add-ex');
  await page.locator('[data-input="search"]').fill('barbell bench');
  await page.locator('.sheet [data-act="pick"]').first().click();
  await page.locator('[data-field="sets"]').first().fill('2');
  await page.locator('[data-field="sets"]').first().press('Tab');
  await page.locator('[data-field="weight"]').first().fill('60');
  await page.locator('[data-field="weight"]').first().press('Tab');
  await act('add-ex');
  await page.locator('[data-input="search"]').fill('plank');
  await page.locator('.sheet [data-act="pick"]').first().click();
  await act('add-session');
  await page.locator('[data-change="session-name"]').nth(1).fill('Pilates');
  await page.locator('[data-change="session-name"]').nth(1).press('Tab');
  await page.locator('[data-change="session-logged"]').nth(1).check();
  await page.waitForTimeout(200);
  await shot('2-plan-editor');
  assert.match(await page.locator('main').innerText(), /Barbell Bench Press/);
});

await step('today offers session 1', async () => {
  await page.click('a[data-tab="today"]');
  await page.waitForSelector('[data-act="start"]');
  assert.match(await page.locator('main').innerText(), /Next up\s+Push/);
  await shot('3-today');
});

await step('log a set and start the rest timer', async () => {
  await act('start');
  await page.waitForURL(/#\/workout/);
  await page.locator('[data-field="reps"]').first().fill('9');
  await act('tick');
  await page.waitForTimeout(400);
  const t = await page.locator('#timer').innerText();
  assert.match(t, /Rest 1:(2\d|30)/, t);
  await shot('4-workout');
});

await step('reload resumes workout with the set intact', async () => {
  await page.reload();
  await page.waitForSelector('main h1');
  await page.click('a[data-tab="today"]');
  await act('resume');
  await page.waitForSelector('tr.done');
  const row = page.locator('tr.done');
  assert.equal(await row.count(), 1);
  assert.equal(await page.locator('tr.done [data-field="reps"]').inputValue(), '9');
  assert.match(await page.locator('#timer').innerText(), /Rest/);
});

await step('swap hides busy equipment and handles no alternatives', async () => {
  await act('swap');
  await page.locator('.sheet [data-act="busy"][data-q="barbell"]').click();
  const names = await page.locator('.sheet [data-act="choose"]').allInnerTexts();
  assert.ok(names.length > 0);
  assert.ok(names.every(n => !/barbell/i.test(n.split('\n')[1] ?? '')), names.join('|'));
  for (const q of ['bench', 'cable', 'machine', 'dumbbell', 'bodyweight']) {
    const chip = page.locator(`.sheet [data-act="busy"][data-q="${q}"]`);
    if (await chip.count()) await chip.click();
  }
  assert.match(await page.locator('.sheet').innerText(), /No alternatives with free equipment/);
  await shot('5-swap-empty');
  await page.locator('.sheet [data-act="clear"]').click();
  await page.locator('.sheet [data-act="busy"][data-q="barbell"]').click();
  await page.locator('.sheet [data-act="choose"]', { hasText: 'Dumbbell Bench Press' }).click();
  await page.waitForSelector('text=Swapped for');
  assert.match(await page.locator('main').innerText(), /Swapped for Barbell Bench Press/);
});

await step('finish workout and see it in history', async () => {
  await page.locator('[data-act="timer-skip"]').click();
  await act('finish');
  await page.locator('.sheet [data-act="yes"]').click();
  await page.waitForSelector('.sheet [data-act="cal"]');
  await shot('6-finished');
  await page.locator('.sheet [data-act="ok"]').click();
  await page.click('a[data-tab="history"]');
  await page.waitForSelector('h1:has-text("History")');
  assert.match(await page.locator('main').innerText(), /Push/);
  await shot('7-history');
});

await step('today now offers session 2 (rotation)', async () => {
  await page.click('a[data-tab="today"]');
  await page.waitForSelector('[data-act="start"]');
  assert.match(await page.locator('main').innerText(), /Next up\s+Pilates/);
});

await step('malformed backup refused, data untouched', async () => {
  await page.click('a[data-tab="settings"]');
  await page.setInputFiles('[data-change="import"]', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{bad') });
  await page.waitForSelector('.toast >> text=backup');
  assert.match(await page.locator('.toast').last().innerText(), /not a valid backup/);
  await shot('8-settings');
  await page.click('a[data-tab="history"]');
  await page.waitForSelector('h1:has-text("History")');
  assert.match(await page.locator('main').innerText(), /Push/);
});

await step('works offline after first load', async () => {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // let the service worker control the page
  await page.waitForTimeout(300);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('main h1');
  assert.match(await page.locator('main').innerText(), /History|Today/);
  await ctx.setOffline(false);
});

assert.deepEqual(errors, [], 'console errors: ' + errors.join('\n'));
console.log('ALL PASSED');
await browser.close();
