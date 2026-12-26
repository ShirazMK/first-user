const HELPER = 'http://127.0.0.1:4747';
const $ = (id) => document.getElementById(id);
const STATES = { waiting: 'Waiting', testing: 'Testing now', done: 'Done' };
let page = null; let dismissed = null;

async function ask(path, body) {
  const res = await fetch(HELPER + path, { method: body ? 'POST' : 'GET', headers: { 'x-first-user': '1' }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error), { answered: true });
  return data;
}

const show = (id) => { for (const s of ['offline', 'setup', 'progress']) $(s).hidden = s !== id; };
const fail = (text) => { $('error').textContent = text ?? ''; $('error').hidden = !text; };
const chosen = () => [...document.querySelectorAll('#users input:checked')].map((i) => i.value);

function countUsers() {
  const n = chosen().length; const all = document.querySelectorAll('#users input').length;
  $('chosen').textContent = n === all ? `All ${all} test users` : `${n} of ${all} test users`;
  $('start').disabled = !n || !page;
}

function setup(users, hasLogin) {
  $('login').hidden = !hasLogin; $('no-login').hidden = !page || hasLogin;
  if (!$('users').children.length) {
    for (const u of users) {
      const label = document.createElement('label'); const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: u.id, checked: true });
      const name = document.createElement('span'); name.textContent = u.name;
      const about = document.createElement('span'); about.textContent = u.about;
      label.append(box, name, about); $('users').append(label);
    }
  }
  $('site').textContent = page ? page.host + (page.pathname === '/' ? '' : page.pathname) : 'This page can’t be tested';
  // Keep in step with isLocal in src/session.js, which decides whether forms are really sent.
  const local = page && (/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(page.hostname) || /\.(local|test)$/.test(page.hostname));
  $('note').textContent = !page ? 'Open a website first, then press the First User button again.'
    : local ? 'Forms will really be sent, because this site runs on your computer.'
    : 'Nothing is saved or sent on this live site. Only test sites you are allowed to test.';
  countUsers(); show('setup');
}

function progress(job) {
  $('state').textContent = { testing: 'Testing…', done: job.found.length ? `${job.found.length} problem${job.found.length > 1 ? 's' : ''} found` : 'No problems found', failed: 'The test stopped' }[job.state];
  $('tested').textContent = new URL(job.url).host;
  $('people').replaceChildren(...job.people.map((p) => {
    const li = document.createElement('li'); const state = document.createElement('span');
    state.textContent = STATES[p.state]; li.append(p.name, state); return li;
  }));
  const last = job.found.at(-1);
  $('found').textContent = job.state === 'testing' ? (last ? `${job.found.length} found so far. Latest: ${last}` : 'You can close this window; the test keeps going.')
    : job.state === 'failed' ? job.error : job.incomplete ? 'Some test users stopped early. The report says why.' : '';
  $('open').hidden = job.state !== 'done'; $('again').hidden = job.state === 'testing';
  $('open').onclick = () => chrome.tabs.create({ url: HELPER + job.report });
  $('again').onclick = () => { dismissed = job.id; refresh(); };
  show('progress');
}

async function refresh() {
  try {
    const { users, current, hasLogin } = await ask(`/status?url=${encodeURIComponent(page?.href ?? '')}`);
    if (current && current.id !== dismissed) progress(current); else setup(users, hasLogin);
  } catch (e) { if (e.answered) fail(e.message); else show('offline'); }
}

$('users').addEventListener('change', countUsers);
$('copy').addEventListener('click', async () => { await navigator.clipboard.writeText('npm start'); $('copy').textContent = 'Copied'; });
$('setup').addEventListener('submit', async (e) => {
  e.preventDefault(); $('start').disabled = true; fail();
  try { progress(await ask('/tests', { url: page.href, users: chosen(), signedIn: !$('login').hidden && $('signed-in').checked })); } catch (err) { if (err.answered) { fail(err.message); countUsers(); } else show('offline'); }
});

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (/^https?:/.test(tab?.url ?? '')) { page = new URL(tab.url); page.hash = ''; }
  await refresh();
  setInterval(() => { if ($('setup').hidden) refresh(); }, 1000);
})();
