// 端到端测评自检：全对的假模型必须满分；偶尔看错的必须触发重看，且账本仍然全对。需要先跑 node ai-eval/build-agent.mjs
import assert from 'node:assert/strict'; import { TASKS, runGroup } from '../ai-eval/dist/BoardMasterAgent/run.js';
const run = async (g, reply) => { const rows = []; await runGroup(g, async () => ({ say: async (x, o = {}) => ({ text: reply(o, x), ms: 1 }), end() {} }), (r) => rows.push(r)); return rows; };
const full = (o) => (typeof o.truth === 'string' ? o.truth : JSON.stringify(o.truth)); let n = 0;
const [r, s, a, bad] = await Promise.all([run('R', full), run('S', full), run('A', full), run('R', (o, x) => (++n % 9 === 0 ? full(o).replace(/"8"/, '"9"').replace(/"J"/, '"J","J"') : full(o)))]);
const sums = (l) => l.filter((x) => x.sum).map((x) => x.sum);
assert(sums(r).every((x) => x.ledgerOk && !x.retried && x.sameAdvice === x.turns)); assert(s.every((x) => x.ok)); assert(a.length && a.every((x) => !x.err));
assert(sums(bad).reduce((t, x) => t + x.retried, 0) > 0); console.log('agent 全过；偶尔看错时重看', sums(bad).reduce((t, x) => t + x.retried, 0), '次，账本全对', sums(bad).filter((x) => x.ledgerOk).length + '/' + sums(bad).length, `；S ${s.length} 题 A ${a.length} 题`);
