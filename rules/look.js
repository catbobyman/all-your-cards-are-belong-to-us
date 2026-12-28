// 同一张照片换几种转法各认一遍，答案一致才采信，否则请玩家再看一眼。只比点数，斗地主不看花色。
const CARD = /^(?:([SHCD])(10|[2-9AJQK])|大王|小王)$/;
export const clean = (cards) => [...new Set((cards || []).map((c) => (c === 'JOKER' ? '小王' : c)).filter((c) => CARD.test(c)))];   // 一副牌里每张只有一张，重复的是把两个角数成了两张
export const rank = (c) => c.replace(/^[SHCD]/, '');
export const key = (cards) => clean(cards).map(rank).sort().join(' ');
// views：每种转法认出的牌；need：至少几次一致；count：已知应有几张（手牌由账本给出），不知道就不传
export function settle(views, { need, count } = {}) {
  const by = new Map(); for (const v of views) { const k = key(v); by.set(k, [...(by.get(k) || []), clean(v)]); }
  const top = [...by.values()].sort((a, b) => b.length - a.length), best = top[0] || [];
  if (best.length < need || (top[1] && top[1].length === best.length)) return { ok: false, why: '几次认得不一样' };
  if (!best[0].length && best.length < views.length) return { ok: false, why: '有几次没看到牌' };
  if (count != null && best[0].length !== count) return { ok: false, why: '张数对不上' };
  return { ok: true, cards: best[0], votes: best.length };
}
export const TABLE = { turns: [0, 90, 180, 270], need: 3 }, HAND = { need: 2 };
