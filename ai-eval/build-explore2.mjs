// 第二轮摸索：四格图找方向；手牌按模型给的外框裁出来，分左中右三段放大再认。依赖 results/real/explore.jsonl 里的外框。
import { rmSync, cpSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { renderViews } from './render-views.mjs';
const here = decodeURIComponent(new URL('.', import.meta.url).pathname), out = join(here, 'dist/BoardMasterReal'), { sets } = JSON.parse(readFileSync(join(here, 'real/truth.json'), 'utf8'));
const old = readFileSync(join(here, 'results/real/explore.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
rmSync(out, { recursive: true, force: true }); cpSync(join(here, 'probe'), out, { recursive: true }); mkdirSync(join(out, 'assets')); mkdirSync(join(out, 'rules'));
for (const f of ['ddz.js', 'ledger.js', 'bot.js', 'xiangqi.js']) copyFileSync(join(here, '../rules', f), join(out, 'rules', f));
const SHEET = '这是同一张牌桌照片的四种转法，左上角标着 1、2、3、4。看桌面上扑克牌角上的点数字符，哪一张里这些字符是正着的，不躺倒也不颠倒？只输出一行 JSON：{"n":编号}';
export const PART = '这是一把扇形手牌的局部。每张牌只露出角上的点数和花色。沿着扇形从左到右，把角上点数看得清的牌一张一张写出来；相邻两张点数相同也要分开写。被照片边缘切掉、看不清点数的不要写。只输出一行 JSON：{"cards":["..."]}';
const V = [], jobs = [], T = [0, 90, 180, 270]; let i = 0;
for (const [k, s] of Object.entries(sets)) for (const [f, t] of Object.entries(s.shots)) {
  const src = join(here, 'real/photos', `${k}_${f}.jpg`), add = (c, view, ask) => { const id = `V${k}${f}_${c}`; V.push({ id, truth: t ? t.split(' ') : [], ask }); jobs.push({ src, out: join(out, 'assets', id + '.jpg'), view }); };
  if (s.crop) { const n = i++ % 4, turns = [...T.slice(n), ...T.slice(0, n)]; add('sheet' + n, { turns, box: [0.045, 0, 0.955, 1] }, SHEET); continue; }   // 位置轮换，避免总挑同一格
  const b = JSON.parse(old.find((r) => r.id === `V${k}${f}_box`).text.match(/\{[\s\S]*\}/)[0]).box.map((x) => x / 1000), m = 0.03;
  const L = Math.max(0, b[0] - m), U = Math.max(0, b[1] - m), R = Math.min(1, b[2] + m), D = Math.min(1, b[3] + m), W = R - L, H = D - U;
  add('h0', { turn: 0, box: [L, U, W, H] }, s.ask); add('h30', { turn: 30, box: [L, U, W, H] }, s.ask);
  add('pL', { turn: 0, box: [L, U, W * 0.5, H] }, PART); add('pM', { turn: 20, box: [L + W * 0.25, U, W * 0.5, H] }, PART); add('pR', { turn: 55, box: [L + W * 0.5, U, W * 0.5, H] }, PART);
}
writeFileSync(join(out, 'data.js'), `globalThis.BOARD_PARALLEL = 3;\nexport const V = ${JSON.stringify(V)};\nexport const GAMES = [];\nexport const C = [];\n`);
writeFileSync(join(out, 'assets.js'), V.map((v) => `import ${v.id} from './assets/${v.id}.jpg';`).join('\n') + `\nexport const ASSETS = { ${V.map((v) => v.id).join(', ')} };\n`);
await renderViews(jobs); console.log(out, V.length, '题');
