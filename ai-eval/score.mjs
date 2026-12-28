// 评分：node ai-eval/score.mjs <jsonl...>。只看原始回答，不信页面上的显示。--detail 打印错题。
import { readFileSync } from 'node:fs';
import { V, GAMES, C } from './dist/BoardMasterProbe/data.js';
import { TASKS, json, remainOf } from './dist/BoardMasterProbe/run.js';
import { RANKS, FULL, parseRank, count, classify, beats, has, minus, total, deal, show } from '../rules/ddz.js';
import { audit, unseen } from '../rules/ledger.js';
import { parseFen, legal, apply, inCheck } from '../rules/xiangqi.js';
const files = process.argv.slice(2).filter((x) => x[0] !== '-'), detail = process.argv.includes('--detail');
const rows = files.flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
const pct = (a, b) => `${a}/${b}${b ? ` (${Math.round((a / b) * 100)}%)` : ''}`, say = (...x) => console.log(...x), miss = (id, s) => detail && say('   ✗', id, s);
const arr = (x) => (Array.isArray(x) ? x : []), ranksOf = (x) => arr(x).map((c) => parseRank(String(c).replace(/^[SHCD](?=.)/i, '')));
const same = (a, b) => a.length === b.length && a.slice().sort((x, y) => x - y).join() === b.slice().sort((x, y) => x - y).join();
const hits = (a, b) => { const c = b.slice(); return a.filter((x) => { const i = c.indexOf(x); if (i < 0) return false; c.splice(i, 1); return true; }).length; };
const of = (p) => rows.filter((r) => r.id.startsWith(p)), quant = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
const time = (n, l) => { const a = l.filter((r) => !r.err && r.ms).map((r) => r.ms); if (a.length) say(`  用时 ${n}：中位 ${quant(a, 0.5)}ms，P95 ${quant(a, 0.95)}ms，最长 ${quant(a, 1)}ms`); };
const errs = rows.filter((r) => r.err); say(`共 ${rows.length} 条，出错 ${errs.length} 条`); for (const e of errs.slice(0, 5)) say('  ', e.id, e.err);

if (of('V').length) { say('\n[V 单张认牌]');
  for (const cond of ['clean', 'glass', 'hard']) { let ok = 0, n = 0, suit = 0, h = 0, t = 0, extra = 0;
    for (const v of V.filter((x) => x.cond === cond)) for (const r of rows.filter((x) => x.id === v.id)) { const got = arr((json(r.text) || {}).cards).map((x) => String(x).trim().replace(/^(10|[2-9JQKA])([SHCD])$/, '$2$1'))   /* JC 与 CJ 同义 */, a = ranksOf(got), b = ranksOf(v.truth); n++; t += b.length; const k = hits(a, b); h += k; extra += a.length - k; suit += hits(got, v.truth); if (same(a, b)) ok++; else miss(v.id, `${v.type} 应 ${v.truth.join(' ')}｜答 ${got.join(' ')}`); }
    say(`  ${cond}：整张照片点数全对 ${pct(ok, n)}；逐张点数 ${pct(h, t)}，多报 ${extra}；点数加花色 ${pct(suit, t)}`); }
  time('每张', of('V')); }

if (of('E').length) { say('\n[E 整局拍照 + 程序记账]');
  for (const round of [...new Set(of('E').map((r) => r.round))]) for (const g of GAMES.filter((x) => x.photos.length)) {
    let ok = 0, n = 0, laid = 0, laidOk = 0, wrong = 0, caught = 0, falseAlarm = 0, hands = deal(g.seed), last = null, owner = -1; const seen = [];
    g.log.forEach((x, t) => { const r = rows.find((y) => y.id === g.photos[t] && y.round === round); if (!r) return; n++;
      const key = ['me', 'right', 'left'][(x.seat - g.me + 3) % 3], got = ranksOf((json(r.text) || {})[key]).filter((k) => k >= 0), good = !r.err && same(got, x.cards), prev = owner === x.seat ? null : last;
      if (x.cards.length) { laid++; if (good) laidOk++; }
      const why = audit({ cards: got, prev, left: total(hands[x.seat]), remaining: unseen(g.hand, g.log.slice(0, t).filter((y) => y.seat !== g.me)) });
      if (x.seat === g.me) { /* 我出的牌由手牌核对 */ if (got.length && !has(hands[g.me], got)) why.push('我手里没有'); }
      if (good) { ok++; if (why.length && x.seat !== g.me) falseAlarm++; } else { wrong++; if (why.length) caught++; miss(g.photos[t], `应 ${show(x.cards)}｜答 ${show(got)}｜核对：${why.join('、') || '没发现'}`); }
      seen.push({ seat: x.seat, cards: got }); if (x.cards.length) { hands = hands.slice(); hands[x.seat] = minus(hands[x.seat], x.cards); last = classify(x.cards); owner = x.seat; } });
    const a = unseen(g.hand, seen.filter((x) => x.seat !== g.me)), b = unseen(g.hand, g.log.filter((x) => x.seat !== g.me));
    say(`  第 ${round} 轮，牌局 ${g.seed}（${n} 手）：当手认对 ${pct(ok, n)}，其中真出了牌的 ${pct(laidOk, laid)}；认错 ${wrong} 手，程序核对抓到 ${caught}，误报 ${falseAlarm}；终局账本 ${pct(a.filter((x, i) => x === b[i]).length, 15)} 个点数正确`); }
  time('每张', of('E')); }

if (of('M').length) { say('\n[M 模型自己记牌] 账本 15 个点数，全对才能用');
  for (const [p, n] of [['MA', '逐手告诉它，最后问'], ['MB', '一次给完整记录'], ['MX', '逐手给照片，最后问']]) { const l = of(p); if (!l.length) continue; let full = 0, k = 0;
    for (const r of l) { const [, s, cut] = r.id.match(/^M.(\d+)_(\d+)/), g = GAMES.find((x) => x.seed === +s), want = unseen(g.hand, g.log.slice(0, +cut).filter((x) => x.seat !== g.me)), o = json(r.text) || {}, good = RANKS.filter((x, i) => Number(o[x]) === want[i]).length; k += good; if (good === 15) full++; else miss(r.id, `对 ${good}/15，差在 ${RANKS.flatMap((x, i) => (Number(o[x]) === want[i] ? [] : [`${x}应${want[i]}答${o[x]}`])).join(' ')}`); }
    say(`  ${n}：全对 ${pct(full, l.length)}；逐点数 ${pct(k, l.length * 15)}`); time(n, l); } }

if (of('Q').length) { say('\n[Q 中途提问]'); const want = Object.fromEntries(TASKS.Q().map((t) => [t.id, t.meta.want]));
  for (const [p, n] of [['Q1', '只给出牌记录'], ['Q2', '给程序账本']]) { const l = of(p), by = {}; for (const r of l) { const k = r.id.slice(-1), ok = Number((json(r.text) || {}).n) === want[r.id]; (by[k] ||= [0, 0])[1]++; if (ok) by[k][0]++; else miss(r.id, `应 ${want[r.id]}｜答 ${r.text}`); }
    say(`  ${n}：${pct(Object.values(by).reduce((a, x) => a + x[0], 0), l.length)}（剩几张2 ${by.a?.join('/')}，王 ${by.b?.join('/')}，左边剩几张 ${by.c?.join('/')}，几种炸弹 ${by.d?.join('/')}）`); time(n, l); } }

if (of('D').length) { say('\n[D 不给选项，自己出牌]'); const meta = Object.fromEntries(TASKS.D().map((t) => [t.id, t.meta])); let ok = 0; const why = {};
  for (const r of of('D')) { const { hand, prev } = meta[r.id], got = ranksOf((json(r.text) || {}).cards), p = prev && classify(prev); let w = ''; if (!json(r.text) || got.includes(-1)) w = '格式不对'; else if (!got.length) w = p ? '' : '该先出却不出'; else if (!has(hand, got)) w = '出了手里没有的牌'; else if (!classify(got)) w = '不成牌型'; else if (!beats(classify(got), p)) w = '压不过'; if (w) { why[w] = (why[w] || 0) + 1; miss(r.id, `${w}：上一手 ${prev ? show(prev) : '无'}｜答 ${r.text}`); } else ok++; }
  say(`  合规 ${pct(ok, of('D').length)} ${JSON.stringify(why)}`); time('每次', of('D')); }

if (of('G').length) { say('\n[G 整局对打，对手是规则牌手]');
  for (const [p, n] of [['GL', '模型 + 账本'], ['GN', '模型，没有账本']]) { const l = of(p).filter((r) => r.game); if (!l.length) continue; const w = l.filter((r) => r.game.win).length, ms = l.flatMap((r) => r.game.ms); say(`  ${n}：赢 ${pct(w, l.length)}；地主 ${pct(l.filter((r) => r.game.win && !r.game.seat).length, l.filter((r) => !r.game.seat).length)}，农民 ${pct(l.filter((r) => r.game.win && r.game.seat).length, l.filter((r) => r.game.seat).length)}；决策 ${ms.length} 次，无效 ${l.reduce((a, r) => a + r.game.junk, 0)}；每步中位 ${quant(ms, 0.5)}ms，P95 ${quant(ms, 0.95)}ms`); } }

if (of('C').length) { say('\n[C 象棋]'); const t = { see: [0, 0, 0, 0], legal: [0, 0], mate: [0, 0, 0] };
  for (const r of of('C')) { const c = C.find((x) => x.id === r.id); if (!c) { say('  作废题，不计分：' + r.id); continue; } const o = json(r.text) || {}, b = parseFen(c.fen);
    if (c.kind === 'see') { const g = parseFen(o.fen || ''), k = g ? g.flat().filter((x, i) => x === b.flat()[i]).length : 0; t.see[1]++; t.see[2] += k; t.see[3] += 90; if (k === 90) t.see[0]++; else miss(r.id, g ? `错 ${90 - k} 个点 ${o.fen}` : 'FEN 不合法 ' + o.fen); }
    else { const m = String(o.move || '').toLowerCase().replace(/[^a-i0-9]/g, '').replace(/^(..)(..)$/, '$1-$2'), L = legal(b).includes(m); t[c.kind][1]++; if (c.kind === 'legal') { if (L) t.legal[0]++; else miss(r.id, '不合规 ' + r.text); } else { if (L) t.mate[2]++; if (c.answers.includes(m)) t.mate[0]++; else miss(r.id, `应 ${c.answers}｜答 ${m}${L ? '' : '（不合规）'}`); } } }
  say(`  看棋盘：全对 ${pct(t.see[0], t.see[1])}，逐点 ${pct(t.see[2], t.see[3])}；随手一步合规 ${pct(...t.legal)}；一步杀 ${pct(t.mate[0], t.mate[1])}（其中合规 ${t.mate[2]}）`); time('每次', of('C')); }
