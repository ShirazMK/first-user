#!/usr/bin/env node
import readline from 'node:readline/promises';
import { saveLogin } from '../src/login.js';
const [url] = process.argv.slice(2);
if (!URL.canParse(url ?? '') || !/^https?:/.test(url)) { console.error('Usage: npm run login https://your-site.com'); process.exit(2); }
const io = readline.createInterface({ input: process.stdin, output: process.stdout });
try {
  const file = await saveLogin({ url, signIn: () => io.question('Sign in with a test account in the browser window. When you see your account, press Enter here. ') });
  console.log(`Saved in ${file}\nThis file works like a password: keep it private.\nNow run: node bin/cli.js ${url} --signed-in`);
  process.exit(0);
} catch (e) { console.error(`\n${e.message.split('\n')[0]}`); process.exit(1); }
