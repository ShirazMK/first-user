// Follows fixed habits: opens every page it can reach and tries every button and form once.
const pattern = (u) => { const x = new URL(u); return x.pathname.replace(/\/\d+(?=\/|$)/g, '/#') + (x.search ? '?' + [...x.searchParams.keys()].join('&') : ''); };

export function plausible(c) {
  const n = `${c.name} ${c.type}`.toLowerCase();
  if (c.type.startsWith('select')) return c.options.at(-1);
  const example = /^(?:e\.?\s?g\.?|for example|such as|z\.?\s?b\.?|ex\.?)[:,]?\s*(.+?)\.{0,3}$/i.exec(c.hint ?? '')?.[1];
  if (example && ['text', 'number', 'search'].includes(c.type)) return example;
  if (c.type === 'email' || /e-?mail/.test(n)) return 'sam.tester@example.com';
  if (c.type === 'password') return 'Test-pass-123!';
  if (c.type === 'tel' || /phone/.test(n)) return '5550100';
  if (c.numeric || c.type === 'number' || c.type === 'range' || /quantity|\bage\b/.test(n)) return '2';
  if (c.type === 'date') return '2030-01-15';
  if (c.type === 'time') return '10:30';
  if (c.type === 'month') return '2030-01';
  if (c.type === 'week') return '2030-W03';
  if (c.type === 'datetime-local') return '2030-01-15T10:30';
  if (c.type === 'color') return '#336699';
  if (c.type === 'url') return 'https://example.com';
  if (c.type === 'checkbox') return 'on';
  return /name/.test(n) ? 'Sam Tester' : 'Test';
}

export const fieldsOf = (controls, form) => controls.filter((c) => c.kind === 'field' && c.form === form && !c.disabled);
export const tryFill = (s, c, v) => s.fill(c, v).catch(() => s.note(`Could not fill in ${s.label(c)}`));

/** After sending a form: corrects what was rejected and sends it again. Returns the names still rejected. */
export async function correct(s, name) {
  const look = async () => {
    const cs = await s.controls().catch(() => []); const submit = cs.find((c) => c.submit && !c.disabled && c.name === name);
    return { submit, bad: submit ? fieldsOf(cs, submit.form).filter((c) => c.rejected) : [] };
  };
  let { submit, bad } = await look();
  if (!bad.length) return [];
  s.note(`Was told to correct: ${bad.map((c) => c.name).join(', ')}`);
  for (const c of bad) { if (c.type === 'text') { s.run.numeric.add(c.name); c.numeric = true; } await tryFill(s, c, plausible(c)); }
  await s.click(submit);
  ({ bad } = await look());
  if (bad.length) s.run.skipped.set(`Form "${name}"`, `Could not be filled in correctly (${bad.map((c) => c.name).join(', ')}), so what happens after sending it was not tested`);
  return bad.map((c) => c.name);
}

/** Visits pages and calls `each` on every one, collecting links along the way. */
export async function crawl(s, each) {
  const queue = [s.run.url]; const seen = new Map();
  while (queue.length && s.budget > 0) {
    const url = queue.shift(); const p = pattern(url);
    if ((seen.get(p) ?? 0) >= (p.includes('#') ? 2 : 1)) continue;
    seen.set(p, (seen.get(p) ?? 0) + 1);
    try { await s.goto(url); } catch (e) { await s.find({ kind: 'no-open', severity: 'high', sure: true, title: 'Page could not be opened', detail: `${url}\n${e.message.split('\n')[0]}`, key: url }); continue; }
    s.budget--;
    const links = await s.controls().catch(() => []);
    await each(url);
    for (const c of [...links, ...await s.controls().catch(() => [])]) {
      if (c.href && new URL(c.href).origin === s.origin && s.mayPress(c) && !/\.(pdf|zip|png|jpe?g|svg|csv|xml)$/i.test(new URL(c.href).pathname)) queue.push(c.href.split('#')[0]);
    }
  }
  for (const u of queue) if (!seen.has(pattern(u))) s.run.unseen.add(new URL(u).pathname);
}

export async function explore(s) {
  const used = new Set();
  const key = (c) => `${c.kind}|${c.name}|${c.type}`;
  // Lists repeat the same button for every row ("Edit A", "Edit B"); trying two of them is enough.
  const group = (c) => `${c.kind}|${c.type}|${c.name.split(' ')[0]}`; const tried = new Map();
  await crawl(s, async (url) => {
    await s.inspect();
    // Controls that just appeared (an opened menu or pop-up) come first, before they are closed again.
    let since = new Map(); let round = 0; let last = null;
    const seen = new Map(); const reopened = new Map(); // what each button revealed, to go back for anything not tried yet
    while (s.budget > 0) {
      const controls = await s.controls(); round++;
      const id = (c) => `${c.ref}|${c.name}`;
      if (!controls.some((c) => since.has(id(c)))) since = new Map();
      for (const c of controls) {
        if (!since.has(id(c))) since.set(id(c), round);
        if (!seen.has(key(c))) seen.set(key(c), { c, opener: last });
      }
      const size = new Map(); for (const c of controls) size.set(group(c), (size.get(group(c)) ?? 0) + 1);
      const wanted = (c) => !c.disabled && c.type !== 'reset' && c.type !== 'file' && !used.has(key(c)) && !(size.get(group(c)) > 3 && tried.get(group(c)) >= 2) && (c.kind === 'button' || (c.kind === 'field' && c.form < 0));
      const closes = (c) => /^(close|cancel|dismiss|done|[×✕x]$)/i.test(c.name);
      const next = controls.filter(wanted)
        .sort((x, y) => since.get(id(y)) - since.get(id(x)) || closes(x) - closes(y) || x.submit - y.submit)[0];
      if (!next) {
        const left = [...seen.values()].find(({ c, opener }) => opener && wanted(c) && (reopened.get(opener) ?? 0) < 3 && controls.some((x) => key(x) === opener));
        if (!left) break;
        reopened.set(left.opener, (reopened.get(left.opener) ?? 0) + 1); s.budget--;
        last = left.opener;
        await press(s, controls.find((x) => key(x) === left.opener), url);
        continue;
      }
      last = key(next);
      used.add(key(next)); s.budget--;
      tried.set(group(next), (tried.get(group(next)) ?? 0) + 1);
      if (next.kind === 'field') { await tryFill(s, next, plausible(next)); await s.settle(); await s.inspect(); continue; }
      if (next.submit) for (const c of fieldsOf(controls, next.form)) await tryFill(s, c, plausible(c));
      const r = await press(s, next, url);
      if (next.submit) await correct(s, next.name);
      if (r.changed) await s.inspect();
      if (r.navigated) await reopen(s, url);
    }
  });
}

async function reopen(s, url) { if (s.page.url() !== url || s.persona.mobile) await s.goto(url).catch(() => {}); }

async function press(s, c, url) {
  let r = await s.click(c);
  if (r.failed) {
    // An open dialog may rightly cover the page, so try again from a fresh one before calling it a bug.
    // Closing it with Escape keeps the page as it was; reloading is the fallback.
    const same = async () => (await s.controls()).find((x) => x.name === c.name && x.type === c.type);
    await s.page.keyboard.press('Escape').catch(() => {}); await s.settle();
    let again = await same();
    if (again) { r = await s.click(again); if (!r.failed) return r; }
    await s.goto(url).catch(() => {});
    again = await same();
    if (!again) return r;
    r = await s.click(again);
    if (r.covered) await s.find({ kind: 'covered', severity: 'high', sure: true, title: `${s.label(c)} can't be pressed because something covers it`, detail: `Covered by <${r.covered.slice(0, 120)}>`, selector: `[data-fu-ref="${again.ref}"]`, key: c.name + new URL(url).pathname });
  } else if (!r.skipped && !r.changed && !r.crashed) {
    await s.find({ kind: 'dead-button', severity: 'medium', sure: false, title: `Nothing seems to happen when pressing ${s.label(c)}`, detail: 'No change on screen, no request and no new page.', selector: `[data-fu-ref="${c.ref}"]`, key: c.name });
  }
  return r;
}
