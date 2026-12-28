// 生成测评工程：node ai-eval/build.mjs <输出目录>。会画图、写出题目数据，并把 rules/ 一起拷进去。同一种子每次结果相同。
import { mkdirSync, writeFileSync, copyFileSync, cpSync, rmSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { list, deal, playGame, rng, shuffle, classify, parseRank } from '../rules/ddz.js';
import { greedy } from '../rules/bot.js';
import { parseFen, mates, inCheck } from '../rules/xiangqi.js';
import * as scene from './scene.mjs';
const root = new URL('.', import.meta.url).pathname, here = decodeURIComponent(root);
const out = resolve(process.argv[2] || join(here, 'dist/BoardMasterProbe'));
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
rmSync(out, { recursive: true, force: true }); cpSync(join(here, 'probe'), out, { recursive: true });
mkdirSync(join(out, 'assets')); mkdirSync(join(out, 'rules'));
for (const f of ['ddz.js', 'ledger.js', 'bot.js', 'xiangqi.js']) copyFileSync(join(here, '../rules', f), join(out, 'rules', f));

const tmp = join(out, '../.render'); mkdirSync(tmp, { recursive: true });
const cache = join(here, 'dist/cache'); mkdirSync(cache, { recursive: true });
const images = [], jobs = [], exec = promisify(execFile);
const shot = (name, html) => { images.push(name); jobs.push({ name, html }); };
// 4 路并行出图，每路用自己的浏览器资料目录
const renderAll = () => Promise.all([0, 1, 2, 3].map(async (w) => {
  for (let k = w; k < jobs.length; k += 4) {
    const { name, html } = jobs[k], hit = join(cache, createHash('sha1').update(html).digest('hex') + '.jpg'), jpg = join(out, 'assets', name + '.jpg');
    if (existsSync(hit)) { copyFileSync(hit, jpg); continue; }                 // 画面没变就不重画
    const h = join(tmp, name + '.html'), p = join(tmp, name + '.png'); writeFileSync(h, html);
    await exec(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--user-data-dir=' + join(tmp, 'profile' + w), '--window-size=1008,756', '--screenshot=' + p, 'file://' + h]);
    await exec('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '70', p, '--out', jpg]);
    copyFileSync(jpg, hit);
  }
}));
const suits = 'SHCD', code = (c) => (c.r === 13 ? '小王' : c.r === 14 ? '大王' : c.s + ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'][c.r]);
// 给点数配上花色，变成一副真实的牌
function dress(hands, seed) {
  const pool = Array.from({ length: 13 }, (_, r) => shuffle([...suits], rng(seed * 100 + r)));
  return hands.map((h) => list(h).map((r) => (r > 12 ? { r } : { r, s: pool[r].pop() })));
}
// V：单张照片认牌
const V = [];
const PLAYS = { 单张: 'Q', 对子: '9 9', 三带一: '8 8 8 K', 顺子: '6 7 8 9 10', 连对: 'J J Q Q K K', 飞机: '5 5 5 6 6 6 J 2', 炸弹: '7 7 7 7', 王炸: '小王 大王' };
Object.entries(PLAYS).forEach(([type, text], i) => {
  const want = text.split(' ').map(parseRank), [cs] = dress([want.reduce((c, r) => { c[r]++; return c; }, new Array(15).fill(0))], 50 + i);
  for (const cond of ['clean', 'glass', 'hard']) { const id = `V${i + 1}_${cond}`; shot(id, scene.tablePlay(cs, cond)); V.push({ id, cond, type, truth: cs.map(code) }); }
});
[[11, 1], [12, 0]].forEach(([seed, seat], i) => {
  const cs = dress(deal(seed), seed)[seat].sort((a, b) => b.r - a.r);
  for (const cond of ['clean', 'glass', 'hard']) { const id = `VH${i + 1}_${cond}`; shot(id, scene.handFan(cs, cond)); V.push({ id, cond, type: `手牌${cs.length}张`, truth: cs.map(code) }); }
});
// 整局记录：我是 0 号（地主）或 1 号（农民）
async function record(seed, me, photos) {
  const g = await playGame(seed, [greedy, greedy, greedy]), pools = dress(deal(seed), seed);
  const rec = { seed, me, hand: deal(seed)[me], landlordWins: g.landlordWins, log: g.log, photos: [] };
  const zone = [[], [], []];
  g.log.forEach((x, t) => {
    zone[x.seat] = x.cards.map((r) => pools[x.seat].splice(pools[x.seat].findIndex((c) => c.r === r), 1)[0]);
    if (photos) { const id = `E${seed}_${String(t).padStart(2, '0')}`; shot(id, scene.tableGame({ me: zone[me], right: zone[(me + 1) % 3], left: zone[(me + 2) % 3] }, 'glass')); rec.photos.push(id); }
  });
  return rec;
}
const games = [];
for (const [s, me, p] of [[21, 1, true], [22, 0, true], [23, 1, false], [24, 0, false]]) games.push(await record(s, me, p));
// C：象棋
const FENS = { 开局: 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR', 中局: 'r1bakabr1/9/1cn3nc1/p1p1p3p/6p2/2P6/P3P1P1P/1C2C1N2/9/RNBAKABR1', 残局: '3k1a3/4a4/9/4p3p/2b6/P5N2/4P4/9/4A4/3AK2R1' };
const C = [];
for (const [n, f] of Object.entries(FENS)) for (const cond of ['clean', 'glass']) { const id = `C${Object.keys(FENS).indexOf(n) + 1}_${cond}`; shot(id, scene.xiangqi(parseFen(f), cond)); C.push({ id, kind: 'see', cond, name: n, fen: f }); }
const MATE = ['4k4/R8/9/9/9/9/9/9/8R/3K5', '3k5/9/9/9/9/9/9/9/4R4/4K4', '3akab2/9/4b4/9/9/9/9/4C4/4R4/3K5', '2bakab2/9/9/9/9/9/9/R8/7R1/4K4', '3k5/4a4/9/9/9/9/9/9/2R4R1/4K4', '4ka3/4a4/9/9/4N4/9/9/4C4/9/3K4R'];
MATE.forEach((f, i) => { const b = parseFen(f), m = inCheck(b, false) ? [] : mates(b);   /* 轮到红走时黑将已被将军的局面不合法，作废 */ if (m.length) C.push({ id: `CM${i + 1}`, kind: 'mate', fen: f, answers: m }); });
C.push(...Object.entries(FENS).map(([n, f], i) => ({ id: `CL${i + 1}`, kind: 'legal', name: n, fen: f })));
writeFileSync(join(out, 'data.js'), `export const V = ${JSON.stringify(V)};\nexport const GAMES = ${JSON.stringify(games)};\nexport const C = ${JSON.stringify(C)};\n`);
writeFileSync(join(out, 'assets.js'), images.map((n) => `import ${n} from './assets/${n}.jpg';`).join('\n') + `\nexport const ASSETS = { ${images.join(', ')} };\n`);
await renderAll();
rmSync(tmp, { recursive: true, force: true });
const kb = readdirSync(join(out, 'assets')).reduce((a, f) => a + statSync(join(out, 'assets', f)).size, 0) >> 10;
console.log(out, `图 ${images.length} 张 ${kb}KB；整局 ${games.map((g) => g.log.length).join('/')} 手；象棋 ${C.map((c) => c.id).join(' ')}`);
