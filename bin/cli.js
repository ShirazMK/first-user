#!/usr/bin/env node
import { parseArgs } from 'node:util';
import path from 'node:path';
import { testSite } from '../src/run.js';
import { PERSONAS } from '../src/personas.js';
import { savedLogin } from '../src/login.js';
import { decide, loadRules } from '../src/rules.js';

const HELP = `Usage: first-user <url> [options]

  --steps <n>          actions per test user (default 60)
  --users <list>       only these test users, e.g. kid,careful
                       (${PERSONAS.map((p) => p.id).join(', ')})
  --seed <number>      repeat the kid's random choices from an earlier run
  --rules <file>       also check how the app should behave, with time sped up
  --rules-only         check the rules and nothing else
  --approve <name>     decide that a suggested rule counts (with --rules)
  --reject <name>      decide that it is intended behaviour (with --rules)
  --signed-in          use the login saved with: npm run login <url>
  --session <file>     use a login saved somewhere else
  --allow-changes      let forms really send data (always on for localhost)
  --allow-risky        also press buttons like Delete or Pay
  --out <folder>       where to put the report
  --fail-on <level>    exit with an error if there are high / medium / low problems`;
let args;
try {
  args = parseArgs({ allowPositionals: true, options: {
    steps: { type: 'string', default: '60' }, session: { type: 'string' }, 'signed-in': { type: 'boolean' }, rules: { type: 'string' }, users: { type: 'string' }, seed: { type: 'string' }, 'rules-only': { type: 'boolean' }, approve: { type: 'string' }, reject: { type: 'string' }, 'allow-changes': { type: 'boolean' },
    'allow-risky': { type: 'boolean' }, out: { type: 'string' }, 'fail-on': { type: 'string' }, help: { type: 'boolean' } } });
} catch (e) { console.error(`${e.message}\n\n${HELP}`); process.exit(2); }
const { values: v, positionals: [raw] } = args;
if ((v.approve || v.reject || v['rules-only']) && !v.rules) { console.error('Say which rules with --rules <file>'); process.exit(2); }
const users = v.users?.split(',').map((u) => u.trim());
const unknown = users?.find((u) => !PERSONAS.some((p) => p.id === u));
if (unknown !== undefined) { console.error(`There is no test user called "${unknown}". Choose from: ${PERSONAS.map((p) => p.id).join(', ')}`); process.exit(2); }
if (v.seed && !/^\d+$/.test(v.seed)) { console.error('--seed must be a whole number'); process.exit(2); }
let rules;
try {
  if (v.approve || v.reject) {
    const status = v.approve ? 'approved' : 'rejected';
    console.log(`${status}: ${decide(v.rules, v.approve ?? v.reject, status).rule}`);
    process.exit(0);
  }
  if (v.rules) rules = loadRules(v.rules);
} catch (e) { console.error(e.message); process.exit(2); }
if (v.help || !raw) { console.log(HELP); process.exit(v.help ? 0 : 2); }
const url = /^https?:\/\//.test(raw) ? raw : `${/^(localhost|127\.)/.test(raw) ? 'http' : 'https'}://${raw}`;
const levels = ['high', 'medium', 'low'];
if (!URL.canParse(url) || !(+v.steps > 0) || (v['fail-on'] && !levels.includes(v['fail-on']))) { console.error(HELP); process.exit(2); }

const session = v.session ?? (v['signed-in'] ? savedLogin(url) : undefined);
if (session === null) { console.error(`No login is saved for ${new URL(url).host}. Save one with: npm run login ${url}`); process.exit(2); }

const out = v.out ?? path.join('reports', `${new URL(url).host.replace(/\W+/g, '-')}-${new Date().toISOString().slice(0, 19).replace(/\W/g, '')}`);
const r = await testSite({ url, out, steps: +v.steps, session, users, seed: v.seed && +v.seed, rules, rulesOnly: v['rules-only'], allowChanges: v['allow-changes'], allowRisky: v['allow-risky'], log: console.log }).catch((e) => { console.error(e.message.split('\n')[0]); process.exit(2); });
console.log(`\n${r.findings.length} problems found. Report: ${path.join(r.out, 'report.html')}`);
if (r.incomplete) console.log('Some test users stopped early; see their notes in the report.');
if (v['fail-on'] && (r.incomplete || r.findings.some((f) => levels.indexOf(f.severity) <= levels.indexOf(v['fail-on'])))) process.exitCode = 1;
