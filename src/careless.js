// Submits empty forms, types nonsense and double-clicks.
import { crawl, fieldsOf, plausible, tryFill } from './explore.js';

export async function careless(s) {
  const done = new Set(); const pressed = new Set();
  const typable = (c) => !['checkbox', 'radio', 'range', 'color', 'file'].includes(c.type) && !c.type.startsWith('select');

  /** Abuses one form. `open` brings a fresh copy of it on screen. */
  async function abuse(url, open, first) {
    const get = async () => {
      const cs = await s.controls(); const submit = cs.find((c) => c.submit && !c.disabled && c.name === first.name);
      return { submit, fields: submit ? fieldsOf(cs, submit.form) : [] };
    };
    let f = await get(); const typed = f.fields.filter(typable);
    const sig = f.fields.map((c) => c.name).join() + first.name;
    if (!typed.length || done.has(sig)) return;
    done.add(sig); s.budget -= 3;

    for (const c of typed) await tryFill(s, c, '');
    let before = await s.saved(); s.writes.length = 0;
    await s.click(f.submit);
    if (s.writes.length || await s.saved() !== before) await s.find({ kind: 'empty-form', severity: 'high', sure: false, title: `Form "${first.name}" is accepted even when every field is empty`, detail: `Empty fields: ${typed.map((c) => c.name).join(', ')}`, expected: 'Tell the person which fields are missing.', key: sig });
    await s.inspect();

    await open(); f = await get(); if (!f.submit) return;
    for (const c of f.fields) await tryFill(s, c, ['text', 'textarea', 'search'].includes(c.type) ? 'Ünïcode 😀 <b>O\'Brien</b> ' + 'verylongword'.repeat(20) : plausible(c));
    await s.click(f.submit); await s.inspect();

    await open(); f = await get(); if (!f.submit) return;
    for (const c of f.fields) await tryFill(s, c, plausible(c));
    s.writes.length = 0;
    await s.click(f.submit, { double: true });
    const twice = s.writes.find((w, i) => s.writes.findIndex((x) => x.key === w.key) !== i);
    if (twice) await s.find({ kind: 'double-submit', severity: 'high', sure: true, title: `Double-clicking "${first.name}" sends the form twice`, detail: twice.key.slice(0, 200), expected: 'Disable the button after the first click, or ignore repeats on the server. Otherwise people can end up with duplicate orders or messages.', key: sig });
    await s.inspect();
  }

  const onScreen = async () => { const seen = new Set(); return (await s.controls()).filter((c) => c.submit && !c.disabled && !seen.has(c.form) && seen.add(c.form)); };
  await crawl(s, async (url) => {
    const plain = await onScreen();
    for (const form of plain) { await abuse(url, () => s.goto(url), form); await s.goto(url); }
    // Many forms only appear after pressing a button, so look behind each one.
    for (const opener of (await s.controls()).filter((c) => c.kind === 'button' && !c.submit && !c.disabled)) {
      if (s.budget <= 0 || pressed.has(opener.name)) continue;
      pressed.add(opener.name); s.budget--;
      const open = async () => { await s.goto(url); const again = (await s.controls()).find((c) => c.name === opener.name && c.kind === 'button'); if (again) await s.click(again); };
      await open();
      for (const form of (await onScreen()).filter((x) => !plain.some((p) => p.name === x.name))) { await abuse(url, open, form); await open(); }
    }
  });
}
