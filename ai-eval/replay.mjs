// 用平台录下的真实看图回答离线重放整局，检验改过的核对规则：node ai-eval/replay.mjs <R*.jsonl...>。录下的次数不够时沿用最后一次回答
import { readFileSync } from 'node:fs'; import { GAMES } from './dist/BoardMasterAgent/data.js'; import { TASKS, json } from './dist/BoardMasterAgent/run.js';
for (const f of process.argv.slice(2)) {
  const rows = new Map(readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.id, r])), here = GAMES.filter((g) => rows.has(g.id)).map((g) => g.id), used = new Map(), out = [];
  for (const t of TASKS.R(here)) out.push(await t.run(async () => ({ say: async (_, o) => { const l = rows.get(o.image).text.split(' || '), k = used.get(o.image) || 0; used.set(o.image, k + 1); return { text: l[Math.min(k, l.length - 1)], ms: 0 }; }, end() {} }), () => {}));
  const s = (k) => out.reduce((a, r) => a + r.sum[k], 0); console.log(`${f.split('/').pop()}：${out.length} 局 ${s('plies')} 手；账本全对 ${out.filter((r) => r.sum.ledgerOk).length}/${out.length}；记错 ${s('wrongPly')} 手；重看 ${s('retried')} 手；问用户 ${s('asked')} 次；改账 ${s('amended')}；建议一致 ${s('sameAdvice')}/${s('turns')}；赢 ${out.filter((r) => r.sum.win && !r.sum.diff.length).length}`);
}
