// 两种看法对照：同一张照片用“只裁牌桌”和“裁切并转正”各认一次，点数一致才采信。node ai-eval/agree-real.mjs <jsonl...>
import { readFileSync } from 'node:fs'; import { parseRank } from '../rules/ddz.js';
const { sets } = JSON.parse(readFileSync(new URL('./real/truth.json', import.meta.url), 'utf8')), rows = process.argv.slice(2).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
const key = (c) => [...new Set(c)].map((x) => parseRank(String(x).replace(/^[SHCD](?=.)/i, ''))).sort((a, b) => a - b).join();
const read = (r) => { try { return key(JSON.parse(r.text.match(/\{[\s\S]*\}/)[0]).cards); } catch (e) { return null; } };
for (const [k, s] of Object.entries(sets)) { if (!s.crop) continue; let n = 0, agree = 0, good = 0;
  for (const [f, t] of Object.entries(s.shots)) for (const round of [1, 2]) { const at = (c) => rows.find((r) => r.id === `V${k}${f}_${c}` && r.round === round), a = at('zoom'), b = at('turn'); if (!a || !b) continue; n++; if (read(a) !== null && read(a) === read(b)) { agree++; if (read(a) === key(t ? t.split(' ') : [])) good++; else console.log('  一致但错', k, f, t, '｜', a.text); } }
  console.log(`${s.name}：${n} 次里 ${agree} 次两种看法一致，其中 ${good} 次全对`); }
