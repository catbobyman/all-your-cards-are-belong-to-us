// 看错牌时还能不能赢：node ai-eval/faults.mjs [副数]。每次看图按给定概率看错一堆（多看、少看一张或点数认错）；重看时有一半概率错得一模一样。
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import { playGame, rng, deal } from '../rules/ddz.js'; import { greedy } from '../rules/bot.js';
import { openTable, zoneOf, turnOf, add, same } from '../rules/table.js'; import { watch, advise } from '../rules/coach.js';
const self = decodeURIComponent(new URL(import.meta.url).pathname), ARMS = [[0, 1], [.02, 1], [.05, 1], [.1, 1], [.05, 0]];
async function shard(from, n) {
  const out = [];
  for (let seed = from; seed < from + n; seed++) for (const [k, [err, guard]] of ARMS.entries()) {
    const seat = seed % 2 ? 1 + (seed >> 1) % 2 : 0, rand = rng(seed * 31 + k); let t = openTable({ me: seat, hand: deal(seed)[seat] }), looks = 0, plies = 0, asked = 0, dirty = 0, turns = 0, amended = 0;
    const slip = (cs) => { if (!cs.length || rand() >= err) return cs; const c = cs.slice(), i = Math.floor(rand() * c.length), w = rand(); if (w < .33) c.push(c[i]); else if (w < .66) c.splice(i, 1); else c[i] = Math.min(12, Math.max(0, c[i] + (rand() < .5 ? 1 : -1))); return c; };
    let expect = null; const player = async (v) => {
      for (let i = t.log.length; i < v.log.length; i++) {
        const real = { me: [], left: [], right: [] }; for (let j = Math.max(0, i - 2); j <= i; j++) real[zoneOf(t, v.log[j].seat)] = v.log[j].cards;
        let last = null; const see = async () => { if (last && rand() < .5) return last; return (last = Object.fromEntries(Object.entries(real).map(([z, c]) => [z, slip(c)]))); };
        plies++;
        if (guard) { const r = await watch(t, see, async () => { asked++; return v.log[i].cards; }, v.log[i].seat === seat ? expect : null); looks += r.note.looks; amended += r.note.amended; t = r.table; } else { looks++; t = add(t, (await see())[zoneOf(t, turnOf(t))]); }
      }
      turns++; if (t.log.some((x, i) => !same(x.cards, v.log[i].cards))) dirty++;
      try { expect = advise(t, { samples: 40, width: 10 }).cards; } catch (e) { expect = []; } return expect;
    };
    const p = [greedy, greedy, greedy]; p[seat] = player; const g = await playGame(seed, p); out.push([k, +(seat === 0 ? g.landlordWins : !g.landlordWins), plies, looks, asked, dirty, turns, g.bad.length, amended]);
  }
  return out;
}
if (process.argv[2] === 'shard') console.log(JSON.stringify(await shard(+process.argv[3], +process.argv[4])));
else {
  const N = +(process.argv[2] || 600), W = 10, exec = promisify(execFile), rows = (await Promise.all(Array.from({ length: W }, (_, i) => exec('node', [self, 'shard', 97000 + i * N / W, N / W], { maxBuffer: 1 << 28 })))).flatMap((r) => JSON.parse(r.stdout));
  for (const [k, [err, guard]] of ARMS.entries()) { const l = rows.filter((r) => r[0] === k), s = (i) => l.reduce((a, r) => a + r[i], 0); console.log(`每堆看错 ${err * 100}%${guard ? '' : '，关掉核对'}：赢 ${(s(1) / l.length * 100).toFixed(1)}%；每局多看 ${((s(3) - s(2)) / l.length).toFixed(1)} 次，问用户 ${(s(4) / l.length).toFixed(2)} 次，改账 ${(s(8) / l.length).toFixed(2)} 次；带着错账做决定 ${(s(5) / s(6) * 100).toFixed(1)}%；建议不合规 ${s(7)} 次 / ${s(6)}`); }
}
