// 程序牌手基线，不用模型：node ai-eval/baseline.mjs。前 12 副与 G 组相同，另用 400 副看稳定胜率。分 4 个进程并行。
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { performance } from 'node:perf_hooks';
import { playGame, rng } from '../rules/ddz.js';
import { greedy, monteCarlo } from '../rules/bot.js';
const won = (g, seat) => (seat === 0 ? g.landlordWins : !g.landlordWins);
async function shard(from, n) {
  const t = { greedy: [0, 0], mc: [0, 0], ms: 0, calls: 0 }, mc = monteCarlo(rng(from), 24, 8);
  for (let seed = from; seed < from + n; seed++) { const seat = seed % 2;
    if (won(await playGame(seed, [greedy, greedy, greedy]), seat)) t.greedy[seat]++;
    const p = [greedy, greedy, greedy]; p[seat] = (v) => { const a = performance.now(), r = mc(v); t.ms += performance.now() - a; t.calls++; return r; };
    if (won(await playGame(seed, p), seat)) t.mc[seat]++; }
  return t;
}
if (process.argv[2]) console.log(JSON.stringify(await shard(+process.argv[2], +process.argv[3])));
else {
  const self = decodeURIComponent(new URL(import.meta.url).pathname), exec = promisify(execFile);
  const child = (from, n) => exec('node', [self, from, n]).then((r) => JSON.parse(r.stdout));
  const [small, ...big] = await Promise.all([child(1000, 12), ...[0, 1, 2, 3].map((i) => child(5000 + i * 100, 100))]);
  const sum = (l) => l.reduce((a, b) => ({ greedy: a.greedy.map((x, i) => x + b.greedy[i]), mc: a.mc.map((x, i) => x + b.mc[i]), ms: a.ms + b.ms, calls: a.calls + b.calls }));
  for (const [label, t, n] of [['与 G 组相同的 12 副', small, 12], ['另外 400 副', sum(big), 400]]) {
    const f = ([l, r]) => `${l + r}/${n} (${Math.round((l + r) / n * 100)}%)，地主 ${l}/${n / 2}，农民 ${r}/${n / 2}`;
    console.log(`${label}\n  规则牌手 ${f(t.greedy)}\n  账本 + 抽样推演 ${f(t.mc)}，每步 ${(t.ms / t.calls).toFixed(1)}ms`);
  }
}
