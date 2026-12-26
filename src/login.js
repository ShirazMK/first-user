// Saves a login once, so test users can start signed in.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { listControls } from './page-scripts.js';

export const loginFile = (url, folder = 'logins') => path.resolve(folder, `${new URL(url).host.replace(/[^\w.-]/g, '-')}.json`);
export const savedLogin = (url, folder) => { const file = loginFile(url, folder); return fs.existsSync(file) ? file : null; };

/** Opens a normal browser window. `signIn(page)` returns when the person says they are signed in. */
export async function saveLogin({ url, folder, headless = false, signIn }) {
  const browser = await chromium.launch({ headless });
  try {
    const context = await browser.newContext(); const page = await context.newPage();
    await page.goto(url);
    await Promise.race([signIn(page), new Promise((_, no) => browser.once('disconnected', () => no(new Error('The browser was closed before the login was saved.'))))]);
    const state = await context.storageState({ indexedDB: true });
    const host = new URL(url).hostname;
    const kept = state.cookies.length || state.origins.length;
    if (!kept) throw new Error(`Nothing to save: ${host} stored no login in the browser. Were you signed in?`);
    const file = loginFile(url, folder);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.rmSync(file, { force: true });
    fs.writeFileSync(file, JSON.stringify(state), { mode: 0o600 }); // readable by this user only
    return file;
  } finally { await browser.close(); }
}

/** Compares the page with and without the login. A dead login would otherwise mean quietly testing the sign-in page. */
export async function checkLogin(browser, { url, session, allowChanges }) {
  const look = async (storageState) => {
    const context = await browser.newContext({ storageState, serviceWorkers: 'block' });
    try {
      if (!allowChanges) await context.route('**/*', (r) => ['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort('blockedbyclient'));
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(400);
      const controls = await page.evaluate(listControls);
      return { path: new URL(page.url()).pathname, asks: controls.some((c) => c.type === 'password'), all: JSON.stringify(controls.map((c) => [c.kind, c.name])) };
    } finally { await context.close(); }
  };
  const [signedIn, visitor] = await Promise.all([look(session), look(undefined)]);
  if (signedIn.asks && visitor.asks && signedIn.path === visitor.path) return 'signed-out';
  return signedIn.path === visitor.path && signedIn.all === visitor.all ? 'no-difference' : 'signed-in';
}
