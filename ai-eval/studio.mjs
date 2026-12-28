// 在 ego-browser 里导入工程并逐组运行：node ai-eval/studio.mjs <组，如 V E M> [--import] [--rounds=2]
// 需要 Studio 已登录，且浏览器控制权已交还。结果写到 ai-eval/results/<组>.jsonl（同名文件会被覆盖）。
import { spawn } from 'node:child_process';
import { join } from 'node:path';
const here = decodeURIComponent(new URL('.', import.meta.url).pathname), args = process.argv.slice(2);
const groups = args.filter((a) => a[0] !== '-'), rounds = +((args.find((a) => a.startsWith('--rounds=')) || '=1').split('=')[1]);
const part = (args.find((a) => a.startsWith('--agent')) || '').split('=')[1], agent = !!part, real = args.includes('--real'), name = agent ? 'BoardMasterAgent' + part : real ? 'BoardMasterReal' : 'BoardMasterProbe';   // --real：真实照片认牌，只有 V 组
//   // --agent=1|2|3：端到端测评工程的第几份，组 P R S A
const cfg = { part: part || '', groups, rounds, name, imp: args.includes('--import'), dir: join(here, 'dist', name), out: join(here, agent ? 'results/agent' : real ? 'results/real' : 'results'), order: agent ? 'PRSA' : 'VEMXQDGC' };
const code = `
const cfg = ${JSON.stringify(cfg)};
const fs = await import('node:fs/promises');
const spaces = await listTaskSpaces(), had = spaces.some((x) => x.name === '桌游高手 ai eval');
const task = await (had ? useTaskSpace : createTaskSpace)('桌游高手 ai eval'), page = task.page('p1');
if (!had) await page.goto('https://aiui.rokid.com/');
const text = () => page.evaluate(() => document.body.innerText);
const slide = async (t, wait = 10000) => { const until = Date.now() + wait; for (;;) { const ok = await page.evaluate((t) => { const b = [...document.querySelectorAll('button')].find((x) => (x.innerText + (x.ariaLabel || '') + x.title).includes(t)); if (b) b.click(); return !!b; }, t); if (ok) return; if (Date.now() > until) throw new Error('找不到按钮 ' + t); await new Promise((r) => setTimeout(r, 300)); } };
if (cfg.imp) {
  await page.reload({ timeout: 40000 }); await page.waitForFunction(() => /草稿/.test(document.body.innerText), undefined, { timeout: 20000 });   // 上次导入没成时页面会卡住，先刷新
  // 浏览器传整个文件夹会得到空列表，所以逐个传文件，再按原目录结构交给 Studio 的导入框
  const { join } = await import('node:path'), names = (await fs.readdir(cfg.dir, { recursive: true, withFileTypes: true })).filter((x) => x.isFile()).map((x) => join(x.parentPath, x.name).slice(cfg.dir.length + 1));
  await page.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.id = 'board-files'; document.body.append(i); });
  await page.setInputFiles('#board-files', names.map((n) => join(cfg.dir, n)));
  await page.evaluate(({ names, root }) => {
    const files = [...document.getElementById('board-files').files]; if (files.length !== names.length) throw new Error('文件数不对 ' + files.length);
    files.forEach((f, i) => Object.defineProperty(f, 'webkitRelativePath', { value: root + '/' + names[i] }));
    Object.defineProperty(window, 'showDirectoryPicker', { value: undefined, configurable: true, writable: true });
    const old = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return old.call(this); HTMLInputElement.prototype.click = old; Object.defineProperty(this, 'files', { value: Object.assign(files, { item: (k) => files[k] }) }); this.dispatchEvent(new Event('change', { bubbles: true })); };
  }, { names, root: cfg.name });
  await page.click("loc=role:button[name='新建智能体']");
  await page.waitForSelector("loc=role:menuitem[name='本地导入 系统目录']", { timeout: 8000 });
  await page.click("loc=role:menuitem[name='本地导入 系统目录']");
  await page.waitForFunction((n) => document.body.innerText.includes('已导入新项目「' + n) || /失败/.test(document.body.innerText), cfg.name, { timeout: 30000 });
}
for (const g of cfg.groups) {
  await slide('清空日志', 1000).catch(() => {});
  await slide('运行智能体');           // 每组都重新启动，日志互不混在一起
  await page.waitForFunction(() => /board-probe launch/.test(document.body.innerText), undefined, { timeout: 20000 }).catch(() => console.log('没看到启动日志'));
  for (let i = 0; i < cfg.order.indexOf(g); i++) await slide('后滑');   // Studio 的「后滑」才是下一组
  const rows = new Map(); let seen = 0, fresh = Date.now();
  for (let r = 1; r <= cfg.rounds; r++) {
    if (r > 1) await slide('前滑');      // 跑完会自动跳到下一组，退回来
    await page.waitForSelector("loc=role:button[name='单击']", { timeout: 10000 }); await page.click("loc=role:button[name='单击']");
    for (let i = 0, done = false; i < 200 && !done; i++) {                // 日志面板可能只留最近的，边跑边收
      done = await page.waitForFunction(([a, b]) => { const m = [...document.body.innerText.matchAll(/BOARDDONE \\{"g":"(\\w+)","round":(\\d+)/g)].find((x) => +x[2] === b); return m ? m[1] : false; }, [g, r], { timeout: 4000 }).then(() => true, () => false);
      if (done && !(await text()).includes('BOARDDONE {"g":"' + g + '"')) throw new Error('跑错组了，要的是 ' + g);
      for (const l of (await text()).split('\\n')) { const m = l.match(/^BOARD (\\{.*\\})$/); if (m) try { const o = JSON.parse(m[1]); rows.set(o.round + o.id, o); } catch (e) {} }
      if (rows.size > seen) { seen = rows.size; fresh = Date.now(); } else if (!done && Date.now() - fresh > 90000) { console.log(g + ' 90 秒没有新日志，已存下 ' + seen + ' 行'); await fs.writeFile(cfg.out + '/' + g + cfg.part + '.partial.jsonl', [...rows.values()].map((o) => JSON.stringify(o)).join('\\n') + '\\n'); throw new Error('卡住了'); }
    }
  }
  await fs.writeFile(cfg.out + '/' + g + cfg.part + '.jsonl', [...rows.values()].map((o) => JSON.stringify(o)).join('\\n') + '\\n');
  console.log(g, rows.size + ' 行', ((await text()).match(/BOARD(DONE|FAIL) .*/g) || []).join(' '));
}`;
const p = spawn('ego-browser', ['nodejs'], { stdio: ['pipe', 'inherit', 'inherit'] }); p.stdin.end(code); p.on('exit', (c) => { process.exitCode = c || 0; });   // 失败要传出去，不然批处理会接着跑
