// 给报告生成一局回放：真实的平台看图记录 + 当时的账本和建议。node ai-eval/report-data.mjs G1003
import { readFileSync, writeFileSync } from 'node:fs'; import { GAMES, AT } from './dist/BoardMasterAgent/data.js';
import { show } from '../rules/ddz.js'; import { openTable, add, hidden, leftOf, zoneOf } from '../rules/table.js'; import { advise } from '../rules/coach.js';
const id = process.argv[2], g = GAMES.find((x) => x.id === id), read = (f) => readFileSync(`ai-eval/results/agent/${f}.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const R = new Map(read('R1').map((r) => [r.id, r])), S = new Map(read('S2').map((r) => [r.id, r])); let t = openTable({ me: g.me, hand: g.hand });
const steps = g.log.map((x, i) => { const r = R.get(`${id}_${i}`), who = { me: '我', left: '左边', right: '右边' }[zoneOf(t, x.seat)] + (x.seat === 0 ? '（地主）' : x.seat === g.me ? '' : '（队友）'), rate = x.seat === g.me ? advise(t, g.budget).rate : null; t = add(t, x.cards);
  writeFileSync(`docs/report/img/r${i}.jpg`, readFileSync(`ai-eval/dist/BoardMasterAgent/assets/${id}.jpg`).subarray(AT[g.photos[i]][1], AT[g.photos[i]][2]));
  return [who, show(x.cards), r.note.looks, r.note.why[0] || '', x.seat === g.me ? (S.get(`S${id}_${i}`)?.text || '').trim().replace(/\n/g, ' ') : '', rate, hidden(t), leftOf(t)]; });
console.log(JSON.stringify(steps)); console.error(g.win, g.me, show(g.hand.flatMap((n, r) => Array(n).fill(r))), steps.length);
