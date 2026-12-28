// 两个程序牌手：greedy（规则）和 monteCarlo（按账本抽样推演）。
import { moves, minus, total, list, shuffle, beats, classify } from './ddz.js';
import { unseen } from './ledger.js';

// 粗估还要几手出完
// 推演里同一手牌会反复出现，记住算过的结果；满了就清空，内存有上限
const memo = (max) => { let m = new Map(); return (k, f) => { let v = m.get(k); if (v === undefined) { if (m.size >= max) m = new Map(); m.set(k, v = f()); } return v; }; };
// 两段式的键：先按要压的牌分组，再按手牌查。避免拼字符串
const memo2 = (max) => { let m = new Map(), n = 0; return (k, g, f) => { let t = m.get(g); if (!t) m.set(g, t = new Map()); let v = t.get(k); if (v === undefined) { v = f(); if (++n > max) { m = new Map(); n = 1; m.set(g, t = new Map()); } t.set(k, v); } return v; }; };
const stepMemo = memo(60000), playMemo = memo2(60000), moveMemo = memo2(20000);
export const keyOf = (h) => { let k = 0; for (let i = 0; i < 15; i++) k = k * 5 + h[i]; return k; };   // 5^15 < 2^53，不会撞
export const steps = (hand) => stepMemo(keyOf(hand), () => countSteps(hand));
const TYPES = ['single', 'pair', 'triple', 'triple1', 'triple2', 'straight', 'pairs', 'bomb', 'rocket', 'four2', 'four22'];
const prevKey = (p) => (p ? 1 + TYPES.indexOf(p.type) + 11 * (p.main + 15 * p.len) : 0);
const movesOf = (hand, prev) => moveMemo(keyOf(hand), prevKey(prev), () => moves(hand, prev));
function countSteps(hand) {
  const h = hand.slice(); let n = 0, triples = 0;
  if (h[13] && h[14]) { h[13] = h[14] = 0; n++; }
  for (let r = 0; r < 13; r++) if (h[r] === 4) { h[r] = 0; n++; }
  for (const [k, min] of [[3, 2], [1, 5], [2, 3]]) for (let s = 0; s <= 11; s++) {
    let e = s; while (e <= 11 && (k === 1 ? h[e] === 1 || h[e] === 2 : h[e] >= k && h[e] < 4)) e++;
    if (e - s >= min && (k !== 1 || h.slice(s, e).filter((x) => x === 1).length >= 4)) { for (let i = s; i < e; i++) h[i] -= k; n++; if (k === 3) triples += e - s; s = e; }
  }
  let ones = 0, twos = 0;
  for (const x of h) { if (x === 3) { triples++; n++; } else if (x === 2) twos++; else if (x === 1) ones++; }
  return n + Math.max(0, ones + twos - triples);
}
const size = (m) => (m.type === 'rocket' ? 40 : m.type === 'bomb' ? 30 : m.main);
// 规则牌手的选择只取决于：手牌、上一手、是否危险、上一手是谁出的
export function greedy(view) {
  const { hand, prev, prevSeat, seat, left } = view, danger = seat === 0 ? Math.min(left[1], left[2]) <= 2 : left[0] <= 2;
  const mate = seat !== 0 && prevSeat > 0, soft = mate && prev && (left[prevSeat] <= 5 || prev.main >= 8);
  return playMemo(keyOf(hand) * 8 + (danger ? 4 : 0) + (mate ? 2 : 0) + (soft ? 1 : 0), prevKey(prev), () => choose(view));
}
function choose(view) {
  const { hand, prev, prevSeat, seat, left } = view, ms = movesOf(hand, prev);
  const win = ms.find((m) => m.cards.length === total(hand)); if (win) return win.cards;
  if (!ms.length) return [];
  const foes = seat === 0 ? [1, 2] : [0], danger = Math.min(...foes.map((s) => left[s])) <= 2;
  const now = steps(hand);
  const scored = ms.map((m) => ({ m, s: steps(minus(hand, m.cards)) + size(m) * 0.06 - (prev ? 0 : m.cards.length * 0.12) - (danger && !prev && m.cards.length > 2 ? 0.5 : 0) + (danger && !prev && m.type === 'single' ? 1 - m.main * 0.12 : 0) })).sort((a, b) => a.s - b.s);
  if (!prev) return scored[0].m.cards;
  if (seat !== 0 && prevSeat !== 0 && (left[prevSeat] <= 5 || prev.main >= 8)) return [];      // 不压队友的大牌
  const plain = scored.filter((x) => x.m.type !== 'bomb' && x.m.type !== 'rocket');
  if (plain.length && (danger || steps(minus(hand, plain[0].m.cards)) <= now)) return danger ? plain[plain.length - 1].m.cards : plain[0].m.cards;
  const boom = scored.find((x) => x.m.type === 'bomb' || x.m.type === 'rocket');
  return boom && foes.includes(prevSeat) && (danger || now <= 3) ? boom.m.cards : [];
}
function rollout(hands, turn, last, owner) {
  hands = hands.slice();
  for (let i = 0; i < 200; i++) {
    const prev = owner === turn ? null : last;
    const cards = greedy({ seat: turn, hand: hands[turn], prev, prevSeat: prev ? owner : -1, left: hands.map(total) });
    if (cards.length) { hands[turn] = minus(hands[turn], cards); last = classify(cards); owner = turn; if (!total(hands[turn])) return turn; }
    turn = (turn + 1) % 3;
  }
  return -1;
}
const sideWon = (seat, w) => (seat === 0 ? w === 0 : w === 1 || w === 2);
// 把没露面的牌随机分给另外两家
function guess(pool, view, rand) {
  const { seat, left, hand } = view, a = (seat + 1) % 3, b = (seat + 2) % 3, d = shuffle(pool, rand), hs = [];
  hs[seat] = hand; hs[a] = new Array(15).fill(0); hs[b] = new Array(15).fill(0);
  for (let i = 0; i < d.length; i++) hs[i < left[a] ? a : b][d[i]]++;
  return hs;
}
// 候选出牌：规则牌手的选择、不出、以及打完剩余手数最少的若干种
function candidates(view, width) {
  const { hand, prev } = view, key = (c) => c.join();
  const top = movesOf(hand, prev).map((m) => ({ c: m.cards, s: steps(minus(hand, m.cards)) + size(m) * 0.05 - m.cards.length * 0.1 })).sort((a, b) => a.s - b.s).slice(0, width).map((x) => x.c);
  return [...new Map([greedy(view), ...(prev ? [[]] : []), ...top].map((c) => [key(c), c])).values()];
}
// 推演写成可以分段跑的形式：每算完一次猜牌就交还一次控制权。平台上连续占用太久，页面会失去响应。
// 先每个候选各算一批，再把算力集中到领先的一半，直到用完预算。返回按胜率排好的候选
function* plan(view, rand, { samples = 400, width = 16 } = {}) {
  const { hand, prev, prevSeat, seat, log } = view, win = movesOf(hand, prev).find((m) => m.cards.length === total(hand));
  if (win) return [{ cards: win.cards, rate: 1, n: 0 }];
  let alive = candidates(view, width).map((cards) => ({ cards, won: 0, n: 0 }));
  if (alive.length === 1) return [{ cards: alive[0].cards, rate: null, n: 0 }];
  const pool = list(unseen(hand, log)), all = alive, rounds = Math.ceil(Math.log2(alive.length)), each = samples / rounds;
  for (let k = 0; k < rounds; k++) {
    const n = Math.round(each * Math.min(4, all.length / alive.length));
    for (let i = 0; i < n; i++) { const hs = guess(pool, view, rand);
      for (const c of alive) { const h = hs.slice(); h[seat] = minus(hand, c.cards); c.n++;
        if (sideWon(seat, rollout(h, (seat + 1) % 3, c.cards.length ? classify(c.cards) : prev, c.cards.length ? seat : prevSeat))) c.won++; } yield; }
    alive = alive.slice().sort((a, b) => b.won / b.n - a.won / a.n).slice(0, Math.max(2, Math.ceil(alive.length / 2)));
  }
  const rest = all.filter((c) => !alive.includes(c)).sort((a, b) => b.won / b.n - a.won / a.n);
  return [...alive.sort((a, b) => b.won / b.n - a.won / a.n), ...rest].map((c) => ({ cards: c.cards, rate: c.won / c.n, n: c.n }));
}
export function analyse(view, rand, budget) { const p = plan(view, rand, budget); for (;;) { const s = p.next(); if (s.done) return s.value; } }
// 同样的结果，每算 slice 毫秒让出一次
export async function analyseSoft(view, rand, budget, slice = 40) {
  const p = plan(view, rand, budget); let t = Date.now();
  for (;;) { const s = p.next(); if (s.done) return s.value; if (Date.now() - t >= slice) { await new Promise((r) => setTimeout(r, 0)); t = Date.now(); } }
}
export const monteCarlo = (rand, samples = 24, width = 8) => (view) => analyse(view, rand, { samples, width })[0].cards;
