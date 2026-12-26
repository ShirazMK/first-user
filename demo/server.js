// A small shop with bugs planted on purpose, and a clean version of it with none.
import http from 'node:http';
const css = `body{font:16px/1.5 system-ui;margin:0;color:#222;background:#fff}header,main{padding:16px 24px}header{background:#234;display:flex;gap:20px}header a{color:#fff;padding:6px}button{padding:10px 16px;font:inherit}.item{border:1px solid #ccc;padding:12px;margin:12px 0}label{display:block;margin:12px 0}input{padding:8px;font:inherit;max-width:100%}dialog{max-width:90vw}`;
const layout = (title, body, nav = '') => `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${css}</style><header><a href="/">Shop</a><a href="/checkout">Checkout</a><a href="/notes">Notes</a>${nav}</header><main><h1>${title}</h1>${body}</main></html>`;
const buggy = {
  '/': layout('Mug shop', `<img src="/missing.png" alt="Blue mug" width="120" height="80"><p style="color:#bbb">Free delivery this week</p><div id="list">Loading…</div>
<button onclick="void 0">Save for later</button> <button onclick="openGuide()">Size guide</button> <button onclick="d.showModal()">About us</button><dialog id="d"><p>We sell mugs.</p><button onclick="d.close()">Close</button></dialog>
<script>fetch('/api/mugs').then(r=>r.json()).then(m=>{list.innerHTML=m.map(x=>'<div class=item><a href="/mug/'+x.id+'">'+x.name+'</a></div>').join('')})</script>`, '<a href="/returns">Returns</a>'),
  '/mug/1': layout('Blue mug', '<p>Price: $NaN</p><table style="width:700px"><tr><td>Height</td><td>10 cm</td></tr></table>'),
  '/mug/2': layout('Red mug', `<p>Price: $12</p><button onclick="m.hidden=!m.hidden">Colours</button><ul id="m" role="listbox" aria-label="Colours" hidden style="position:absolute;left:-20px;margin:0;padding:8px;width:200px;background:#eee"><li role="option" style="padding:8px 30px" onclick="m.hidden=true">Red</li></ul>`),
  '/checkout': layout('Checkout', `<form id="f"><label>Full name <input name="name"></label><label>Email <input name="email"></label><input name="note"><button>Send order</button></form><p id="ok"></p><button onclick="ok.textContent='Code applied'">Apply code</button><div style="position:fixed;left:0;right:0;bottom:0;height:78vh;background:#eee;display:none" class="chat">Chat with us</div><style>@media(max-width:500px){.chat{display:block!important}}</style>
<script>f.onsubmit=e=>{e.preventDefault();fetch('/api/orders',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(f)))}).then(()=>ok.textContent='Thanks!')}</script>`),
};
const clean = {
  '/': layout('Mug shop', `<img src="/mug.svg" alt="Blue mug" width="120" height="80"><p>Free delivery this week</p><div id="list">Loading…</div><button onclick="d.showModal()">About us</button> <a href="https://example.com">Our partner</a><dialog id="d"><p>We sell mugs.</p><button onclick="d.close()">Close</button></dialog>
<script>fetch('/api/mugs').then(r=>{if(!r.ok)throw 0;return r.json()}).then(m=>{list.innerHTML=m.length?m.map(x=>'<div class=item><a href="/mug/'+x.id+'">'+x.name+'</a></div>').join(''):'There are no mugs yet.'}).catch(()=>{list.textContent='Something went wrong. Please try again.'})</script>`),
  '/mug/1': layout('Blue mug', '<p>Price: $10</p>'), '/mug/2': layout('Red mug', '<p>Price: $12</p>'),
  '/checkout': layout('Checkout', `<form id="f"><label>Full name <input name="name" required maxlength="80"></label><label>Email <input type="email" name="email" required></label><button id="b">Send order</button></form><p id="ok" style="overflow-wrap:anywhere"></p>
<script>f.onsubmit=e=>{e.preventDefault();b.disabled=true;fetch('/api/orders',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(f)))}).then(()=>{ok.textContent='Thanks, '+f.name.value})}</script>`),
};
// Not linked from the shop: a timer to try rules on. In the buggy one, any pause uses up the only pause.
const timer = (pauses) => layout('Timer', `<p id="t">25:00</p><button id="b">Start</button><script>let left=1500,run=false,used=0;b.onclick=()=>{if(run)used++;run=!run;draw()};
function draw(){t.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');b.textContent=run?(used>=${pauses}?'No pauses left':'Pause'):'Start';b.disabled=run&&used>=${pauses}}setInterval(()=>{if(run&&left)left--;draw()},1000)</script>`);
// Notes: the buggy one forgets everything on refresh and silently keeps only five. Its "Surprise me" crashes until the mugs have loaded.
const notes = (keep, add) => layout('Notes', `<form id="f"><label>Note <input name="note" required maxlength="60"></label><button>Add note</button></form><ul id="u"></ul><button onclick="pick()">Surprise me</button><p id="s"></p>
<script>let all=${keep ? "JSON.parse(localStorage.notes||'[]')" : '[]'},mugs;const draw=()=>u.replaceChildren(...all.map(t=>Object.assign(document.createElement('li'),{textContent:t})));draw();
f.onsubmit=e=>{e.preventDefault();${add};draw();f.reset()};
fetch('/api/mugs').then(r=>{if(!r.ok)throw 0;return r.json()}).then(m=>{mugs=m;s.textContent=m.length?m.length+' mugs to choose from':'There are no mugs yet.'}).catch(()=>{s.textContent='Something went wrong. Please try again.'});s.textContent='Loading';
function pick(){${keep ? "if(!mugs?.length)return void(s.textContent='Loading, one moment.');" : ''}s.textContent='Try the '+mugs[Math.floor(Math.random()*mugs.length)].name}</script>`);
buggy['/notes'] = notes(false, 'all.push(f.note.value);all=all.slice(-5)'); clean['/notes'] = notes(true, 'all.push(f.note.value);localStorage.notes=JSON.stringify(all)');
buggy['/timer'] = timer(1); clean['/timer'] = timer(99);

// Not linked: a form that only takes a number but doesn't say so until it is sent.
clean['/picky'] = layout('Points', `<form id="f" novalidate><label>Course <input name="course"></label><label>Points <input name="points"></label><button>Add course</button></form><ul id="u"></ul>
<script>let all=JSON.parse(localStorage.points||'[]');const draw=()=>u.replaceChildren(...all.map(t=>Object.assign(document.createElement('li'),{textContent:t})));draw();
f.onsubmit=e=>{e.preventDefault();const ok=/^\\d+$/.test(f.points.value)&&f.course.value.length>0&&f.course.value.length<60;f.points.setAttribute('aria-invalid',!ok);if(!ok)return;all.push(f.course.value);localStorage.points=JSON.stringify(all);draw();f.reset()}</script>`);

// Not linked: an account page that needs a login. The buggy one greets people with a broken name.
const account = (name) => layout('Your orders', `<p>Welcome back, ${name}</p><ul><li>Blue mug</li></ul>`, '<a href="/logout" aria-label="Bye"><svg width="24" height="24"><rect width="24" height="24" fill="#fff"/></svg></a>');
const signIn = layout('Sign in', '<form method="post" action="/login"><label>Password <input type="password" name="password" required></label><button>Sign in</button></form>');

export function startDemo({ fixed = false, port = 0 } = {}) {
  const orders = []; const accounts = { signedOut: 0, valid: true };
  const server = http.createServer((req, res) => {
    const send = (code, type, body) => { res.writeHead(code, { 'content-type': type }); res.end(body); };
    if (req.url === '/api/mugs') return send(200, 'application/json', '[{"id":1,"name":"Blue mug"},{"id":2,"name":"Red mug"}]');
    if (req.url === '/api/orders') { orders.push(1); return setTimeout(() => send(200, 'application/json', '{}'), 100); }
    const go = (to, cookie) => { res.writeHead(302, { location: to, ...(cookie && { 'set-cookie': cookie }) }); res.end(); };
    if (req.url === '/login' && req.method === 'POST') return go('/account', 'sid=ok; HttpOnly; Path=/');
    if (req.url === '/login') return send(200, 'text/html; charset=utf-8', signIn);
    if (req.url === '/logout') { accounts.signedOut++; return go('/login', 'sid=; Path=/; Max-Age=0'); }
    if (req.url === '/account') return accounts.valid && /sid=ok/.test(req.headers.cookie) ? send(200, 'text/html; charset=utf-8', account(fixed ? 'Sam' : 'undefined')) : go('/login');
    if (fixed && req.url === '/mug.svg') return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#36c"/></svg>');
    const page = (fixed ? clean : buggy)[req.url];
    return page ? send(200, 'text/html; charset=utf-8', page) : send(404, 'text/html', layout('Not found', '<p>404</p>'));
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ url: `http://127.0.0.1:${server.address().port}/`, orders, accounts, close: () => { server.close(); server.closeAllConnections(); } })));
}
