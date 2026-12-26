// A small server on this computer that runs tests for the browser extension.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { savedLogin } from './login.js';
import { PERSONAS } from './personas.js';
import { testSite } from './run.js';

export const PORT = 4747;
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webm': 'video/webm' };

export function startHelper({ port = PORT, out = 'reports', logins, test = testSite, log = () => {} } = {}) {
  let current = null; const reports = new Map();
  const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };

  async function start(body) {
    const url = URL.canParse(body.url ?? '') ? new URL(body.url) : null;
    if (!url || !/^https?:$/.test(url.protocol)) return [400, { error: 'Only web pages can be tested (http or https).' }];
    if (!Array.isArray(body.users) || !body.users.length || !body.users.every((u) => PERSONAS.some((p) => p.id === u))) return [400, { error: 'Choose at least one test user.' }];
    if (current?.state === 'testing') return [409, { error: 'A test is already running.' }];
    const session = body.signedIn ? savedLogin(url, logins) : undefined;
    if (session === null) return [400, { error: `No login is saved for ${url.host}.` }];
    const id = randomUUID(); const dir = path.resolve(out, id);
    const job = current = { id, url: url.href, state: 'testing', found: [], people: PERSONAS.filter((p) => body.users.includes(p.id)).map((p) => ({ id: p.id, name: p.name, state: 'waiting' })) };
    log(`Testing ${url.href}`);
    // Never sends data to a live site and never presses Delete or Pay from here; that takes the command line.
    test({ url: url.href, out: dir, session, users: body.users, onProgress(e) {
      if (e.found) job.found.push(e.found); else job.people.find((p) => p.id === e.id).state = e.state;
    } }).then((r) => {
      reports.set(id, dir);
      Object.assign(job, { state: 'done', incomplete: r.incomplete, found: r.findings.map((f) => f.title), report: `/reports/${id}/report.html` });
      log(`${r.findings.length} problems found. Report: ${path.join(dir, 'report.html')}`);
    }, (e) => { Object.assign(job, { state: 'failed', error: e.message.split('\n')[0] }); log(`Test failed: ${job.error}`); });
    return [202, current];
  }

  function serveReport(req, res, [id, ...rest]) {
    const dir = reports.get(id); const file = dir && path.resolve(dir, ...rest.map(decodeURIComponent));
    if (!file?.startsWith(dir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, { error: 'Not found' });
    const { size } = fs.statSync(file); const head = { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'accept-ranges': 'bytes' };
    // Browsers ask for parts of a video when jumping to a moment.
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''); const from = m ? +m[1] : 0; const to = m?.[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (from > to) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
    res.writeHead(m ? 206 : 200, { ...head, 'content-length': to - from + 1, ...(m && { 'content-range': `bytes ${from}-${to}/${size}` }) });
    fs.createReadStream(file, { start: from, end: to }).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://x'); const parts = pathname.split('/').filter(Boolean);
    // Another site could point its own name at this computer; only answer to our real address.
    if (req.headers.host !== `127.0.0.1:${server.address().port}`) return send(res, 403, { error: 'Not allowed' });
    if (req.method === 'GET' && parts[0] === 'reports') return serveReport(req, res, parts.slice(1));
    // Web pages can't add this header without asking first, and we never say yes; the extension can.
    const from = req.headers.origin;
    if (req.headers['x-first-user'] !== '1' || (from && !/^(chrome|moz)-extension:\/\//.test(from))) return send(res, 403, { error: 'Not allowed' });
    if (req.method === 'GET' && pathname === '/status') return send(res, 200, { users: PERSONAS.map(({ id, name, about }) => ({ id, name, about })), current, hasLogin: URL.canParse(searchParams.get('url') ?? '') && !!savedLogin(searchParams.get('url'), logins) });
    if (req.method === 'POST' && pathname === '/tests') {
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 10_000) return send(res, 413, { error: 'Too long' }); }
      let body; try { body = JSON.parse(raw); } catch { return send(res, 400, { error: 'Not valid' }); }
      return send(res, ...await start(body ?? {}));
    }
    return send(res, 404, { error: 'Not found' });
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => ok({ port: server.address().port, close: () => { server.close(); server.closeAllConnections(); } }));
  });
}
