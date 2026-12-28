// 陪打：把「看图、核对、记账、算牌、说人话」串起来。看图和说话的模型由调用方传进来，这里不碰平台。
import { rng, classify, RANKS, show } from './ddz.js';
import { analyse, analyseSoft, keyOf } from './bot.js';
import { check, add, amend, viewOf, factsOf, handOf, same, turnOf, zoneOf } from './table.js';

// 看一手牌。see(第几次) 返回 { me, left, right }（点数下标数组）。最多看 3 次，还不行就请用户说一声
// expect：轮到我时程序刚给的建议。看到的和建议不同，可能是看错，也可能是用户没照做，两次都不同就问一句
export async function watch(t, see, askUser, expect = null) {
  const reads = [], note = { looks: 0, why: [], amended: 0, asked: false }, zone = zoneOf(t, turnOf(t));
  for (let k = 0; k < 3; k++) {
    const z = await see(k); note.looks++; if (!z) { note.why.push('没有答案'); continue; }
    const c = check(t, z); reads.push(z); if (expect && !c.why.length && !same(c.cards, expect)) c.why.push('和建议不同');
    if (!c.why.length && !c.old.length) return { table: add(t, c.cards, !!expect), note };
    note.why.push([...c.why, ...c.old.map(() => '和账本对不上')].join('、'));
    // 两次看到的一样：如果只是早先记错了，就改账；改完整局说得通才算数
    const twin = reads.slice(0, -1).find((o) => ['me', 'left', 'right'].every((s) => same(o[s] || [], z[s] || [])));
    if (twin && !(expect && !same(c.cards, expect))) { let fixed = t; for (const o of c.old) fixed = fixed && amend(fixed, o.at, o.cards); if (fixed && !check(fixed, z).why.length) { note.amended += c.old.length; return { table: add(fixed, c.cards, !!expect), note }; } }
  }
  // 三次都没有完全对上：这一手有两次相同且合规，就先入账
  const ok = reads.map((z) => check(t, z)).filter((c) => !c.why.length && (!expect || same(c.cards, expect))), pair = ok.find((c, i) => ok.some((d, j) => j !== i && same(c.cards, d.cards)));
  if (pair) return { table: add(t, pair.cards, !!expect), note };
  note.asked = true; return { table: add(t, await askUser(zone), true), note };
}
// 给建议。随机数由局面决定：同样的账，每次建议都一样
const seedOf = (t, v) => rng((keyOf(v.hand) % 2147483647) + t.log.length * 7919), pick = (top) => ({ cards: top[0].cards, rate: top[0].rate, second: top[1] || null });
export function advise(t, budget) { const v = viewOf(t); return pick(analyse(v, seedOf(t, v), budget)); }
export async function adviseSoft(t, budget) { const v = viewOf(t); return pick(await analyseSoft(v, seedOf(t, v), budget)); }   // 眼镜上用这个
const R = (r) => RANKS[r], NAME = { single: (m) => (m.main > 12 ? R(m.main) : `一张${R(m.main)}`), pair: (m) => `一对${R(m.main)}`, bomb: (m) => `${R(m.main)}炸弹`, rocket: () => '王炸', straight: (m) => `${R(m.main)}到${R(m.main + m.len - 1)}顺子`, pairs: (m) => `${R(m.main)}到${R(m.main + m.len - 1)}连对` };
const plural = (m) => (m.len > 1 ? `${R(m.main)}到${R(m.main + m.len - 1)}飞机` : `三张${R(m.main)}`);
// 一手牌的叫法。带牌也说清楚
export function call(cards) {
  if (!cards.length) return '不出'; const m = classify(cards); if (NAME[m.type]) return NAME[m.type](m);
  const body = m.type.startsWith('four') ? [m.main] : Array.from({ length: m.len }, (_, i) => m.main + i), k = m.type.startsWith('four') ? 4 : 3, rest = cards.slice();
  for (const r of body) for (let i = 0; i < k; i++) rest.splice(rest.indexOf(r), 1);
  return (k === 4 ? `四张${R(m.main)}` : plural(m)) + (rest.length ? `带${show(rest)}` : '');
}
export function brief(t, a) {
  const f = factsOf(t), h = handOf(t), where = (r) => (h[r] ? '在你手里' : f.big[RANKS[r]] ? '还在外面' : '已经打出'), king = { 小王: where(13), 大王: where(14) };
  const side = [0, 1, 2].filter((s) => s !== t.me).map((s) => `${zoneOf(t, s) === 'left' ? '左边' : '右边'}（${s === 0 ? '地主' : t.me === 0 ? '对手' : '队友'}）剩${f.left[s]}张`);
  return { king, say: call(a.cards), lines: [`建议：${call(a.cards)}`, ...side, `外面的2还有${f.big[2]}张`, `小王${king.小王}，大王${king.大王}`, `外面可能的炸弹：${f.bombs.length ? f.bombs.join('、') : '没有'}`] };
}
const squash = (s) => String(s).replace(/[\s，。！？、,.!?“”"：:]/g, '');
// 检查模型说的话：必须原样说出建议；不能提到材料之外的牌；太长也不行。不合格就用程序自己的一句
export function speak(text, b) {
  const s = squash(text), say = squash(b.say), bad = [];
  // 「出A」就是「一张A」，「别出」「过牌」就是「不出」，都算说清楚了
  const one = say.match(/^一张(.+)$/), alias = say === '不出' ? /别出|先别|过牌/ : one ? new RegExp('出张?' + one[1] + '(?![0-9JQKA])') : null;
  if (!s.includes(say) && !(alias && alias.test(s))) bad.push('没说出建议'); if (say !== '不出' && /不出|别出|过牌/.test(s)) bad.push('意思相反');
  if (/赢|肯定|一定|不怕大王/.test(s)) bad.push('没根据的判断'); if (s.length > 40) bad.push('太长');
  // 「几张」要和材料里同一个对象的张数一致；其余提到的牌必须在材料里出现过
  const src = squash(b.lines.join('；').replace(/（[^）]*）/g, '')), rest = s.includes(say) ? s.replace(say, '|') : alias ? s.replace(alias, '|') : s;
  const claims = (x) => [...x.matchAll(/(左边|右边|小王|大王|2)(?:只|还|就|仅|有|剩|下|是|了)*?(\d+|[一两二三四没])张/g)].map((m) => m[1] + ({ 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 没: 0 }[m[2]] ?? +m[2]));
  const truth = new Set(claims(src)), lie = claims(rest).filter((x) => !truth.has(x)); if (lie.length) bad.push('张数不对 ' + lie.join(' '));
  for (const k of ['小王', '大王']) if (b.king[k] !== '已经打出' && new RegExp(k + '(都|已经?|早就?)*(出了|出过|打出|出完|没了)').test(rest)) bad.push(k + '其实' + b.king[k]);
  const tokens = (x) => x.replace(/\d+张/g, '').match(/10|小王|大王|王炸|[2-9JQKA]/g) || [], known = new Set(tokens(src)), extra = tokens(rest).filter((x) => !known.has(x)); if (extra.length) bad.push('提到材料里没有的 ' + extra.join(' '));
  return { ok: !bad.length, bad, text: bad.length ? (b.say === '不出' ? '这手不出。' : `建议出${b.say}。`) : String(text).trim() };
}
