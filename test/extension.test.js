// Loads the real extension in a real browser, with the real helper.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';
import { startDemo } from '../demo/server.js';
import { startHelper } from '../src/helper.js';

const folder = path.resolve('extension'); const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'first-user-'));
// Chrome derives the id of an unpacked extension from its folder.
const id = [...createHash('sha256').update(folder).digest('hex').slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

test('the button starts a test, shows progress and opens the report', async (t) => {
  const demo = await startDemo(); t.after(demo.close);
  const browser = await chromium.launchPersistentContext(tmp(), { channel: 'chromium', viewport: { width: 340, height: 560 }, args: [`--disable-extensions-except=${folder}`, `--load-extension=${folder}`] });
  t.after(() => browser.close());
  const popup = await browser.newPage(); const shot = (n) => process.env.SHOTS && popup.screenshot({ path: path.join(process.env.SHOTS, `${n}.png`) });
  // A popup opened as a tab would see itself as the current page, so hand it the shop instead.
  await popup.addInitScript((url) => { chrome.tabs.query = async () => [{ url }]; }, `${demo.url}#top`);
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.getByText('Start the helper first').waitFor(); await shot('1-offline');

  const logins = tmp(); fs.writeFileSync(path.join(logins, `${new URL(demo.url).host.replace(':', '-')}.json`), JSON.stringify({ cookies: [{ name: 'sid', value: 'ok', domain: '127.0.0.1', path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' }], origins: [] }));
  const helper = await startHelper({ out: tmp(), logins }); t.after(helper.close);
  await popup.getByRole('heading', { name: 'Test this site' }).waitFor();
  assert.ok(await popup.getByLabel('Test signed in').isChecked());
  await popup.locator('summary').click(); await shot('2-setup');
  for (const box of await popup.locator('#users input').all()) if (await box.getAttribute('value') !== 'bad-network') await box.uncheck();
  await popup.getByText('1 of 8 test users').waitFor();
  await popup.getByRole('button', { name: 'Test this site' }).click();
  await popup.getByText('Testing now').waitFor(); await shot('3-testing');
  await popup.getByRole('heading', { name: /problems? found/ }).waitFor({ timeout: 60000 }); await shot('4-done');

  const [report] = await Promise.all([browser.waitForEvent('page'), popup.getByRole('button', { name: 'Open the report' }).click()]);
  await report.getByText('Page keeps loading forever when data fails').first().waitFor();
  // The login was really used: the report points out that it made no difference on this public page.
  await report.getByText('Please check the login').waitFor();
  await report.getByRole('button', { name: /Watch it happen/ }).last().click();
  await report.waitForFunction(() => document.querySelector('video').currentTime > 1); // jumping works over the network too
});

test('other websites cannot use the helper', async (t) => {
  let started = 0;
  const helper = await startHelper({ port: 0, test: async () => { started++; return { findings: [] }; } }); t.after(helper.close);
  const call = (headers, { method = 'POST', path: p = '/tests', body = { url: 'http://localhost/', users: ['kid'] } } = {}) => new Promise((ok, fail) => {
    const req = http.request({ port: helper.port, host: '127.0.0.1', method, path: p, headers }, (res) => { res.resume(); ok({ code: res.statusCode, cors: res.headers['access-control-allow-origin'] }); });
    req.on('error', fail); req.end(method === 'POST' ? JSON.stringify(body) : undefined);
  });
  const good = { 'x-first-user': '1', origin: 'chrome-extension://abc' };
  assert.equal((await call({})).code, 403);
  assert.equal((await call({ ...good, origin: 'https://evil.example' })).code, 403);
  assert.equal((await call({ ...good, host: 'evil.example' })).code, 403);
  const asking = await call({ origin: 'https://evil.example', 'access-control-request-headers': 'x-first-user' }, { method: 'OPTIONS' });
  assert.equal(asking.code, 403); assert.equal(asking.cors, undefined);
  assert.equal((await call(good, { body: { url: 'file:///etc/passwd', users: ['kid'] } })).code, 400);
  assert.equal((await call(good, { body: { url: 'http://localhost/', users: [] } })).code, 400);
  assert.equal((await call({}, { method: 'GET', path: '/reports/x/..%2f..%2fpackage.json' })).code, 404);
  assert.equal(started, 0);
  assert.equal((await call(good)).code, 202); assert.equal(started, 1);
});
