// 用假模型检验测评本身：全对的模型必须拿满分，乱答的模型不能拿分。需要先跑 node ai-eval/build.mjs
import { writeFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { TASKS, runGroup } from '../ai-eval/dist/BoardMasterProbe/run.js';
import { execFileSync } from 'node:child_process';
const dir = mkdtempSync(join(tmpdir(), 'board-'));
for (const [name, reply] of [['全对', (o) => (typeof o.truth === 'string' ? o.truth : JSON.stringify(o.truth))], ['乱答', () => '{"cards":["S3"],"n":99,"pick":999,"move":"a0-a0","fen":"9"}']]) {
  const rows = [], S = async () => ({ say: async (_, o = {}) => ({ text: reply(o), ms: 1 }), end() {} });
  await Promise.all(Object.keys(TASKS).map((g) => runGroup(g, S, (r) => rows.push(JSON.stringify({ round: 1, ...r })))));
  const f = join(dir, name + '.jsonl'); writeFileSync(f, rows.join('\n'));
  console.log(`===== 假模型：${name}\n` + execFileSync('node', ['ai-eval/score.mjs', f], { encoding: 'utf8' }).replace(/^ +用时.*\n/gm, ''));
}
