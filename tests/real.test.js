// 真实照片题组自检：全对必须满分，乱答不得分。需先跑 node ai-eval/build-real.mjs
import { writeFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { execFileSync } from 'node:child_process'; import assert from 'node:assert';
import { runGroup } from '../ai-eval/dist/BoardMasterReal/run.js';
const dir = mkdtempSync(join(tmpdir(), 'real-'));
for (const [name, reply, want] of [['全对', (t) => JSON.stringify(t), true], ['乱答', () => '{"cards":["S3","S3"]}', false]]) {
  const rows = []; await runGroup('V', async () => ({ say: async (_, o) => ({ text: reply(o.truth), ms: 1 }), end() {} }), (r) => rows.push(JSON.stringify({ round: 1, ...r })));
  const f = join(dir, name); writeFileSync(f, rows.join('\n')); const out = execFileSync('node', ['ai-eval/score-real.mjs', f], { encoding: 'utf8' }); console.log(name + '\n' + out);
  for (const m of out.matchAll(/点数全对 (\d+)\/(\d+)/g)) assert(want ? m[1] === m[2] : m[1] === '0');
}
