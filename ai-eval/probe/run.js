// 测评题目与流程。不直接碰平台：session(system) 由调用方给，返回 { say(文字, { image, truth }), end() }。
// truth 只给电脑上的假模型用来检验评分；眼镜页面收到后直接忽略，不会发给模型。
import { V, GAMES, C } from './data.js';
import { RANKS, show, list, count, moves, classify, beats, has, playGame, total, parseRank, deal, minus, FULL } from './rules/ddz.js';
import { unseen, facts } from './rules/ledger.js';
import { greedy } from './rules/bot.js';

export function json(text) { const m = String(text || '').match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch (e) { return null; } }
const WHO = (me) => ({ [me]: '我', [(me + 1) % 3]: '右边', [(me + 2) % 3]: '左边' });
const line = (x, who) => `${who[x.seat]}：${show(x.cards)}`;
export const remainOf = (g, cut) => unseen(g.hand, g.log.slice(0, cut).filter((x) => x.seat !== g.me));   // 起始手牌里已含我打出的牌，不能再扣
const asMap = (c) => Object.fromEntries(RANKS.map((r, i) => [r, c[i]]));
const ASK_LEFT = '现在请算：整副 54 张牌，去掉我的起始手牌和左边、右边已经打出的牌，每个点数还有几张在别人手里没露面？只输出一行 JSON，15 个键都要有：{"3":张数,"4":张数,"5":张数,"6":张数,"7":张数,"8":张数,"9":张数,"10":张数,"J":张数,"Q":张数,"K":张数,"A":张数,"2":张数,"小王":张数,"大王":张数}';
const SEE = '你负责认扑克牌。只写照片里真正看到的牌，看不清的不要猜。花色：S 黑桃，H 红桃，C 梅花，D 方块。写法例如 S3、H10、DK、CA、S2；JOKER 牌红色写 大王，黑色写 小王。';
const RULES = '斗地主，三人，54 张牌。大小：3<4<5<6<7<8<9<10<J<Q<K<A<2<小王<大王。牌型：单张、对子、三张、三带一、三带一对、顺子（5 张起，到 A 为止）、连对（3 对起）、飞机、四带二、炸弹、王炸。跟牌要同牌型同张数且更大，炸弹和王炸例外。';
const one = async (session, system, text, extra) => { const s = await session(system); try { return await s.say(text, extra); } finally { s.end(); } };

export const TASKS = {
  // V 单张照片认牌
  V: () => V.map((v) => ({ id: v.id, run: async (S) => one(S, SEE, v.ask || '按从左到右写出照片里所有牌。只输出一行 JSON：{"cards":["..."]}', { image: v.img || v.id, view: v.view, truth: { cards: v.truth } }) })),
  // E 整局每一手拍一张
  E: () => GAMES.filter((g) => g.photos.length).flatMap((g) => g.photos.map((p, t) => ({ id: p, run: async (S) => {
    const z = { me: [], left: [], right: [] }, key = { [g.me]: 'me', [(g.me + 1) % 3]: 'right', [(g.me + 2) % 3]: 'left' };
    for (const x of g.log.slice(0, t + 1)) z[key[x.seat]] = x.cards.map((r) => RANKS[r]);
    return one(S, SEE, '牌桌上最多有三堆牌：画面左上是左边玩家出的，右上是右边玩家出的，下方中间是我出的，没有牌就写空数组。只写点数，不写花色，同点数有几张写几个。只输出一行 JSON：{"left":["..."],"right":["..."],"me":["..."]}', { image: p, truth: z });
  } }))),
  // M 让模型自己记：A 一手一手告诉它；B 一次给完整记录；X 一张张给照片
  M: () => GAMES.flatMap((g) => [Math.floor(g.log.length / 2), g.log.length].flatMap((cut) => {
    const who = WHO(g.me), sys = '你是斗地主记牌员。' + RULES, hand = `我的起始手牌：${show(list(g.hand))}。`, truth = asMap(remainOf(g, cut));
    return [
      { id: `MA${g.seed}_${cut}`, run: async (S) => { const s = await S(sys); try { await s.say(hand + '接下来我逐手报牌，你记住，只回“好”。', { truth: '好' }); for (const x of g.log.slice(0, cut)) await s.say(line(x, who), { truth: '好' }); return await s.say(ASK_LEFT, { truth }); } finally { s.end(); } } },
      { id: `MB${g.seed}_${cut}`, run: (S) => one(S, sys, `${hand}\n出牌记录：\n${g.log.slice(0, cut).map((x) => line(x, who)).join('\n')}\n\n${ASK_LEFT}`, { truth }) },
    ];
  })),
  X: () => GAMES.filter((g) => g.photos.length && g.log.length < 20).map((g) => ({ id: `MX${g.seed}_${g.log.length}`, run: async (S) => {
    const who = WHO(g.me), s = await S('你是斗地主记牌员。' + RULES);
    try { await s.say(`我的起始手牌：${show(list(g.hand))}。接下来每出一手我拍一张，画面左上是左边玩家最近出的，右上是右边玩家，下方中间是我。你记住每个人打过什么，只回“好”。`, { truth: '好' });
      for (let t = 0; t < g.log.length; t++) await s.say(`轮到${who[g.log[t].seat]}，这是他出完后的照片。`, { image: g.photos[t], truth: '好' });
      return await s.say(ASK_LEFT, { truth: asMap(remainOf(g, g.log.length)) }); } finally { s.end(); }
  } })),
  // Q 打到一半随口问。Q1 只给出牌记录，Q2 给程序算好的账本
  Q: () => GAMES.flatMap((g) => {
    const cut = Math.floor(g.log.length * 0.6), who = WHO(g.me), rem = remainOf(g, cut), f = facts(rem), log = g.log.slice(0, cut);
    const played = (k) => count(log.filter((x) => who[x.seat] === k).flatMap((x) => x.cards));
    const init = (k) => { const seat = +Object.keys(who).find((s) => who[s] === k); return seat ? 17 : 20; };
    const A = `我的起始手牌：${show(list(g.hand))}\n出牌记录：\n${log.map((x) => line(x, who)).join('\n')}\n开局张数：左边 ${init('左边')}，右边 ${init('右边')}`;
    const B = `程序记的账：\n别人手里没露面的牌：${RANKS.map((r, i) => `${r}×${rem[i]}`).join('，')}\n左边已出：${show(list(played('左边')))}；还剩 ${init('左边') - total(played('左边'))} 张\n右边已出：${show(list(played('右边')))}；还剩 ${init('右边') - total(played('右边'))} 张`;
    const qs = [['a', '别人手里还有几张 2？', rem[12]], ['b', '大王和小王，还有几张在别人手里？', rem[13] + rem[14]], ['c', '左边还剩几张牌？', init('左边') - total(played('左边'))], ['d', '别人手里可能凑成的四张炸弹有几种（不算王炸）？', f.bombs.length]];
    return qs.flatMap(([k, q, a]) => [['Q1', A], ['Q2', B]].map(([n, ctx]) => ({ id: `${n}${g.seed}${k}`, meta: { want: a }, run: (S) => one(S, '你是斗地主助手，按给出的信息回答。' + RULES, `${ctx}\n\n问：${q}\n只输出一行 JSON：{"n":数字}`, { truth: { n: a } }) })));
  }),
  // D 不给可选项，看它自己出的牌合不合规
  D: () => GAMES.flatMap((g) => { let hands = deal(g.seed), last = null, owner = -1; const pos = [];
    g.log.forEach((x, t) => { const prev = owner === x.seat ? null : last; if (moves(hands[x.seat], prev).length > 1) pos.push({ t, hand: hands[x.seat], prev }); if (x.cards.length) { hands = hands.slice(); hands[x.seat] = minus(hands[x.seat], x.cards); last = classify(x.cards); owner = x.seat; } });
    const step = Math.max(1, Math.floor(pos.length / 6));
    return pos.filter((_, i) => i % step === 0).slice(0, 6).map((p) => ({ id: `D${g.seed}_${p.t}`, meta: { hand: p.hand, prev: p.prev && p.prev.cards }, run: (S) => one(S, '你是斗地主高手。' + RULES, `我的手牌：${show(list(p.hand))}\n${p.prev ? '上一手（对手）：' + show(p.prev.cards) + '。我可以压，也可以不出。' : '轮到我先出，必须出牌。'}\n只输出一行 JSON：{"cards":["..."]}，不出就写空数组。`, { truth: { cards: greedy({ seat: 0, hand: p.hand, prev: p.prev, prevSeat: 1, left: [total(p.hand), 9, 9] }).map((r) => RANKS[r]) } }) }));
  }),
  // G 真打完整的局：模型坐一个座位，另外两家是规则牌手。同一副牌打两遍：L 给账本，N 不给
  G: () => Array.from({ length: 12 }, (_, i) => 1000 + i).flatMap((seed) => ['L', 'N'].map((arm) => ({ id: `G${arm}${seed}`, raw: true, run: async (S) => {
    const seat = seed % 2, ms = [], first = deal(seed)[seat], who = WHO(seat), bots = [greedy, greedy, greedy]; let calls = 0, junk = 0, err = '';
    bots[seat] = async (v) => {
      const opts = moves(v.hand, v.prev).map((m) => m.cards); if (v.prev) opts.unshift([]);
      if (opts.length === 1) return opts[0];
      const mate = seat === 0 ? '我是地主，左右两家合伙对付我。' : `我是农民，${who[0]}是地主，${who[3 - seat]}是队友。`;
      const book = arm === 'L' ? `\n别人手里没露面的牌：${show(list(unseen(first, v.log.filter((x) => x.seat !== seat))))}` : '';
      const ask = `${mate}\n我的手牌：${show(list(v.hand))}\n剩余张数：左边 ${v.left[(seat + 2) % 3]}，右边 ${v.left[(seat + 1) % 3]}${book}\n${v.prev ? `上一手是${who[v.prevSeat]}出的：${show(v.prev.cards)}` : '轮到我先出'}\n可选：\n${opts.map((c, i) => `${i}. ${show(c)}`).join('\n')}\n\n选一个最有利于赢的。只输出一行 JSON：{"pick":编号}`;
      const best = greedy(v).slice().sort((a, b) => a - b).join(), t = opts.findIndex((c) => c.join() === best);
      const r = await one(S, '你是斗地主高手，目标是赢。' + RULES, ask, { truth: { pick: Math.max(0, t) } });
      calls++; ms.push(r.ms); if (r.err) err = r.err;
      const o = json(r.text), k = o ? Number(o.pick) : NaN;
      if (!opts[k]) { junk++; return greedy(v); }
      return opts[k];
    };
    const g = await playGame(seed, bots);
    return { text: '', ms: ms.reduce((a, b) => a + b, 0), err, game: { win: seat === 0 ? g.landlordWins : !g.landlordWins, seat, calls, junk, max: Math.max(0, ...ms), ms, plays: g.log.length } };
  } }))),
  // C 象棋：看棋盘、合规走法、一步杀
  C: () => C.map((c) => ({ id: c.id, run: (S) => (c.kind === 'see'
    ? one(S, '你负责认中国象棋棋盘。', '照片里红方在下、黑方在上。从最上面一行到最下面一行写出 FEN（10 行，每行 9 个交叉点，空位用数字）。红方大写、黑方小写：帅将 K，仕士 A，相象 B，马 N，车 R，炮 C，兵卒 P。只输出一行 JSON：{"fen":"..."}', { image: c.id, truth: { fen: c.fen } })
    : one(S, '你是中国象棋高手，执红先走。', `局面 FEN：${c.fen}\n大写是红方，在下面。帅将 K，仕士 A，相象 B，马 N，车 R，炮 C，兵卒 P。坐标：列从左到右是 a 到 i，行从下到上是 0 到 9。${c.kind === 'mate' ? '有一步就能将死黑方的走法，请找出来。' : '请走一步好棋。'}只输出一行 JSON：{"move":"起点-终点"}，例如 {"move":"b2-e2"}`, { truth: { move: c.answers ? c.answers[0] : 'b2-b3' } })) })),
};
export const NAMES = { V: '单张认牌', E: '整局拍照', M: '文字记牌', X: '照片记牌', Q: '中途提问', D: '自由出牌', G: '整局对打', C: '象棋' };
export const PARALLEL = { V: globalThis.BOARD_PARALLEL || 1, E: 1, X: 1, C: 1, M: 3, Q: 3, D: 3, G: 3 };
export async function runGroup(g, session, onRow) {
  const tasks = TASKS[g](); let next = 0;
  await Promise.all(Array.from({ length: PARALLEL[g] }, async () => { while (next < tasks.length) {
    const t = tasks[next++]; let r; try { r = await t.run(session); } catch (e) { r = { text: '', ms: 0, err: String((e && e.message) || e).slice(0, 200) }; }
    onRow({ id: t.id, ms: r.ms, ...(r.prep ? { prep: r.prep } : {}), text: r.text, err: r.err || '', ...(r.game ? { game: r.game } : {}) }, tasks.length);
  } }));
}
