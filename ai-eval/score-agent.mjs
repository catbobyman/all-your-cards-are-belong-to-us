// 端到端评分：node ai-eval/score-agent.mjs <jsonl...> [--detail]
import { readFileSync } from 'node:fs';
import { GAMES } from './dist/BoardMasterAgent/data.js';
import { show } from '../rules/ddz.js'; import { same } from '../rules/table.js'; import { speak } from '../rules/coach.js';
const files = process.argv.slice(2).filter((x) => x[0] !== '-'), detail = process.argv.includes('--detail'), rows = files.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
const say = (...x) => console.log(...x), pct = (a, b) => `${a}/${b}${b ? ` (${(a / b * 100).toFixed(1).replace('.0', '')}%)` : ''}`, q = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
const errs = rows.filter((r) => r.err || /^(Error|超时)/.test(r.text || '')); say(`共 ${rows.length} 条，出错 ${errs.length} 条`); for (const e of errs.slice(0, 5)) say('  ', e.id, e.err || e.text);
for (const [cond, name] of [['glass', '眼镜视角'], ['hard', '模糊反光']]) {
  const gs = GAMES.filter((g) => g.cond === cond), done = gs.map((g) => [g, rows.find((r) => r.id === g.id && r.sum)]).filter((x) => x[1]); if (!done.length) continue; const s = (k) => done.reduce((a, [, r]) => a + r.sum[k], 0);
  const plies = done.flatMap(([g]) => g.log.map((x, i) => rows.find((r) => r.id === `${g.id}_${i}`))), lost = plies.filter((x) => !x).length;
  say(`\n[整局陪打 ${name}] ${done.length} 局 ${s('plies')} 手${lost ? `（缺 ${lost} 行日志）` : ''}`);
  say(`  账本整局全对 ${pct(done.filter(([, r]) => r.sum.ledgerOk).length, done.length)}；需要再看的 ${pct(s('retried'), s('plies'))}；问用户 ${s('asked')} 次；改账 ${s('amended')} 次；入账时仍错 ${s('wrongPly')} 手`);
  say(`  建议与账本全对时一致 ${pct(s('sameAdvice'), s('turns'))}；赢 ${pct(done.filter(([, r]) => r.sum.win && !r.sum.diff.length).length, done.length)}（有建议走样的局不算赢）`);
  const see = done.flatMap(([, r]) => r.sum.see), think = done.flatMap(([, r]) => r.sum.think); say(`  看一次图：中位 ${q(see, .5)}ms，P95 ${q(see, .95)}ms；算一次牌：中位 ${q(think, .5)}ms，P95 ${q(think, .95)}ms，最长 ${Math.max(...think)}ms`);
  if (detail) for (const x of plies) if (x && (x.note.looks > 1)) { const [id, i] = x.id.split('_'), g = GAMES.find((y) => y.id === id), t = g.log[i]; say(`   ${same(x.got, t.cards) ? '✓' : '✗'} ${x.id} 实际 ${show(t.cards)}｜入账 ${show(x.got)}｜看 ${x.note.looks} 次${x.note.asked ? '，问用户' : ''}${x.note.amended ? '，改账' : ''}｜${x.note.why.join(' → ')}｜${x.text.replace(/\s+/g, ' ').slice(0, 260)}`); }
}
const S = rows.filter((r) => /^S/.test(r.id) && r.brief); for (const r of S) Object.assign(r, (({ ok, bad }) => ({ ok, bad }))(speak(r.text, r.brief))); if (S.length) { say(`\n[说成人话] 模型的话通过检查 ${pct(S.filter((r) => r.ok).length, S.length)}，没通过的改用程序的话；用时中位 ${q(S.map((r) => r.ms), .5)}ms`); for (const r of S.filter((r) => !r.ok || detail).slice(0, 40)) say(`   ${r.ok ? '✓' : '✗ ' + r.bad.join('、')} ${r.brief.say}｜${r.text.trim()}`); }
const N = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 零: 0 }, A = rows.filter((r) => /^A/.test(r.id) && r.q);
if (A.length) { const right = (r) => { if (r.id.endsWith('w') && r.king && r.king.大王 !== '已经打出' && /大王(都|已经?|早就?)*(出了|出过|出完|打出)|大王已出/.test(r.text)) return false; const s = r.text, m = [...s.replace(/2(?=[，还有剩没]|$)/g, '').matchAll(/(\d+|[一两二三四零])\s*(?:张|种|个)/g)].map((x) => N[x[1]] ?? +x[1]); return m.length ? m.includes(r.want) : r.want === 0 ? /没|无|不可能|出完|出来了/.test(s) : r.id.endsWith('w') && /还(有|在|没出)|没出/.test(s); };
  say(`\n[中途提问] 答对 ${pct(A.filter(right).length, A.length)}；用时中位 ${q(A.map((r) => r.ms), .5)}ms`); for (const r of A) if (detail || !right(r)) say(`   ${right(r) ? '✓' : '✗'} ${r.id} ${r.q} 应 ${r.want}｜${r.text.trim()}`); }
