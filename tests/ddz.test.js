import assert from 'node:assert/strict';
import { classify, beats, moves, deal, total, has, playGame, parseRank, rng, count, FULL, minus } from '../rules/ddz.js';
import { unseen, audit } from '../rules/ledger.js';
import { greedy, monteCarlo } from '../rules/bot.js';
const C = (s) => s.split(' ').map(parseRank), T = (s) => { const m = classify(C(s)); return m && `${m.type}:${m.main}:${m.len}`; };
assert.equal(T('3'), 'single:0:1'); assert.equal(T('小王 大王'), 'rocket:14:1'); assert.equal(T('2 2'), 'pair:12:1'); assert.equal(T('3 4'), null);
assert.equal(T('7 7 7 7'), 'bomb:4:1'); assert.equal(T('7 7 7 3'), 'triple1:4:1'); assert.equal(T('7 7 7 3 3'), 'triple2:4:1'); assert.equal(T('7 7 7 3 4'), null);
assert.equal(T('10 J Q K A'), 'straight:7:5'); assert.equal(T('J Q K A 2'), null); assert.equal(T('3 3 4 4 5 5'), 'pairs:0:3'); assert.equal(T('3 3 4 4'), null);
assert.equal(T('3 3 3 4 4 4'), 'triple:0:2'); assert.equal(T('3 3 3 4 4 4 5 6'), 'triple1:0:2'); assert.equal(T('3 3 3 4 4 4 5 5 6 6'), 'triple2:0:2'); assert.equal(T('A A A 2 2 2'), null);
assert.equal(T('5 5 5 5 3 4'), 'four2:2:1'); assert.equal(T('5 5 5 5 3 3 4 4'), 'four22:2:1');
const B = (a, b) => beats(classify(C(a)), classify(C(b)));
assert(B('4 4 4 4', '2')); assert(!B('4 4', '2')); assert(B('小王 大王', '2 2 2 2')); assert(!B('5 5 5 5', '6 6 6 6')); assert(B('大王', '小王')); assert(!B('4 5 6 7 8 9', '3 4 5 6 7'));
assert.deepEqual(audit({ cards: C('5 5 5 5'), prev: null, left: 17, remaining: minus(FULL, C('5')) }), ['超过剩余张数']);
let ll = 0, mcFarmer = 0, bad = 0;
for (let s = 1; s <= 200; s++) {
  const h = deal(s); assert.deepEqual(h.map(total), [20, 17, 17]);
  for (const m of moves(h[0])) assert(has(h[0], m.cards));
  const g = await playGame(s, [greedy, greedy, greedy]); bad += g.bad.length; ll += g.landlordWins;
  const spent = count(g.log.flatMap((x) => x.cards)); assert(spent.every((n, r) => n <= FULL[r]));
  assert(unseen(h[1], g.log.filter((x) => x.seat !== 1)).every((n) => n >= 0));
}
assert.equal(bad, 0);
console.log('ddz 全过；规则牌手互打，地主胜率', ll / 200);
