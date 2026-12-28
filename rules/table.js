// 牌桌：由程序保管的一局牌。地主是 0 号，先出；之后按 0、1、2 轮流。只有这里能改账。
import { count, minus, total, has, beats, classify, FULL, RANKS } from './ddz.js';
import { audit, unseen, facts } from './ledger.js';

export const openTable = ({ me, hand }) => ({ me, start: hand.slice(), log: [] });
export const turnOf = (t) => t.log.length % 3;
export const zoneOf = (t, seat) => ['me', 'right', 'left'][(seat - t.me + 3) % 3];
const sum = (l) => l.reduce((c, x) => { for (const r of x.cards) c[r]++; return c; }, new Array(15).fill(0));
export const handOf = (t) => { const out = sum(t.log.filter((x) => x.seat === t.me)); return t.start.map((n, r) => n - out[r]); };
export const leftOf = (t) => [20, 17, 17].map((n, s) => n - t.log.reduce((a, x) => a + (x.seat === s ? x.cards.length : 0), 0));
// 场上要压的那一手。轮到谁，谁自己就是最大的，则为 null
function standing(t) { for (let i = t.log.length - 1; i >= Math.max(0, t.log.length - 2); i--) if (t.log[i].cards.length) return { prev: classify(t.log[i].cards), prevSeat: t.log[i].seat }; return { prev: null, prevSeat: -1 }; }
export const viewOf = (t) => ({ seat: t.me, hand: handOf(t), ...standing(t), log: t.log.slice(), left: leftOf(t) });
export const hidden = (t) => unseen(t.start, t.log.filter((x) => x.seat !== t.me));
export const factsOf = (t) => ({ ...facts(hidden(t)), left: leftOf(t) });
// sure：用户亲口确认过，或和刚给的建议一致。这样的一手锁定，后面的照片不能再改它
export const add = (t, cards, sure = false) => ({ ...t, log: [...t.log, { seat: turnOf(t), cards: cards.slice().sort((a, b) => a - b), ...(sure ? { sure } : {}) }] });
const same = (a, b) => a.length === b.length && count(a).join() === count(b).join();

// 核对一张照片。why：这一手为什么不可信；old：照片里前两手与账本不一致的地方
export function check(t, zones) {
  const seat = turnOf(t), cards = zones[zoneOf(t, seat)] || [], { prev } = standing(t), why = [];
  if (cards.includes(-1)) why.push('有认不出的牌');
  else if (seat === t.me) {
    if (!cards.length) { if (!prev) why.push('该我先出，却没看到牌'); } else { if (!has(handOf(t), cards)) why.push('我手里没有'); if (!beats(classify(cards), prev)) why.push('不合规'); }
  } else why.push(...audit({ cards, prev, left: leftOf(t)[seat], remaining: hidden(t) }));
  const old = [];
  for (let i = t.log.length - 1; i >= Math.max(0, t.log.length - 2); i--) { const z = zones[zoneOf(t, t.log[i].seat)] || []; if (!t.log[i].sure && !same(z, t.log[i].cards)) old.push({ at: i, cards: z }); }
  return { cards, why, old };
}
// 改掉早先记错的一手。改完整局仍要说得通才接受，否则返回 null
export function amend(t, at, cards) {
  if (t.log[at].sure) return null;
  let n = openTable({ me: t.me, hand: t.start });
  for (let i = 0; i < t.log.length; i++) { const c = i === at ? cards : t.log[i].cards, z = { [zoneOf(n, turnOf(n))]: c }; if (check(n, z).why.length) return null; n = add(n, c, t.log[i].sure); }
  return n;
}
export { same, RANKS, FULL, total, minus };
