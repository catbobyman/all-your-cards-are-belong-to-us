// 记牌账本：牌局记录由程序保管。照片识别结果先过这里的核对，再入账。
import { FULL, beats, classify, minus, count, total } from './ddz.js';

export function unseen(myHand, log) {            // 还没露面的牌 = 整副 - 我手里的 - 所有人打出的
  let c = FULL.map((n, r) => n - myHand[r]);
  for (const x of log) c = minus(c, x.cards);
  return c;
}
// 核对一次识别结果。返回原因数组，空数组 = 可以入账
export function audit({ cards, prev, left, remaining }) {
  if (!cards.length) return prev ? [] : ['该他先出，却没看到牌'];
  const why = [], m = classify(cards), c = count(cards);
  if (!m) why.push('不成牌型');
  else if (!beats(m, prev)) why.push('压不过上一手');
  if (c.some((n, r) => n > Math.max(0, remaining[r]))) why.push('超过剩余张数');
  if (cards.length > left) why.push('超过他的手牌数');
  return why;
}
export function facts(rem) {                      // 给用户看的提示
  const names = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
  return { bombs: names.filter((_, r) => rem[r] === 4), rocket: !!(rem[13] && rem[14]), big: { 大王: rem[14], 小王: rem[13], 2: rem[12], A: rem[11] }, total: total(rem) };
}
