#!/usr/bin/env node
import { parseArgs } from 'node:util';
import path from 'node:path';
import { testSite } from '../src/run.js';

const HELP = `Usage: first-user <url> [options]

  --steps <n>          actions per test user (default 60)
  --session <file>     saved login, so pages behind a login can be tested
  --allow-changes      let forms really send data (always on for localhost)
  --allow-risky        also press buttons like Delete or Pay
  --out <folder>       where to put the report
  --fail-on <level>    exit with an error if there are high / medium / low problems`;
let args;
try {
  args = parseArgs({ allowPositionals: true, options: {
    steps: { type: 'string', default: '60' }, session: { type: 'string' }, 'allow-changes': { type: 'boolean' },
    'allow-risky': { type: 'boolean' }, out: { type: 'string' }, 'fail-on': { type: 'string' }, help: { type: 'boolean' } } });
} catch (e) { console.error(`${e.message}\n\n${HELP}`); process.exit(2); }
const { values: v, positionals: [raw] } = args;
if (v.help || !raw) { console.log(HELP); process.exit(v.help ? 0 : 2); }
const url = /^https?:\/\//.test(raw) ? raw : `${/^(localhost|127\.)/.test(raw) ? 'http' : 'https'}://${raw}`;
const levels = ['high', 'medium', 'low'];
if (!URL.canParse(url) || !(+v.steps > 0) || (v['fail-on'] && !levels.includes(v['fail-on']))) { console.error(HELP); process.exit(2); }

const out = v.out ?? path.join('reports', `${new URL(url).host.replace(/\W+/g, '-')}-${new Date().toISOString().slice(0, 19).replace(/\W/g, '')}`);
const r = await testSite({ url, out, steps: +v.steps, session: v.session, allowChanges: v['allow-changes'], allowRisky: v['allow-risky'], log: console.log });
console.log(`\n${r.findings.length} problems found. Report: ${path.join(r.out, 'report.html')}`);
if (r.incomplete) console.log('Some test users stopped early; see their notes in the report.');
if (v['fail-on'] && (r.incomplete || r.findings.some((f) => levels.indexOf(f.severity) <= levels.indexOf(v['fail-on'])))) process.exitCode = 1;
