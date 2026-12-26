// Test users with a temperament. Each one's habits bring out a different kind of problem.
import { eachForm, plausible, readForm, reportRepeats, tryFill } from './forms.js';

/** Repeatable random numbers, so a kid's choices can be played again. */
function random(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}
const JUNK = ['asdfgh', '!!!', '99999', '-1', '😀😀😀', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', ' ', '0'];

export async function kid(s) {
  const next = random(s.run.seed); const pick = (list) => list[Math.floor(next() * list.length)];
  await s.goto(s.run.url);
  s.hurry = true;
  for (let i = 1; i <= s.run.steps; i++) {
    const roll = next();
    const all = (await s.steadyControls()).filter((c) => !c.disabled && c.type !== 'file');
    if (!all.length) await s.goto(s.run.url).catch(() => {});
    else if (roll < 0.06) { await s.say('Goes back'); await s.page.goBack({ timeout: 3000 }).catch(() => {}); if (s.page.url() === 'about:blank') await s.goto(s.run.url); }
    else {
      const c = pick(all);
      if (c.kind === 'field') await s.fill(c, c.type.startsWith('select') ? pick(c.options) : pick(JUNK)).catch(() => {});
      else await s.click(c);
    }
    if (i % 8 === 0) { s.hurry = false; await s.settle(); await s.inspect(); s.hurry = true; }
  }
}

export async function impatient(s) {
  await eachForm(s, async (url, open, first) => {
    const f = await readForm(s, first); if (!f.fields.length) return;
    s.budget -= 2;
    for (const c of f.fields) await tryFill(s, c, plausible(c));
    const b = await s.page.locator(`[data-fu-ref="${f.submit.ref}"]`).boundingBox({ timeout: 1000 }).catch(() => null);
    if (!b || !s.mayPress(f.submit)) return;
    s.writes.length = 0;
    await s.say(`Presses "${first.name}" again and again`);
    for (let i = 0; i < 3; i++) { await s.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await s.page.waitForTimeout(90); }
    await s.settle();
    await reportRepeats(s, first.name);
    await s.inspect();
  }, async (url) => {
    // Presses buttons while the data is still on its way.
    s.fault = 'slow'; s.hurry = true; s.faulted = 0;
    await s.goto(url).catch(() => {});
    for (const c of (await s.controls()).filter((x) => x.kind === 'button' && !x.submit && !x.disabled).slice(0, 5)) if (s.faulted) await s.click(c);
    s.fault = null;
    // Reloads and goes back before the page is ready.
    s.interrupted = Date.now();
    await s.say('Reloads before the page is ready');
    await s.page.reload({ waitUntil: 'commit' }).catch(() => {});
    await s.page.reload({ waitUntil: 'commit' }).catch(() => {});
    s.hurry = false;
    await s.goto(url).catch(() => {});
    await s.inspect();
  });
}

/** Which of these texts are shown as an entry in a list or table (not just in a "thank you" message). */
const listed = (s, texts) => s.page.evaluate((ts) => {
  const rows = [...document.querySelectorAll('li,tr,article,[role=listitem],[role=row]')].filter((e) => e.checkVisibility()).map((e) => e.innerText);
  return ts.filter((t) => rows.some((r) => r.includes(t)));
}, texts).catch(() => []);

/** Fills in a form properly, with `text` in its first free-text field, and sends it. */
async function add(s, first, text) {
  const f = await readForm(s, first); const main = f.fields.find((c) => ['text', 'textarea'].includes(c.type) && !/e-?mail|phone|date|search/i.test(c.name));
  if (!main) return false;
  for (const c of f.fields) await tryFill(s, c, c === main ? text : plausible(c));
  return !(await s.click(f.submit)).skipped;
}

export async function careful(s) {
  await eachForm(s, async (url, open, first) => {
    s.budget -= 2;
    const text = `Careful entry ${s.budget}`;
    if (!await add(s, first, text)) return;
    await s.inspect();
    if (!(await listed(s, [text])).length) return;
    await s.say('Refreshes to check that it was saved');
    await s.goto(url); await s.settle(800);
    if (!s.blocked && !(await listed(s, [text])).length) await s.find({ kind: 'lost-on-refresh', severity: 'high', sure: false, title: `What was added with "${first.name}" is gone after a refresh`, detail: `"${text}" was in the list, and missing after reloading the page.`, expected: 'Keep it, or say that it is not saved.', key: first.name });
  });
}

export async function heavy(s) {
  const MANY = 8;
  await eachForm(s, async (url, open, first) => {
    const texts = Array.from({ length: MANY }, (_, i) => `Heavy entry ${s.budget}-${i + 1}`);
    s.budget -= 4;
    for (const [i, text] of texts.entries()) {
      if (!(await readForm(s, first)).submit) await open();
      if (!await add(s, first, text)) return;
      if (i === 1 && !(await listed(s, texts)).length) return; // this form doesn't build a list
    }
    await s.settle(600);
    const there = await listed(s, texts);
    if (there.length > 1 && there.length < MANY) await s.find({ kind: 'entries-missing', severity: 'high', sure: false, title: `Only ${there.length} of ${MANY} things added with "${first.name}" are shown`, detail: `Missing: ${texts.filter((t) => !there.includes(t)).join(', ')}`, expected: 'Show all of them, or say that there is a limit.', key: first.name });
    await s.inspect();
  });
}
