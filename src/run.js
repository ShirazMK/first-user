import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { Session, isLocal } from './session.js';
import { PERSONAS } from './personas.js';
import { checkLogin } from './login.js';
import { rulePersona } from './rules.js';
import { writeReport } from './report.js';

export async function testSite(opts) {
  const run = {
    url: new URL(opts.url).href, out: path.resolve(opts.out), session: opts.session, steps: opts.steps ?? 60,
    allowChanges: opts.allowChanges ?? isLocal(opts.url), allowRisky: !!opts.allowRisky,
    findings: new Map(), visited: new Set(), unseen: new Set(), skipped: new Map(), rules: [], numeric: new Set(), learned: new Set(), seed: opts.seed ?? Math.floor(Math.random() * 1e6), log: opts.log ?? (() => {}), progress: opts.onProgress ?? (() => {}),
  };
  fs.mkdirSync(path.join(run.out, 'shots'), { recursive: true });
  const browser = await chromium.launch();
  const sessions = [];
  try {
    if (run.session) {
      run.login = await checkLogin(browser, run);
      if (run.login === 'signed-out') throw new Error(`The saved login for ${new URL(run.url).host} no longer works: the site asks to sign in. Save it again with: npm run login ${run.url}`);
      run.log(run.login === 'signed-in' ? 'Testing signed in' : 'Warning: this page looks the same with and without the saved login');
    }
    const people = opts.rulesOnly ? [] : PERSONAS.filter((p) => !opts.users || opts.users.includes(p.id));
    const rules = (opts.rules ?? []).filter((r) => r.status !== 'rejected');
    const queue = [...people, ...rules.map((r) => rulePersona(r, run.rules))].entries();
    const worker = async () => {
      for (const [i, persona] of queue) {
        run.log(`${persona.name} started`); run.progress({ id: persona.id, state: 'testing' });
        const s = await Session.open(browser, run, persona);
        const extra = {};
        s.budget = run.steps;
        try {
          await persona.act(s);
          await s.flush();
        } catch (err) {
          extra.summary = `This test user stopped early: ${err.message.split('\n')[0]}`; run.failed = true; run.log(`  ${persona.name}: ${extra.summary}`);
        }
        sessions[i] = { ...await s.close(), ...extra };
        run.progress({ id: persona.id, state: 'done' });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  } finally { await browser.close(); }
  return { ...writeReport(run, sessions), out: run.out, incomplete: !!run.failed };
}
