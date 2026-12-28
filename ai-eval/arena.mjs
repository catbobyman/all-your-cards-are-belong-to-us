// 程序对打：node ai-eval/arena.mjs <起始种子> <副数> <陪打设置> [对手]。同一副牌、同一座位，分别由规则牌手和陪打程序来打，成对比较。
// 设置写成 samples:width；对手 greedy（默认）或 strong（会推演的牌手）。自动分到多个进程。
import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import { performance } from 'node:perf_hooks';
import { playGame, rng } from '../rules/ddz.js'; import { greedy, monteCarlo } from '../rules/bot.js';
export const won = (g, seat) => (seat === 0 ? g.landlordWins : !g.landlordWins);
const args = process.argv.slice(2), self = decodeURIComponent(new URL(import.meta.url).pathname);
async function shard(from, n, conf, foe) {
  const [samples, width] = conf.split(':').map(Number), out = [];
  for (let seed = from; seed < from + n; seed++) { const seat = seed % 2 ? 1 + (seed >> 1) % 2 : 0, ms = [];
    const others = (k) => [0, 1, 2].map((i) => (foe === 'strong' ? monteCarlo(rng(seed * 7 + i + k), 40, 8) : greedy));
    const base = others(0); base[seat] = greedy; const a = won(await playGame(seed, base), seat);
    const p = others(0), mc = monteCarlo(rng(seed * 13), samples, width); p[seat] = (v) => { const t = performance.now(), r = mc(v); ms.push(performance.now() - t); return r; };
    const g = await playGame(seed, p); out.push([seat, +a, +won(g, seat), g.bad.length, ms]); }
  return out;
}
if (args[0] === 'shard') console.log(JSON.stringify(await shard(+args[1], +args[2], args[3], args[4])));
else {
  const [from, n, conf, foe = 'greedy'] = args, W = 10, exec = promisify(execFile), size = Math.ceil(+n / W);
  const rows = (await Promise.all(Array.from({ length: W }, (_, i) => exec('node', [self, 'shard', +from + i * size, size, conf, foe], { maxBuffer: 1 << 28 })))).flatMap((r) => JSON.parse(r.stdout));
  const pc = (l, k) => `${(l.reduce((a, r) => a + r[k], 0) / l.length * 100).toFixed(1)}%`, L = rows.filter((r) => !r[0]), F = rows.filter((r) => r[0]), ms = rows.flatMap((r) => r[4]).sort((a, b) => a - b), N = rows.length;
  const d = rows.map((r) => r[2] - r[1]), m = d.reduce((a, b) => a + b) / N, se = Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / N / N);
  console.log(`${conf} 对 ${foe}，${N} 副：规则 ${pc(rows, 1)}（地主 ${pc(L, 1)} 农民 ${pc(F, 1)}）→ 陪打 ${pc(rows, 2)}（地主 ${pc(L, 2)} 农民 ${pc(F, 2)}）；提升 ${(m * 100).toFixed(1)} ± ${(se * 196).toFixed(1)} 个点；违规 ${rows.reduce((a, r) => a + r[3], 0)}；每步中位 ${ms[ms.length >> 1].toFixed(1)}ms，P95 ${ms[Math.floor(ms.length * .95)].toFixed(1)}ms，最长 ${ms.at(-1).toFixed(0)}ms`);
}
