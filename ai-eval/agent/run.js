// 端到端题目。R：整局陪打，逐张看图，程序现场记账和算牌；S：把建议说成人话；A：回答用户中途的提问。
import { GAMES } from './data.js';
import { RANKS, parseRank } from './rules/ddz.js';
import { openTable, add, turnOf, viewOf, factsOf, same, zoneOf } from './rules/table.js';
import { watch, adviseSoft, brief, speak } from './rules/coach.js';
export function json(text) { const m = String(text || '').match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch (e) { return null; } }
const SEE = '你负责认扑克牌。只写照片里真正看到的牌，看不清的不要猜。JOKER 牌红色写 大王，黑色写 小王。';
const ASK = '牌桌上最多有三堆牌：画面左上是左边玩家出的，右上是右边玩家出的，下方中间是我出的，没有牌就写空数组。只写点数，不写花色，同点数有几张写几个。只输出一行 JSON：{"left":["..."],"right":["..."],"me":["..."]}';
const AGAIN = '请重新看一遍，不要受之前答案影响。每一堆先从左到右数清楚露出几个牌角，再逐张写点数，几个牌角就写几个。' + ASK;
const SAY = '你是斗地主陪打助手，说话像坐在旁边的朋友。程序已经算好该怎么出，你只负责说出来。必须原样说出“建议”里的叫法，后面可以照材料复述一条事实。不要改建议，不要自己推断，不要评价输赢。只说一句，不超过 25 个字，不要引号。';
const TELL = '你是斗地主陪打助手。只根据程序给的材料回答，用一句大白话，不超过 20 个字，数字用阿拉伯数字。';
const one = async (session, system, text, extra) => { const s = await session(system); try { return await s.say(text, extra); } finally { s.end(); } };
const ranks = (l) => (Array.isArray(l) ? l : []).map((x) => parseRank(String(x).replace(/^[SHCD](?=.)/i, '')));
const lineTable = (g, n) => g.log.slice(0, n).reduce((t, x) => add(t, x.cards), openTable({ me: g.me, hand: g.hand }));
const myTurns = (g) => g.log.flatMap((x, i) => (x.seat === g.me ? [i] : []));

export const TASKS = {
  // P：量平台运行环境算牌要多久。取一局的开局、前段、中段三个位置，各试几档推演量
  P: () => [0, 2, 4].flatMap((k) => [[40, 10], [100, 12], [400, 16]].map(([samples, width]) => { const g = GAMES[0], i = myTurns(g)[k], t = lineTable(g, i); return { id: `P${i}_${samples}`, run: async () => { const at = Date.now(), a = await adviseSoft(t, { samples, width }); return { text: JSON.stringify(a.cards), ms: Date.now() - at }; } }; })),
  R: (here) => GAMES.filter((g) => !here || here.includes(g.id)).map((g) => ({ id: g.id, run: async (S, emit) => {
    let t = openTable({ me: g.me, hand: g.hand }); const sum = { plies: g.log.length, looks: 0, retried: 0, asked: 0, amended: 0, wrongPly: 0, turns: 0, sameAdvice: 0, diff: [], think: [], see: [] };
    for (let i = 0; i < g.log.length; i++) { let expect = null;
      if (turnOf(t) === g.me) {                                  // 轮到我：先给建议，再拍我出完后的照片
        const a0 = Date.now(), a = await adviseSoft(t, g.budget); sum.think.push(Date.now() - a0); sum.turns++; expect = a.cards;
        if (same(a.cards, g.log[i].cards)) sum.sameAdvice++; else sum.diff.push({ at: i, cards: a.cards });
      }
      const real = { me: [], left: [], right: [] }; for (let j = Math.max(0, i - 2); j <= i; j++) real[zoneOf(t, g.log[j].seat)] = g.log[j].cards.map((r) => RANKS[r]);
      const raw = []; let spent = 0;
      const see = async (k) => { let r; try { r = await one(S, SEE, k ? AGAIN : ASK, { image: g.photos[i], truth: real }); } catch (e) { r = { text: '', ms: 0, err: String((e && e.message) || e) }; } raw.push(r.err || r.text); spent += r.ms; sum.see.push(r.ms); const o = json(r.text); return o && { me: ranks(o.me), left: ranks(o.left), right: ranks(o.right) }; };
      const r = await watch(t, see, async () => g.log[i].cards, expect); t = r.table;
      sum.looks += r.note.looks; if (r.note.looks > 1) sum.retried++; if (r.note.asked) sum.asked++; sum.amended += r.note.amended;
      if (!same(t.log[i].cards, g.log[i].cards)) sum.wrongPly++;
      emit({ id: `${g.id}_${i}`, ms: spent, text: raw.join(' || '), err: '', note: r.note, got: t.log[i].cards });
    }
    sum.ledgerOk = t.log.every((x, i) => same(x.cards, g.log[i].cards)); sum.win = g.win;
    return { text: '', ms: 0, sum };
  } })),
  S: () => GAMES.filter((g) => g.id[0] === 'G').flatMap((g) => myTurns(g).map((i) => { const t = lineTable(g, i), b = brief(t, { cards: g.log[i].cards }); return { id: `S${g.id}_${i}`, run: async (S) => { const r = await one(S, SAY, b.lines.join('\n'), { truth: `出${b.say}`.replace('出不出', '这手不出') }), c = speak(r.text, b); return { ...r, brief: b, ok: c.ok, bad: c.bad, final: c.text }; } }; })),
  A: () => GAMES.filter((g) => g.id[0] === 'G').flatMap((g) => { const i = myTurns(g)[Math.floor(myTurns(g).length / 2)], t = lineTable(g, i), f = factsOf(t), b = brief(t, { cards: g.log[i].cards }), other = zoneOf(t, (g.me + 1) % 3) === 'left' ? '左边' : '右边', n = f.left[(g.me + 1) % 3];
    return [['2', '外面还有几张2啊？', f.big[2]], ['w', '大王出来没有？外面还有没有？', f.big.大王], ['l', `${other}还剩几张牌？`, n], ['b', '外面还可能有几种炸弹？', f.bombs.length]].map(([k, q, want]) => ({ id: `A${g.id}_${k}`, run: async (S) => ({ king: b.king, ...await one(S, TELL, `${b.lines.join('\n')}\n可能的炸弹种数：${f.bombs.length}\n\n用户问：${q}`, { truth: k === 'w' && !want ? '没有了' : `${want}张` }), want, q }) })); }),
};
export const NAMES = { P: '算牌速度', R: '整局陪打', S: '说成人话', A: '中途提问' };
export async function runGroup(g, session, onRow, here) {
  const tasks = TASKS[g](here); let next = 0;
  await Promise.all(Array.from({ length: g === 'P' ? 1 : 3 }, async () => { while (next < tasks.length) {
    const t = tasks[next++]; let r; try { r = await t.run(session, (row) => onRow(row, tasks.length)); } catch (e) { r = { text: '', ms: 0, err: String((e && e.message) || e).slice(0, 200) }; }
    onRow({ id: t.id, err: '', ...r }, tasks.length);
  } }));
}
