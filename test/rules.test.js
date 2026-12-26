import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startDemo } from '../demo/server.js';
import { testSite } from '../src/run.js';
import { decide, duration, loadRules } from '../src/rules.js';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'first-user-'));
const check = async (t, fixed, rules) => {
  const demo = await startDemo({ fixed }); t.after(demo.close);
  return testSite({ url: demo.url, out: tmp(), rules, rulesOnly: true });
};

test('a suggested rule asks, an approved one is a bug, a rejected one is left alone', async (t) => {
  const file = path.join(tmp(), 'rules.json'); fs.copyFileSync('demo/rules.json', file);
  const kinds = (r) => r.findings.map((f) => `${f.kind} ${f.severity}`);
  assert.deepEqual(kinds(await check(t, false, loadRules(file))), ['rule-question medium']);
  decide(file, 'short-pause', 'approved');
  assert.deepEqual(kinds(await check(t, false, loadRules(file))), ['rule-broken high']);
  decide(file, 'short-pause', 'rejected');
  const r = await check(t, false, loadRules(file));
  assert.deepEqual(kinds(r), []);
  assert.deepEqual(r.rules.map((x) => x.id), ['timer-counts-down']);
});

test('rules hold on the fixed timer, and one that cannot be followed is not called a bug', async (t) => {
  const lost = { id: 'lost', rule: 'x', status: 'approved', steps: [{ press: 'Nowhere' }], expect: { shows: 'x' } };
  const r = await check(t, true, [...loadRules('demo/rules.json'), lost]);
  assert.deepEqual(r.findings, []);
  assert.deepEqual(Object.fromEntries(r.rules.map((x) => [x.id, x.problem ? 'unchecked' : x.held])), { 'timer-counts-down': true, 'short-pause': true, lost: 'unchecked' });
});

test('mistakes in a rules file are explained', () => {
  const file = path.join(tmp(), 'r.json');
  fs.writeFileSync(file, '[{"id":"a","rule":"b","status":"maybe","steps":[],"expect":{"shows":"x"}}]');
  assert.throws(() => loadRules(file), /Rule 1 .*status must be/);
  assert.throws(() => duration('soon'), /is not a time/);
});
