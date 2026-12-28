import assert from 'node:assert/strict';
import { parseFen, legal, mates, inCheck } from '../rules/xiangqi.js';
const start = parseFen('rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR');
assert.equal(legal(start, true).length, 44); assert.equal(legal(start, false).length, 44); assert(!inCheck(start, true));
assert(inCheck(parseFen('4k4/9/9/9/9/9/9/9/9/4K4'), true), '将帅照面');
assert.equal(mates(start).length, 0);
assert(mates(parseFen('4k4/R8/9/9/9/9/9/9/8R/3K5')).includes('i1-i9'));
console.log('xiangqi 全过');
