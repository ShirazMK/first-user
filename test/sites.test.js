import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startDemo } from '../demo/server.js';
import { testSite } from '../src/run.js';
const users = ['newcomer', 'phone', 'careless', 'bad-network']; // the personalities have their own tests
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'first-user-'));

test('finds every planted bug, once, with video', async (t) => {
  const demo = await startDemo(); t.after(demo.close);
  const r = await testSite({ url: demo.url, out: tmp(), users });
  const kinds = r.findings.map((f) => f.kind).sort();
  assert.deepEqual(kinds, ['broken-image', 'color-contrast', 'covered', 'covered', 'crash', 'crash', 'cut-popup', 'cut-popup', 'dead-button', 'dead-page', 'double-submit', 'empty-form', 'label', 'no-empty-state', 'raw-value', 'sideways-scroll', 'stuck-loading']);
  assert.equal(r.incomplete, false);
  for (const s of r.sessions) assert.ok(fs.statSync(path.join(r.out, s.file)).size > 10000);
});

test('raises no false alarms on the clean shop', async (t) => {
  const demo = await startDemo({ fixed: true }); t.after(demo.close);
  const r = await testSite({ url: demo.url, out: tmp(), users });
  assert.deepEqual(r.findings.map((f) => `${f.kind}: ${f.title}`), []);
  assert.ok(demo.orders.length > 0);
});

test('never sends data to a live site unless allowed', async (t) => {
  const demo = await startDemo({ fixed: true }); t.after(demo.close);
  const r = await testSite({ url: demo.url, out: tmp(), users, allowChanges: false });
  assert.equal(demo.orders.length, 0);
  assert.ok(r.sessions.some((s) => s.blocked > 0));
  assert.deepEqual(r.findings.map((f) => f.title), []);
});
