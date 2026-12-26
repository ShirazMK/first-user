import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startDemo } from '../demo/server.js';
import { saveLogin, savedLogin } from '../src/login.js';
import { testSite } from '../src/run.js';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'first-user-'));

test('tests behind a login, never signs out, and stops when the login has died', async (t) => {
  const demo = await startDemo(); t.after(demo.close);
  const url = `${demo.url}account`; const folder = tmp();
  assert.equal(savedLogin(url, folder), null);
  const session = await saveLogin({ url, folder, headless: true, async signIn(page) { await page.getByLabel('Password').fill('x'); await page.getByRole('button', { name: 'Sign in' }).click(); await page.getByText('Welcome back').waitFor(); } });
  assert.equal(savedLogin(url, folder), session);
  if (process.platform !== 'win32') assert.equal(fs.statSync(session).mode & 0o777, 0o600);

  const r = await testSite({ url, out: tmp(), session, users: ['newcomer', 'kid'], steps: 20, seed: 1 });
  assert.equal(r.login, 'signed-in');
  assert.ok(r.findings.some((f) => /Welcome back, undefined/.test(f.title)), r.findings.map((f) => f.title).join('\n'));
  assert.equal(demo.accounts.signedOut, 0);
  assert.ok(r.skipped.Bye);

  // The shop's front page is the same for everyone, so say that the login made no difference.
  assert.equal((await testSite({ url: demo.url, out: tmp(), session, users: ['heavy'], steps: 1 })).login, 'no-difference');

  demo.accounts.valid = false;
  await assert.rejects(testSite({ url, out: tmp(), session, users: ['kid'] }), /no longer works/);
});
