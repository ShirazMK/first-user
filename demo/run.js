import path from 'node:path';
import { startDemo } from './server.js';
import { testSite } from '../src/run.js';
const demo = await startDemo();
const r = await testSite({ url: demo.url, out: 'reports/demo', log: console.log });
demo.close();
console.log(`\n${r.findings.length} problems found. Report: ${path.join(r.out, 'report.html')}`);
