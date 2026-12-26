import path from 'node:path';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { installOverlay, listControls, inspectPage, loadingSigns } from './page-scripts.js';

const axeSource = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const RISKY = /\b(delete|remove account|close account|deactivate|pay|buy now|purchase|place order|subscribe|unsubscribe|log[ -]?out|sign[ -]?out|transfer|publish|send money|löschen|abmelden|bezahlen|kaufen|supprimer|déconnexion)\b/i;
const RISKY_LINK = /(^|[/_.-])(log-?_?out|sign-?_?out|delete|remove|unsubscribe)([/_.-]|$)/i;
const AXE_RULES = {
  'color-contrast': ['medium', 'Text is hard to read (not enough contrast)'],
  label: ['medium', 'Form field has no label'],
  'select-name': ['medium', 'Dropdown has no label'],
  'button-name': ['medium', 'Button has no name for screen readers'],
  'link-name': ['medium', 'Link has no name for screen readers'],
  'image-alt': ['low', 'Picture has no description for screen readers'],
  'target-size': ['low', 'Button or link is too small or crowded to tap easily'],
};
export const isLocal = (url) => /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(new URL(url).hostname) || /\.(local|test)$/.test(new URL(url).hostname);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = (p) => p.catch(() => {});

/** One simulated person using the site in one recorded browser window. */
export class Session {
  static async open(browser, run, persona) {
    const s = new Session();
    const viewport = persona.viewport ?? { width: 1280, height: 720 };
    Object.assign(s, { run, persona, origin: new URL(run.url).origin, steps: [], fault: null, counts: { requests: 0 }, writes: [], blocked: 0, pendingIssues: [], checked: new Set() });
    s.context = await browser.newContext({
      viewport, isMobile: !!persona.mobile, hasTouch: !!persona.mobile, serviceWorkers: 'block', acceptDownloads: false,
      storageState: run.session, recordVideo: { dir: path.join(run.out, 'videos'), size: viewport },
    });
    if (persona.clock) await s.context.clock.install(); // lets hours pass in seconds
    await s.context.addInitScript(installOverlay);
    await s.context.route('**/*', (r) => quiet(s.onRoute(r)));
    s.started = Date.now();
    s.page = await s.context.newPage();
    s.page.setDefaultTimeout(5000);
    s.listen();
    return s;
  }

  now() { return (Date.now() - this.started) / 1000; }

  async onRoute(route) {
    const req = route.request();
    const main = req.isNavigationRequest() && !req.frame().parentFrame();
    if (main && new URL(req.url()).origin !== this.origin) { this.leftSite = req.url(); return route.abort('aborted'); }
    const isData = ['fetch', 'xhr'].includes(req.resourceType());
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method())) {
      this.writes.push({ key: `${req.method()} ${req.url()} ${req.postData() ?? ''}`, at: Date.now() });
      if (!this.run.allowChanges) { this.blocked++; this.blockedAt = Date.now(); return route.abort('blockedbyclient'); }
    }
    if (isData && this.fault) {
      this.faulted = (this.faulted ?? 0) + 1;
      if (this.fault === 'fail') return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"simulated failure"}' });
      if (this.fault === 'slow') { await wait(6000); return route.continue(); }
      if (this.fault === 'empty') {
        const res = await route.fetch();
        try {
          const body = await res.json();
          const drain = (v) => Array.isArray(v) ? [] : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Array.isArray(x) ? [] : x])) : v;
          return route.fulfill({ response: res, json: drain(body) });
        } catch { return route.fulfill({ response: res }); }
      }
    }
    return route.continue();
  }

  // Failures we caused ourselves (blocked writes, simulated outages) must not be reported as bugs.
  excused() { return this.fault === 'fail' || (this.blockedAt && Date.now() - this.blockedAt < 3000); }

  listen() {
    const { page } = this;
    const issue = (f) => this.pendingIssues.push({ ...f, t: this.now(), step: this.steps.length });
    this.open = new Set();
    page.on('request', (r) => { this.counts.requests++; this.open.add(r); });
    page.on('requestfinished', (r) => this.open.delete(r));
    page.on('requestfailed', (r) => this.open.delete(r));
    page.on('pageerror', (e) => {
      // A crash is still a real bug when data failed to load, but not when we blocked a save.
      if (this.blockedAt && Date.now() - this.blockedAt < 3000) return;
      // Leaving a page cancels its requests; that is the test user's doing.
      if (this.interrupted && Date.now() - this.interrupted < 3000 && /fetch|abort|network|load failed/i.test(e.message)) return;
      issue({ kind: 'crash', severity: 'high', sure: true, title: `The page's code crashed: ${e.message.split('\n')[0].slice(0, 120)}`, detail: (this.fault ? `Happened while the "${this.fault}" data problem was simulated.\n` : '') + (e.stack ?? '').slice(0, 500), key: e.message });
    });
    page.on('console', (m) => {
      if (m.type() !== 'error' || this.excused() || /Failed to load resource|net::ERR_/.test(m.text())) return;
      issue({ kind: 'console-error', severity: 'low', sure: true, title: `Error logged by the page: ${m.text().slice(0, 120)}`, detail: m.text().slice(0, 500), key: m.text().slice(0, 100) });
    });
    page.on('response', (r) => {
      const req = r.request();
      if (r.status() < 400 || this.excused() || /favicon/.test(r.url()) || req.resourceType() === 'image') return;
      const doc = req.isNavigationRequest();
      issue({ kind: doc ? 'dead-page' : 'failed-request', severity: r.status() >= 500 || doc ? 'high' : 'medium', sure: true, title: doc ? `Link leads to an error page (${r.status()})` : `A request failed (${r.status()})`, detail: `${req.method()} ${r.url()}`, key: `${req.method()} ${r.url()}` });
    });
    page.on('dialog', (d) => { this.counts.requests++; this.note(`Pop-up said "${d.message().slice(0, 80)}"; dismissed it`); quiet(d.dismiss()); });
    page.on('popup', (p) => { this.counts.requests++; quiet(p.close()); });
  }

  note(text) { this.steps.push({ t: this.now(), text }); }

  async say(text) { this.note(text); await quiet(this.page.evaluate((t) => window.__firstUser?.say(t), `${this.persona.name}: ${text}`)); }

  async settle(ms = 350) {
    if (this.hurry) { await quiet(this.page.waitForLoadState('domcontentloaded', { timeout: 8000 })); return wait(60); }
    await quiet(this.page.waitForLoadState('domcontentloaded', { timeout: 8000 }));
    if (!this.fault) await quiet(this.page.waitForLoadState('networkidle', { timeout: 2500 }));
    await wait(ms);
    // Menus and pop-ups often fade in; look only once they have arrived.
    await quiet(this.page.evaluate(() => Promise.race([
      new Promise((r) => setTimeout(r, 1000)),
      Promise.allSettled(document.getAnimations().filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished)),
    ]).then(() => {})));
  }

  /** Records a problem, marking it on screen so it is visible in the video. */
  async find(f) {
    const at = f.t ?? this.now();
    const known = this.run.findings.get(`${f.kind}|${f.key ?? f.title}`);
    if (known) { if (!known.personas.includes(this.persona.name)) known.personas.push(this.persona.name); return; }
    const id = this.run.findings.size + 1;
    const finding = {
      id, kind: f.kind, severity: f.severity, sure: !!f.sure, title: f.title, detail: f.detail ?? '', expected: f.expected, url: this.page.url(),
      personas: [this.persona.name], video: this.persona.id, steps: this.steps.slice(-6, f.step ?? undefined).map((s) => s.text),
    };
    if (f.step) finding.steps = this.steps.slice(Math.max(0, f.step - 6), f.step).map((s) => s.text);
    this.run.findings.set(`${f.kind}|${f.key ?? f.title}`, finding);
    const rect = f.selector && await this.page.locator(f.selector).first().evaluate((el) => {
      el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };
    }, undefined, { timeout: 1000 }).catch(() => null);
    // Jump to the action that caused it, or to the red mark when the problem is something on screen.
    finding.t = Math.max(0, f.selector ? this.now() : at - 1.5);
    await quiet(this.page.evaluate(([r, t]) => { window.__firstUser?.mark(r); window.__firstUser?.say(t, true); }, [rect, `Problem ${id}: ${f.title}`]));
    await wait(200);
    finding.shot = `shots/${id}.png`;
    await this.page.screenshot({ path: path.join(this.run.out, finding.shot), timeout: 5000 }).catch(() => { finding.shot = null; });
    await wait(1100);
    await quiet(this.page.evaluate(() => { window.__firstUser?.mark(null); window.__firstUser?.say(''); }));
    this.run.log(`  ! ${f.title}`); this.run.progress?.({ found: f.title });
  }

  async flush() { while (this.pendingIssues.length) await this.find(this.pendingIssues.shift()); }

  /** Looks over the current page for visible problems. */
  async inspect() {
    await this.flush();
    for (const f of await this.page.evaluate(inspectPage).catch(() => [])) await this.find({ ...f, key: `${f.key}${f.kind === 'sideways-scroll' ? this.page.viewportSize().width : ''}` });
    const where = new URL(this.page.url()).pathname;
    if (this.checked.has(where)) return;
    this.checked.add(where);
    const rules = Object.keys(AXE_RULES).filter((r) => r !== 'target-size' || this.persona.mobile);
    const result = await this.page.evaluate(`(async()=>{${axeSource};return (await axe.run({exclude:['first-user-overlay']},{runOnly:{type:'rule',values:${JSON.stringify(rules)}},rules:{'target-size':{enabled:true}},resultTypes:['violations']})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target.join(' '),html:n.html}))}))})()`).catch((e) => { this.note(`Accessibility check could not run: ${e.message.slice(0, 80)}`); return []; });
    for (const v of result) {
      const html = v.nodes.map((n) => n.html.replace(/ data-fu-ref="\d+"/g, '').slice(0, 160));
      await this.find({ kind: v.id, severity: AXE_RULES[v.id][0], sure: true, title: AXE_RULES[v.id][1] + (v.nodes.length > 1 ? ` (${v.nodes.length} places)` : ''), detail: html.slice(0, 4).join('\n'), selector: v.nodes[0].target, key: v.nodes.map((n) => n.html.replace(/ (data-fu-ref|value|style|class)="[^"]*"/g, '')).join() });
    }
  }

  async goto(url) {
    const target = new URL(url, this.page.url() === 'about:blank' ? this.run.url : this.page.url());
    if (target.origin !== this.origin) throw new Error(`Staying on ${this.origin}; will not open ${target.origin}`);
    await this.page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await this.settle();
    this.run.visited.add(target.pathname);
    await this.say(`Opened ${target.pathname}`);
  }

  async controls() {
    const list = await this.page.evaluate(listControls);
    for (const c of list) if (this.run.numeric.has(c.name)) c.numeric = true; // learned from an earlier rejection
    return list;
  }
  /** The controls once nothing is loading and the screen has stopped changing (or after 3 seconds). */
  async steadyControls() {
    const end = Date.now() + 3000; let before = '';
    for (;;) {
      const now = await this.controls().catch(() => []); const look = JSON.stringify([this.page.url(), now.map((c) => [c.kind, c.name, c.disabled])]);
      if ((look === before && !this.open.size && now.length) || Date.now() > end) return now;
      before = look; await wait(70);
    }
  }

  text() { return this.page.evaluate(() => document.body.innerText).catch(() => ''); }
  /** What the site has stored in this browser, to notice saves that never reach a server. */
  saved() { return this.page.evaluate(() => JSON.stringify({ ...localStorage })).catch(() => ''); }
  isLoading() { return this.page.evaluate(loadingSigns).catch(() => false); }
  label(c) { return c.name ? `"${c.name}"` : `an unnamed ${c.kind}`; }

  mayPress(c) {
    // Opening a link can be enough to sign out or delete, whatever the link is called.
    const link = c.href && URL.canParse(c.href) ? new URL(c.href).pathname : '';
    if (this.run.allowRisky || !(RISKY.test(c.name) || RISKY_LINK.test(link))) return true;
    this.run.skipped.set(c.name || link, 'Looks irreversible (use --allow-risky to include it)');
    return false;
  }

  /** Clicks like a person would and reports what changed. */
  async click(c, { double = false } = {}) {
    if (!this.mayPress(c)) return { skipped: true };
    const loc = this.page.locator(`[data-fu-ref="${c.ref}"]`).first();
    await this.say(`${double ? 'Double-clicks' : 'Clicks'} ${this.label(c)}`);
    await quiet(loc.scrollIntoViewIfNeeded({ timeout: 1500 }));
    const b = await loc.boundingBox({ timeout: 1000 }).catch(() => null);
    if (b) await quiet(this.page.evaluate(([x, y]) => window.__firstUser?.point(x, y), [b.x + b.width / 2, b.y + b.height / 2]));
    await wait(this.hurry ? 40 : 300);
    const probe = () => this.page.evaluate(() => window.__firstUser?.state()).catch(() => null);
    const before = await probe(); const requests = this.counts.requests; this.leftSite = null;
    try { if (double) await loc.dblclick({ timeout: 2500, noWaitAfter: true }); else await loc.click({ timeout: 2500, noWaitAfter: true }); }
    catch (e) {
      const cover = /<([^>]+)>.*?intercepts pointer events/.exec(e.message)?.[1];
      return { failed: true, covered: cover, message: e.message.split('\n')[0] };
    }
    await this.settle();
    const after = await probe();
    this.run.visited.add(new URL(this.page.url()).pathname);
    const changed = !before || !after || after.url !== before.url || after.activity !== before.activity || Math.abs(after.scroll - before.scroll) > 5 || this.counts.requests !== requests || !!this.leftSite;
    const crashed = this.pendingIssues.some((i) => i.kind === 'crash' || i.kind === 'console-error');
    await this.flush();
    return { changed, crashed, navigated: !!before && !!after && after.url !== before.url, leftSite: this.leftSite };
  }

  /** Lets time pass for the page. Timers that run on a server are not affected. */
  async fastForward(ms, label) {
    await this.say(`Lets ${label} pass`);
    await wait(500);
    // Running every timer is the most faithful; for long waits, jumping is fast enough to be usable.
    if (ms <= 30 * 60_000) await this.page.clock.runFor(ms); else await this.page.clock.fastForward(ms);
    await this.settle(700);
    await this.flush();
  }

  async fill(c, value) {
    const loc = this.page.locator(`[data-fu-ref="${c.ref}"]`).first();
    await this.say(value === '' ? `Leaves ${this.label(c)} empty` : `Fills in ${this.label(c)}`);
    const opts = { timeout: 1500 };
    if (c.type === 'checkbox' || c.type === 'radio') return loc.setChecked(c.type === 'radio' || !!value, opts);
    if (c.type.startsWith('select')) return loc.selectOption({ label: value || c.options.at(-1) }, opts);
    if (c.type === 'file') return;
    return loc.fill(String(value), opts);
  }

  async close() {
    const video = this.page.video();
    await wait(400);
    await this.context.close();
    const file = `videos/${this.persona.id}.webm`;
    fs.renameSync(await video.path(), path.join(this.run.out, file));
    return { id: this.persona.id, name: this.persona.name, about: this.persona.about, file, steps: this.steps, blocked: this.blocked };
  }
}
