// Studio 网页模拟器不能导出图片（真机文档说可以），所以测评时用 Chrome 跑同一个 probe/view.js 先把图转好。
import http from 'node:http'; import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'; import { spawn } from 'node:child_process'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
const here = decodeURIComponent(new URL('.', import.meta.url).pathname);
export function renderViews(jobs) {   // jobs: [{ src, out, view }]
  if (!jobs.length) return Promise.resolve();
  return new Promise((yes, no) => {
    let left = jobs.length; const dir = mkdtempSync(join(tmpdir(), 'view-')); let chrome;
    const end = (e) => { clearTimeout(timer); server.close(); chrome.kill(); setTimeout(() => rmSync(dir, { recursive: true, force: true }), 500); e ? no(e) : yes(); };
    const server = http.createServer((q, s) => {
      const [, kind, i] = q.url.split('/');
      if (q.method === 'POST') { const b = []; q.on('data', (x) => b.push(x)); q.on('end', () => { s.end(); if (kind === 'err') return end(new Error(Buffer.concat(b).toString())); writeFileSync(jobs[i].out, Buffer.concat(b)); if (--left === 0) end(); }); return; }
      if (kind === 'src') return s.end(readFileSync(jobs[i].src));
      if (kind === 'view.js') { s.setHeader('content-type', 'text/javascript'); return s.end(readFileSync(join(here, 'probe/view.js'))); }
      s.setHeader('content-type', 'text/html');
      s.end(`<script type="module">globalThis.Canvas = class { constructor(w, h) { return new OffscreenCanvas(w, h); } };
        try { const { view, sheet } = await import('/view.js'), J = ${JSON.stringify(jobs.map((j) => j.view))}; let n = 0;
        await Promise.all([0,1,2,3].map(async () => { while (n < J.length) { const i = n++; const b = await (J[i].turns ? sheet : view)(await (await fetch('/src/' + i)).blob(), J[i]); await fetch('/out/' + i, { method: 'POST', body: b }); } }));
        } catch (e) { fetch('/err/0', { method: 'POST', body: String(e) }); }</script>`);
    });
    const timer = setTimeout(() => end(new Error('转图超时')), 90000);
    server.listen(0, '127.0.0.1', () => { chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--user-data-dir=' + dir, '--remote-debugging-port=0', `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' }); });
  });
}
