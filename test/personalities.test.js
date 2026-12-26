import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startDemo } from '../demo/server.js';
import { testSite } from '../src/run.js';
const run = async (t, users, { fixed, ...more } = {}) => {
  const demo = await startDemo({ fixed }); t.after(demo.close);
  const r = await testSite({ url: demo.url, out: fs.mkdtempSync(path.join(os.tmpdir(), 'first-user-')), users, seed: 7, ...more });
  assert.equal(r.incomplete, false);
  return r;
};
const titles = (r) => r.findings.map((f) => f.title).join('\n');

test('each personality finds the bug its habits bring out', async (t) => {
  const r = await run(t, ['impatient', 'careful', 'heavy']);
  const by = (kind) => r.findings.filter((f) => f.kind === kind).map((f) => f.personas).flat();
  assert.ok(r.findings.some((f) => f.kind === 'crash' && /undefined/.test(f.title) && f.personas.includes('Impatient adult')), titles(r));
  assert.ok(by('double-submit').includes('Impatient adult'), titles(r));
  assert.deepEqual(by('lost-on-refresh'), ['Careful user']);
  assert.deepEqual(by('entries-missing'), ['Heavy user']);
});

test('the kid makes the same choices again with the same seed', async (t) => {
  const steps = async () => (await run(t, ['kid'], { fixed: true, steps: 25 })).sessions[0].steps.map((s) => s.text);
  const [a, b] = await Promise.all([steps(), steps()]);
  assert.ok(a.length > 15); assert.deepEqual(a, b);
});

test('personalities raise no false alarms on the clean shop', async (t) => {
  assert.equal(titles(await run(t, ['kid', 'impatient', 'careful', 'heavy'], { fixed: true })), '');
});

test('a rejected form is corrected and really sent', async (t) => {
  const demo = await startDemo({ fixed: true }); t.after(demo.close);
  const r = await testSite({ url: `${demo.url}picky`, out: fs.mkdtempSync(path.join(os.tmpdir(), 'first-user-')), users: ['careful'], steps: 6 });
  const steps = r.sessions[0].steps.map((s) => s.text);
  assert.ok(steps.includes('Was told to correct: Points'), steps.join('\n'));
  assert.ok(steps.includes('Refreshes to check that it was saved'), steps.join('\n'));
  assert.equal(titles(r), '');
});
