import fs from 'node:fs';
import path from 'node:path';
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ORDER = { high: 0, medium: 1, low: 2 };
const LEVEL = { high: 'Fix before release', medium: 'Should fix', low: 'Minor' };

export function writeReport(run, sessions) {
  const findings = [...run.findings.values()].sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || b.sure - a.sure || a.id - b.id);
  const visited = [...run.visited].sort();
  const missed = [...run.unseen].filter((u) => !run.visited.has(u));
  const data = { url: run.url, date: new Date().toISOString(), findings, sessions, visited, notVisited: missed, rules: run.rules, seed: run.seed, login: run.login ?? null, skipped: Object.fromEntries(run.skipped) };
  fs.writeFileSync(path.join(run.out, 'report.json'), JSON.stringify(data, null, 2));
  const n = (s) => findings.filter((f) => f.severity === s).length;
  const blocked = sessions.reduce((a, s) => a + s.blocked, 0);

  const item = (f) => `<li id="p${f.id}" class="${f.severity}">
<h3>${f.id}. ${e(f.title)}</h3>
<p class="meta"><b>${LEVEL[f.severity]}</b> · ${f.sure ? 'Confirmed' : 'Possible, please check'} · ${e(f.personas.join(', '))} · <a href="${e(f.url)}">${e(new URL(f.url, run.url).pathname)}</a></p>
<button data-v="${e(f.video)}" data-t="${f.t.toFixed(1)}">Watch it happen (${clock(f.t)})</button>
<details><summary>Details and steps</summary>${f.detail ? `<pre>${e(f.detail)}</pre>` : ''}${f.expected ? `<p><b>Better:</b> ${e(f.expected)}</p>` : ''}
<ol>${f.steps.map((s) => `<li>${e(s)}</li>`).join('')}</ol>${f.shot ? `<img loading="lazy" src="${f.shot}" alt="Screen when problem ${f.id} was found">` : ''}</details></li>`;

  fs.writeFileSync(path.join(run.out, 'report.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test report: ${e(new URL(run.url).host)}</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#f7f8fa,#14181e);--card:light-dark(#fff,#1d232b);--ink:light-dark(#18202a,#e8ecf1);--soft:light-dark(#566273,#a3afbd);--line:light-dark(#dce1e8,#333c48);--go:light-dark(#1b5fd0,#7fb0ff);--high:light-dark(#b3201c,#ff8a80);--medium:light-dark(#8a5300,#f0b35a);--low:light-dark(#566273,#a3afbd)}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}main{max-width:1280px;margin:auto;padding:28px 20px 60px}
h1{font-size:1.7rem;line-height:1.25;margin:0 0 4px;text-wrap:balance}h2{font-size:1.2rem;margin:32px 0 10px}h3{font-size:1.02rem;margin:0;overflow-wrap:anywhere}a{color:var(--go)}
.cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:28px;align-items:start}.player{position:sticky;top:16px}video{width:100%;max-height:68vh;background:#000;border-radius:8px}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}button{font:inherit;font-size:.92rem;padding:6px 12px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--go);cursor:pointer}button[aria-pressed=true]{background:var(--go);color:var(--card);border-color:var(--go)}:focus-visible{outline:3px solid var(--go);outline-offset:2px}
ul.found{list-style:none;padding:0;margin:0;display:grid;gap:12px}ul.found>li{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px 16px}.meta{color:var(--soft);font-size:.88rem;margin:4px 0 10px}.high .meta b{color:var(--high)}.medium .meta b{color:var(--medium)}
details{margin-top:10px}summary{cursor:pointer;color:var(--soft)}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.82rem;background:var(--bg);padding:10px;border-radius:6px}img{max-width:100%;max-height:420px;border:1px solid var(--line);border-radius:6px}.soft{color:var(--soft)}
@media(max-width:860px){.cols{grid-template-columns:minmax(0,1fr)}.player{top:0;background:var(--bg);padding:8px 0;z-index:1;order:-1}video{max-height:38vh}}
</style><main><h1>${findings.length ? `${findings.length} problem${findings.length > 1 ? 's' : ''} found` : 'No problems found'} on ${e(new URL(run.url).host)}</h1>
<p class="soft">${n('high')} to fix before release, ${n('medium')} that should be fixed, ${n('low')} minor. ${sessions.length} test users, ${visited.length} pages. ${e(new Date().toLocaleString('en', { dateStyle: 'long', timeStyle: 'short' }))}.</p>
${run.login ? `<p>${run.login === 'signed-in' ? 'The test users were signed in, so the videos and pictures can show what is in that account. Check before you share this report.' : '<b>Please check the login:</b> this page looked the same with and without the saved login, so the test users may not have been signed in.'}</p>` : ''}
${blocked ? `<p>To protect the live site, ${blocked} attempt${blocked > 1 ? 's' : ''} to save or send data ${blocked > 1 ? 'were' : 'was'} blocked. What happens after sending was not tested. Run with <code>--allow-changes</code> on a test copy to include it.</p>` : ''}
<div class="cols"><section><ul class="found">${findings.map(item).join('') || '<li>Nothing was found in what was tested. See below for what that covers.</li>'}</ul></section>
<section class="player"><div class="tabs">${sessions.map((s) => `<button data-v="${e(s.id)}" data-t="0">${e(s.name)}</button>`).join('')}</div><video controls preload="auto"></video><p class="soft" id="about"></p></section></div>
${run.rules.length ? `<h2>Rules</h2><ul>${run.rules.map((r) => `<li><b>${r.problem ? 'Not checked' : r.held ? 'Holds' : r.status === 'approved' ? 'Broken' : 'Needs your decision'}:</b> ${e(r.rule)} <span class="soft">(${e(r.id)}${r.problem ? `: ${e(r.problem)}` : ''})</span></li>`).join('')}</ul>
${run.rules.some((r) => r.status === 'suggested') ? '<p>For each suggested rule, decide whether the app should follow it: run the command with <code>--rules &lt;file&gt; --approve &lt;name&gt;</code> or <code>--reject &lt;name&gt;</code>. Rejected rules are not checked again.</p>' : ''}` : ''}
<h2>What was tested</h2><ul>${visited.map((v) => `<li>${e(v)}</li>`).join('')}</ul>
${sessions.some((s) => s.id === 'kid') ? `<p class="soft">To repeat the kid's exact choices, run with <code>--users kid --seed ${run.seed}</code>.</p>` : ''}
<h2>What was not tested</h2><ul>${missed.map((v) => `<li>${e(v)}: ran out of actions</li>`).join('')}${[...run.skipped].map(([k, v]) => `<li>"${e(k)}": ${e(v)}</li>`).join('')}<li>Other websites this one links to, embedded frames, and anything behind a login unless one was supplied</li></ul>
${sessions.filter((s) => s.summary).map((s) => `<h2>${e(s.name)}'s notes</h2><p>${e(s.summary)}</p>`).join('')}
<script>const S=${JSON.stringify(Object.fromEntries(sessions.map((s) => [s.id, { file: s.file, about: s.about }]))).replace(/</g, '\\u003c')};
const v=document.querySelector('video');let cur;
function show(id,t,play){const go=()=>{v.currentTime=+t;if(play)v.play().catch(()=>{})};if(cur!==id){cur=id;v.src=S[id].file;v.addEventListener('loadedmetadata',go,{once:true});document.getElementById('about').textContent=S[id].about}else go();
document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===id))}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(b)show(b.dataset.v,b.dataset.t,true)});
const first=Object.keys(S)[0];if(first)show(first,0,false)</script></main></html>`);
  return data;
}
