import assert from 'node:assert'; import { readFileSync } from 'node:fs'; import { settle, clean, key } from '../rules/look.js'; import { score } from '../ai-eval/score-look.mjs';
assert.deepEqual(clean(['H9', 'H9', 'JOKER', 'BJ', 'D10']), ['H9', '小王', 'D10']); assert.equal(key(['S6', '小王']), key(['小王', 'H6']));
const A = ['H9'], B = ['H6'];
assert.equal(settle([A, A, A, B], { need: 3 }).ok, true); assert.equal(settle([A, A, B, B], { need: 2 }).ok, false); assert.equal(settle([A, A, B, []], { need: 3 }).ok, false);
assert.equal(settle([[], [], [], A], { need: 3 }).ok, false); assert.equal(settle([[], [], [], []], { need: 3 }).ok, true); assert.equal(settle([A, A], { need: 2, count: 2 }).why, '张数对不上');
const rd = (f) => JSON.parse(readFileSync(new URL('../ai-eval/real/' + f, import.meta.url), 'utf8')), sets = { ...rd('truth.json').sets, ...rd('holdout.json') };
const rows = (fn) => Object.entries(sets).flatMap(([k, s]) => Object.entries(s.shots).flatMap(([f, t]) => (k === 'yellow' ? ['t0', 'h0', 'h30'] : ['t0', 't90', 't180', 't270']).map((c) => ({ id: `V${k}${f}_${c}`, err: '', text: fn(t.split(' ').filter(Boolean)) }))));
for (const o of Object.values(score(rows((t) => JSON.stringify({ cards: t }))))) { assert.equal(o.right, o.n); assert.equal(o.plain, o.n); }
for (const o of Object.values(score(rows(() => '看不清')))) { assert.equal(o.right + o.plain, 0); assert.equal(o.kept, 0); }
for (const o of Object.values(score(rows(() => '{"cards":["S7"]}')))) assert.equal(o.right, 0);
console.log('look 全过');
