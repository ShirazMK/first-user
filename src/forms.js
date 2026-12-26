// Finds every form, including those that only appear after pressing a button.
import { correct, crawl, fieldsOf, plausible, tryFill } from './explore.js';
export { plausible, tryFill };

/** The form on screen that is sent with the same button as `first`. */
export async function readForm(s, first) {
  const cs = await s.controls(); const submit = cs.find((c) => c.submit && !c.disabled && c.name === first.name);
  return { submit, fields: submit ? fieldsOf(cs, submit.form) : [] };
}

/** Reports it when the last action sent exactly the same thing more than once. */
export async function reportRepeats(s, name) {
  const twice = s.writes.find((w, i) => s.writes.findIndex((x) => x.key === w.key) !== i);
  if (twice) await s.find({ kind: 'double-submit', severity: 'high', sure: true, title: `Pressing "${name}" twice quickly sends the form twice`, detail: twice.key.slice(0, 200), expected: 'Disable the button after the first click, or ignore repeats on the server. Otherwise people can end up with duplicate orders or messages.', key: twice.key.split(' ').slice(0, 2).join(' ') });
}

/** Sends a form once the normal way, to learn which values it accepts before trying anything unusual. */
async function learn(s, open, first) {
  const f = await readForm(s, first); const id = f.fields.map((c) => c.name).join() + first.name;
  if (!f.submit || !f.fields.length || s.run.learned.has(id)) return;
  s.run.learned.add(id);
  for (const c of f.fields) await tryFill(s, c, plausible(c));
  await s.click(f.submit); await correct(s, first.name);
  await open();
}

/** Calls `use(url, open, submit)` for each form. `open` brings a fresh copy of the form on screen. */
export async function eachForm(s, use, onPage = async () => {}) {
  const pressed = new Set();
  const onScreen = async () => { const seen = new Set(); return (await s.controls()).filter((c) => c.submit && !c.disabled && !seen.has(c.form) && seen.add(c.form)); };
  await crawl(s, async (url) => {
    await onPage(url);
    const plain = await onScreen();
    for (const form of plain) { await learn(s, () => s.goto(url), form); await use(url, () => s.goto(url), form); await s.goto(url); }
    // Many forms only appear after pressing a button, so look behind each one.
    for (const opener of (await s.controls()).filter((c) => c.kind === 'button' && !c.submit && !c.disabled)) {
      if (s.budget <= 0 || pressed.has(opener.name)) continue;
      pressed.add(opener.name); s.budget--;
      const open = async () => { await s.goto(url); const again = (await s.controls()).find((c) => c.name === opener.name && c.kind === 'button'); if (again) await s.click(again); };
      await open();
      for (const form of (await onScreen()).filter((x) => !plain.some((p) => p.name === x.name))) { await learn(s, open, form); await use(url, open, form); await open(); }
    }
  });
}
