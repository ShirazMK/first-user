// Loads every page with slow, failed and empty data.
import { crawl } from './explore.js';

export async function badNetwork(s) {
  const MESSAGE = /error|wrong|fail|try again|retry|unable|could ?n[o']t|can ?no?'?t|unavailable|offline|problem|sorry/i;
  const NOTHING = /\bno\b|nothing|empty|not found|yet|none|\b0\b|sorry/i;
  await crawl(s, async (url) => {
    const p = new URL(url).pathname; const usual = await s.text(); s.faulted = 0;
    const load = async (mode, words) => {
      s.fault = mode; s.budget--;
      await s.goto(url).catch(() => {}); await s.say(words); await s.page.waitForTimeout(1200);
    };
    await load('slow', 'Waits while data is slow');
    if (!s.faulted) { s.fault = null; return; } // page loads no data in the browser
    if (!await s.isLoading()) await s.find({ kind: 'no-loading', severity: 'medium', sure: false, title: 'No sign that data is loading on a slow connection', detail: 'Data had been requested but the page showed no loading message or indicator.', key: p });
    await load('fail', 'Gets an error instead of data');
    const text = await s.text();
    if (await s.isLoading()) await s.find({ kind: 'stuck-loading', severity: 'high', sure: true, title: 'Page keeps loading forever when data fails', detail: 'The data request failed, but the loading message never went away.', expected: 'Say what went wrong and offer a way to try again.', key: p });
    else if (!MESSAGE.test(text) || MESSAGE.test(usual)) { if (text !== usual) await s.find({ kind: 'silent-failure', severity: 'high', sure: false, title: 'Nothing tells people that data failed to load', detail: 'No error wording was found on the page after its data request failed.', expected: 'Say what went wrong and offer a way to try again.', key: p }); }
    await s.inspect();
    await load('empty', 'Gets an empty list');
    const empty = await s.text();
    if (empty !== usual && !NOTHING.test(empty)) await s.find({ kind: 'no-empty-state', severity: 'medium', sure: false, title: 'An empty list shows no explanation', detail: 'When the data came back empty, the page did not say that there is nothing to show.', key: p });
    await s.inspect();
    s.fault = null;
  });
}
