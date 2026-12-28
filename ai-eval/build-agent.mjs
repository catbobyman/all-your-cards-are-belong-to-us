// 生成端到端测评工程：node ai-eval/build-agent.mjs。先用陪打程序打出每一局的真实走法，再画出每一手的照片。
import { mkdirSync, writeFileSync, copyFileSync, cpSync, rmSync, existsSync, readdirSync, statSync, mkdtempSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
import { list, deal, playGame, rng, shuffle } from '../rules/ddz.js'; import { greedy } from '../rules/bot.js';
import { openTable, add } from '../rules/table.js'; import { advise } from '../rules/coach.js'; import { tableGame } from './scene.mjs';
const here = decodeURIComponent(new URL('.', import.meta.url).pathname), out = join(here, 'dist/BoardMasterAgent'), cache = join(here, 'dist/cache'), budget = { samples: 40, width: 10 };
rmSync(out, { recursive: true, force: true }); cpSync(join(here, 'agent'), out, { recursive: true }); for (const d of [join(out, 'assets'), join(out, 'rules'), cache]) mkdirSync(d, { recursive: true });
for (const f of ['ddz.js', 'ledger.js', 'bot.js', 'table.js', 'coach.js']) copyFileSync(join(here, '../rules', f), join(out, 'rules', f));
const games = [], jobs = [];
// G 眼镜视角 12 局，H 模糊反光 6 局，N 改完规则后才拿出来的 6 副新牌
for (const [tag, cond, from, n] of [['G', 'glass', 1000, 12], ['H', 'hard', 1000, 6], ['N', 'glass', 2000, 6]]) for (let seed = from; seed < from + n; seed++) {
  const me = seed % 2, hand = deal(seed)[me], p = [greedy, greedy, greedy]; p[me] = (v) => advise(v.log.reduce((t, x) => add(t, x.cards), openTable({ me, hand })), budget).cards;
  const g = await playGame(seed, p), id = `${tag}${seed}`, zone = [[], [], []];
  const pool = Array.from({ length: 13 }, (_, r) => shuffle([...'SHCD'], rng(seed * 100 + r))), own = deal(seed).map((h) => list(h).map((r) => (r > 12 ? { r } : { r, s: pool[r].pop() })));
  const photos = g.log.map((x, i) => { zone[x.seat] = x.cards.map((r) => own[x.seat].splice(own[x.seat].findIndex((c) => c.r === r), 1)[0]); const name = `${id}_${i}`; jobs.push({ name, html: tableGame({ me: zone[me], right: zone[(me + 1) % 3], left: zone[(me + 2) % 3] }, cond) }); return name; });
  if (g.bad.length) throw new Error('陪打程序违规'); games.push({ id, cond, seed, me, hand, budget, win: me === 0 ? g.landlordWins : !g.landlordWins, log: g.log, photos });
}
// 4 个浏览器各开一页连续截图，比每张都重启快得多。不能共用一个浏览器：后台标签页不刷新画面，会一直等
const todo = jobs.map((j) => ({ ...j, hit: join(cache, createHash('sha1').update('q60' + j.html).digest('hex') + '.jpg') })), fresh = todo.filter((j) => !existsSync(j.hit));
async function worker(w) {
  if (w >= fresh.length) return;
  const dir = mkdtempSync(join(tmpdir(), 'board-chrome-')), chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const port = await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', (d) => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error('浏览器没启动')), 20000); });
    const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let n = 0; const wait = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); } };
    const send = (method, params = {}) => new Promise((ok, no) => { const id = ++n; wait.set(id, [ok, no]); setTimeout(() => wait.has(id) && no(new Error(method + ' 超时')), 15000).unref(); ws.send(JSON.stringify({ id, method, params })); });
    await send('Emulation.setDeviceMetricsOverride', { width: 1008, height: 756, deviceScaleFactor: 1, mobile: false }); const { frameTree } = await send('Page.getFrameTree');
    for (let k = w; k < fresh.length; k += 4) { await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: fresh[k].html }); writeFileSync(fresh[k].hit, Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })).data, 'base64')); }
    ws.close();
  } finally { const gone = new Promise((r) => chrome.once('exit', r)); chrome.kill(); await gone; rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}
await Promise.all([0, 1, 2, 3].map(worker));
// Studio 一次导入几百个文件会失败，所以每局的照片首尾相接拼成一个文件，运行时按位置切开
const at = {}; for (const g of games) { let pos = 0; const parts = g.photos.map((n) => { const b = readFileSync(todo.find((j) => j.name === n).hit); at[n] = [g.id, pos, pos += b.length]; return b; }); writeFileSync(join(out, 'assets', g.id + '.jpg'), Buffer.concat(parts)); }
writeFileSync(join(out, 'data.js'), `export const GAMES = ${JSON.stringify(games)};\nexport const AT = ${JSON.stringify(at)};\n`);
const packs = (l) => l.map((g) => `import ${g.id} from './assets/${g.id}.jpg';`).join('\n') + `\nimport { AT } from './data.js';\nconst PACK = { ${l.map((g) => g.id).join(', ')} };\nexport const HERE = Object.keys(PACK);\nexport const photo = (name) => PACK[AT[name][0]].slice(AT[name][1], AT[name][2]);\n`;
writeFileSync(join(out, 'assets.js'), packs(games));
// 平台一次导入约 4MB 以内才稳，所以另拆四份：BoardMasterAgent1 到 4，每份 6 局
[0, 6, 12, 18].forEach((from, i) => { const l = games.slice(from, from + 6), dir = out + (i + 1); rmSync(dir, { recursive: true, force: true }); cpSync(out, dir, { recursive: true, filter: (f) => !f.endsWith('.jpg') || l.some((g) => f.endsWith(g.id + '.jpg')) }); writeFileSync(join(dir, 'assets.js'), packs(l)); });
console.log(out, `图 ${jobs.length} 张 ${readdirSync(join(out, 'assets')).reduce((a, f) => a + statSync(join(out, 'assets', f)).size, 0) >> 20}MB；${games.map((g) => `${g.id}:${g.log.length}手${g.win ? '赢' : '输'}`).join(' ')}`);
