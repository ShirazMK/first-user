// Submits empty forms, types nonsense and double-clicks.
import { eachForm, plausible, readForm, reportRepeats, tryFill } from './forms.js';

export async function careless(s) {
  const done = new Set();
  const typable = (c) => !['checkbox', 'radio', 'range', 'color', 'file'].includes(c.type) && !c.type.startsWith('select');

  /** Abuses one form. `open` brings a fresh copy of it on screen. */
  async function abuse(url, open, first) {
    const get = () => readForm(s, first);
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
    await reportRepeats(s, first.name);
    await s.inspect();
  }

  await eachForm(s, abuse);
}
