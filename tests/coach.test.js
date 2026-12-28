// 陪打流程测试：看错了要能发现、能改账；账没错时建议必须合规
import assert from 'node:assert/strict';
import { RANKS, parseRank, deal, playGame, has, beats, classify } from '../rules/ddz.js';
import { greedy } from '../rules/bot.js';
import { openTable, add, check, amend, viewOf, hidden, handOf, leftOf, turnOf } from '../rules/table.js';
import { watch, advise, adviseSoft, call, brief, speak } from '../rules/coach.js';
const C = (s) => (s ? s.split(' ').map(parseRank) : []);
for (let s = 1; s <= 150; s++) { const me = s % 3, g = await playGame(s, [greedy, greedy, (v) => {   // 牌桌算出的局面必须和真实牌局一致
  if (me === 2) { let t = openTable({ me, hand: deal(s)[me] }); for (const x of v.log) t = add(t, x.cards); const w = viewOf(t); assert.deepEqual([w.hand, w.prev, w.prevSeat, w.left], [v.hand, v.prev, v.prevSeat, v.left]); } return greedy(v); }]);
  let t = openTable({ me, hand: deal(s)[me] }); const z = { me: [], left: [], right: [] };
  for (const x of g.log) { const key = ['me', 'right', 'left'][(x.seat - me + 3) % 3]; z[key] = x.cards; const c = check(t, z); assert.deepEqual([c.why, c.old], [[], []]); t = add(t, x.cards); }
  assert(hidden(t).every((n) => n >= 0)); assert(handOf(t).every((n) => n >= 0)); assert(leftOf(t).includes(0)); }
// 固定场景：地主出 J J，被看成 J J J
const hand = deal(5)[1], t0 = openTable({ me: 1, hand }), Z = (l) => ({ left: C(l), right: [], me: [] }), never = async () => { throw new Error('不该问用户'); };
let r = await watch(t0, async (k) => Z(k ? '4 4' : '4 5'), never); assert.deepEqual(r.table.log[0].cards, C('4 4')); assert.equal(r.note.looks, 2);
r = await watch(t0, async () => Z('4 5'), async () => C('4 4')); assert(r.note.asked); assert.deepEqual(r.table.log[0].cards, C('4 4'));
let t = add(t0, C('8')); r = await watch(t, async () => ({ left: C('9'), right: [], me: [] }), never); assert.equal(r.note.amended, 1); assert.deepEqual(r.table.log[0].cards, C('9'), '早先看错的一手被改过来');
assert.equal(amend(t, 0, C('8 9')), null, '不合规的改动不接受');
for (let s = 1; s <= 12; s++) await playGame(s, [greedy, async (v) => { let q = openTable({ me: 1, hand: deal(s)[1] }); for (const x of v.log) q = add(q, x.cards); const a = advise(q, { samples: 40, width: 8 }); assert.deepEqual(a, await adviseSoft(q, { samples: 40, width: 8 }), '分段算结果一样'); assert.deepEqual(a, advise(q, { samples: 40, width: 8 }), '同局面同建议'); assert(!a.cards.length ? v.prev : has(v.hand, a.cards) && beats(classify(a.cards), v.prev)); return a.cards; }, greedy]);
assert.equal(call(C('8 8')), '一对8'); assert.equal(call(C('5 6 7 8 9')), '5到9顺子'); assert.equal(call(C('8 8 8 3')), '三张8带3'); assert.equal(call(C('5 5 5 6 6 6 J 2')), '5到6飞机带J 2'); assert.equal(call([]), '不出'); assert.equal(call(C('4 4 4 4 3 5')), '四张4带3 5');
const own = openTable({ me: 0, hand: deal(5)[0] }), pairOf = deal(5)[0].findIndex((n) => n >= 2), mine2 = (n) => ({ left: [], right: [], me: new Array(n).fill(pairOf) });
r = await watch(own, async () => mine2(2), async () => [pairOf], [pairOf]); assert(r.note.asked && r.table.log[0].cards.length === 1, '我出的牌和建议不同要确认');
r = await watch(own, async (k) => mine2(k ? 1 : 2), never, [pairOf]); assert.equal(r.table.log[0].cards.length, 1);
assert.equal(amend(add(t0, C('8'), true), 0, C('9')), null, '确认过的不再改');
const b = brief(t0, { cards: C('8 8') }); assert(speak('出一对8，稳一点', b).ok); assert(!speak('出一对9', b).ok); const mine = [3, 5, 6, 7, 9, 10, 11].find((r) => hand[r] && !b.lines[0].includes(RANKS[r])); assert(!speak(`出一对8，小心${RANKS[mine]}`, b).ok); assert(speak('出一对8，左边还剩20张', b).ok); assert(!speak('出一对8，左边只剩2张', b).ok); assert(!speak('出一对8，大王还有两张', b).ok); assert.equal(speak('嗯', b).text, '建议出一对8。');
const kb = { ...b, king: { 小王: '还在外面', 大王: '在你手里' } }; assert(!speak('出一对8，大王已经出了', kb).ok); assert(speak('出一对8，大王在你手里', kb).ok);
const bA = brief(t0, { cards: C('A') }), b0 = brief(t0, { cards: [] }); assert(speak('出A，左边还剩20张', bA).ok); assert(!speak('出10，左边还剩20张', bA).ok); assert(speak('别出，左边还剩20张', b0).ok); assert(!speak('别出，留着一张A', bA).ok); assert(!speak('出A，稳赢', bA).ok);
assert(speak('出A，外面的2还有4张', { ...bA, lines: ['建议：一张A', '外面的2还有4张'] }).ok); assert(!speak('出A，外面的2还有3张', { ...bA, lines: ['建议：一张A', '外面的2还有4张'] }).ok);
console.log('coach 全过');
