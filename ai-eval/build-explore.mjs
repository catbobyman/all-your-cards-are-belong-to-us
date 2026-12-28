// 收集“怎么转、怎么分段”的原始回答：node ai-eval/build-explore.mjs。结果存 results/real/，由 pick-real.mjs 离线比较各种规则。
import { rmSync, cpSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { renderViews } from './render-views.mjs';
const here = decodeURIComponent(new URL('.', import.meta.url).pathname), out = join(here, 'dist/BoardMasterReal'), { ask, sets } = JSON.parse(readFileSync(join(here, 'real/truth.json'), 'utf8'));
rmSync(out, { recursive: true, force: true }); cpSync(join(here, 'probe'), out, { recursive: true }); mkdirSync(join(out, 'assets')); mkdirSync(join(out, 'rules'));
for (const f of ['ddz.js', 'ledger.js', 'bot.js', 'xiangqi.js']) copyFileSync(join(here, '../rules', f), join(out, 'rules', f));
const DIR = '看桌面上正面朝上的扑克牌，只看牌角上的点数字符。这些字符的头顶朝照片的哪一边？只输出一行 JSON：{"top":"上"} 或 {"top":"下"} 或 {"top":"左"} 或 {"top":"右"}';
const BOX = '照片里有一只手拿着一把扇形展开、牌面朝我的扑克牌。请给出这把牌（不含手臂）的外框，坐标按整张照片的宽和高都是 1000 来算。只输出一行 JSON：{"box":[左,上,右,下]}';
const V = [], imgs = [], jobs = [], box = [0.045, 0, 0.955, 1];   // 左边印着时间戳，会误导方向，裁掉
for (const [k, s] of Object.entries(sets)) for (const [f, t] of Object.entries(s.shots)) {
  const img = `P${k}${f}`, truth = t ? t.split(' ') : []; 
  const add = (c, view, q) => { const name = `${img}_t${view.turn}`; if (!imgs.includes(name)) { imgs.push(name); jobs.push({ src: join(here, 'real/photos', `${k}_${f}.jpg`), out: join(out, 'assets', name + '.jpg'), view }); } V.push({ id: `V${k}${f}_${c}`, img: name, truth, ask: q || s.ask || ask }); };
  if (s.crop) { for (const turn of [0, 90, 180, 270]) add('t' + turn, { turn, box }); add('dir', { turn: 0, box }, DIR); }
  else { for (const turn of [0, 25, 50]) add('t' + turn, { turn, box }); add('box', { turn: 0, box }, BOX); }
}
writeFileSync(join(out, 'data.js'), `globalThis.BOARD_PARALLEL = 3;\nexport const V = ${JSON.stringify(V)};\nexport const GAMES = [];\nexport const C = [];\n`);
writeFileSync(join(out, 'assets.js'), imgs.map((n) => `import ${n} from './assets/${n}.jpg';`).join('\n') + `\nexport const ASSETS = { ${imgs.join(', ')} };\n`);
await renderViews(jobs); console.log(out, V.length, '题', imgs.length, '图');
