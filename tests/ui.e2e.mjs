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
  // three default sets: remove one, then give each remaining set its own target
  await page.locator('[data-act="target-del"]').nth(2).click();
  await page.waitForFunction(() => document.querySelectorAll('[data-act="target-del"]').length === 2);
  const tf = (field, t) => page.locator(`[data-change="target-field"][data-field="${field}"][data-t="${t}"]`).first();
  for (const [t, reps, kg] of [[0, '8', '60'], [1, '6', '65']]) {
    await tf('reps', t).fill(reps); await tf('reps', t).press('Tab');
    await tf('weight', t).fill(kg); await tf('weight', t).press('Tab');
  }
  await page.waitForFunction(() => document.querySelector('[data-field="weight"][data-t="1"]')?.value === '65');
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
  assert.match(await page.locator('main').innerText(), /8×60, 6×65 kg/);
  await shot('3-today');
});

await step('log a set and start the rest timer', async () => {
  await act('start');
  await page.waitForURL(/#\/workout/);
  assert.equal(await page.locator('[data-change="edit"][data-field="weight"]').nth(1).inputValue(), '65');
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

await step('heavier repeat workout shows a personal best and the volume page', async () => {
  const pushWorkout = async kg => {
    await page.click('a[data-tab="today"]');
    await act('choose');
    await page.locator('.sheet [data-act="pick"]', { hasText: 'Push' }).click();
    await page.waitForURL(/#\/workout/);
    const w = page.locator('[data-change="edit"][data-field="weight"]');
    await w.nth(0).fill(String(kg)); await w.nth(0).press('Tab');
    await act('tick', 0); await page.waitForSelector('tr.done');
    await act('timer-skip');
    await act('finish');
    await page.locator('.sheet [data-act="yes"]').click();
    await page.waitForSelector('.sheet [data-act="ok"]');
  };
  await pushWorkout(62);
  assert.doesNotMatch(await page.locator('.sheet').innerText(), /personal best/); // first barbell session: nothing to beat
  await page.locator('.sheet [data-act="ok"]').click();
  await pushWorkout(64);
  assert.match(await page.locator('.sheet').innerText(), /New personal best[\s\S]*Barbell Bench Press: .*heaviest weight/);
  await shot('6b-pb');
  await page.locator('.sheet [data-act="ok"]').click();
  await page.click('a[data-tab="history"]');
  await page.waitForSelector('h1:has-text("History")');
  await page.locator('a', { hasText: 'Barbell Bench Press' }).click();
  await page.waitForSelector('text=Personal bests');
  const txt = await page.locator('main').innerText();
  assert.match(txt, /Heaviest weight\s+64 kg/);
  assert.match(txt, /Best session volume\s+512 kg/); // 8 reps × 64 kg
  await shot('7b-progress');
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

await step('old-format backup imports and converts to per-set targets', async () => {
  const legacy = { app: 'workout-tracker', version: 1, workouts: [], exercises: [], meta: { activePlanId: 'old' },
    plans: [{ id: 'old', name: 'Old plan', startDate: '2026-12-01', weeks: 4, sessions: [{ id: 's', name: 'Legs', logged: true,
      exercises: [{ exerciseId: 'back-squat', sets: 3, reps: { min: 5, max: 5 }, weight: 100, restSet: 120, restAfter: 150 }] }] }] };
  await page.click('a[data-tab="settings"]');
  await page.setInputFiles('[data-change="import"]', { name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)) });
  await page.locator('.sheet [data-act="yes"]').click();
  await page.waitForSelector('text=Next up');
  assert.match(await page.locator('main').innerText(), /3 × 5 @ 100 kg/);
  await page.goto(URL + '#/plans/old');
  await page.waitForSelector('[data-change="target-field"]');
  assert.equal(await page.locator('[data-change="target-field"][data-field="weight"]').count(), 3);
});

await step('works offline after first load', async () => {
  await page.goto(URL + '#/today');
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
