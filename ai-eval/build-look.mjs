// 正式重测：桌面牌四个方向各认一遍，手牌三种看法各认一遍。node ai-eval/build-look.mjs
import { rmSync, cpSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { renderViews } from './render-views.mjs'; import { TABLE } from '../rules/look.js';
const here = decodeURIComponent(new URL('.', import.meta.url).pathname), out = join(here, 'dist/BoardMasterReal'), rd = (f) => JSON.parse(readFileSync(join(here, 'real', f), 'utf8')), { ask, sets } = rd('truth.json');
const boxes = Object.fromEntries(readFileSync(join(here, 'results/real/explore.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.id.endsWith('_box')).map((r) => [r.id.slice(1, -4), JSON.parse(r.text.match(/\{[\s\S]*\}/)[0]).box.map((x) => x / 1000)]));   // 模型给的手牌外框
rmSync(out, { recursive: true, force: true }); cpSync(join(here, 'probe'), out, { recursive: true }); mkdirSync(join(out, 'assets')); mkdirSync(join(out, 'rules'));
for (const f of ['ddz.js', 'ledger.js', 'bot.js', 'xiangqi.js']) copyFileSync(join(here, '../rules', f), join(out, 'rules', f));
const V = [], jobs = [];
for (const [k, s] of Object.entries({ ...sets, ...rd('holdout.json') })) for (const [f, t] of Object.entries(s.shots)) {
  const add = (c, view) => { const id = `V${k}${f}_${c}`; V.push({ id, truth: t ? t.split(' ') : [], ask: s.ask || ask }); jobs.push({ src: join(here, 'real/photos', `${k}_${f}.jpg`), out: join(out, 'assets', id + '.jpg'), view }); }, box = [0.045, 0, 0.955, 1];   // 左边印着时间戳，会误导方向，裁掉
  if (k !== 'yellow') { for (const turn of TABLE.turns) add('t' + turn, { turn, box }); continue; }
  const b = boxes[k + f], m = 0.03, L = Math.max(0, b[0] - m), U = Math.max(0, b[1] - m), h = [L, U, Math.min(1, b[2] + m) - L, Math.min(1, b[3] + m) - U];
  add('t0', { turn: 0, box }); add('h0', { turn: 0, box: h }); add('h30', { turn: 30, box: h });
}
writeFileSync(join(out, 'data.js'), `globalThis.BOARD_PARALLEL = 3;\nexport const V = ${JSON.stringify(V)};\nexport const GAMES = [];\nexport const C = [];\n`);
writeFileSync(join(out, 'assets.js'), V.map((v) => `import ${v.id} from './assets/${v.id}.jpg';`).join('\n') + `\nexport const ASSETS = { ${V.map((v) => v.id).join(', ')} };\n`);
await renderViews(jobs); console.log(out, V.length, '题');
