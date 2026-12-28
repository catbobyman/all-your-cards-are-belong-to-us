// 斗地主规则：纯函数，不碰界面、模型和存储。
// 点数用下标表示：0..11 = 3..A，12 = 2，13 = 小王，14 = 大王。一手牌 = 长度 15 的张数数组。
export const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王'];
export const FULL = [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 1, 1];
export const zero = () => new Array(15).fill(0);
export const count = (cards) => { const c = zero(); for (const r of cards) c[r]++; return c; };
export const total = (c) => c.reduce((a, b) => a + b, 0);
export const minus = (c, cards) => { const d = c.slice(); for (const r of cards) d[r]--; return d; };
export const list = (c) => c.flatMap((n, r) => new Array(n).fill(r));
export const has = (c, cards) => minus(c, cards).every((n) => n >= 0);
export const show = (cards) => (cards.length ? cards.slice().sort((a, b) => a - b).map((r) => RANKS[r]).join(' ') : '不出');
export function parseRank(x) {
  const s = String(x).trim().toUpperCase().replace(/^[♠♥♦♣]/, '');
  if (/小王|^BJ$|^SJ$/.test(s)) return 13;
  if (/大王|^RJ$/.test(s)) return 14;
  return RANKS.indexOf(s === '1' ? 'A' : s === 'T' ? '10' : s);
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(a, rand) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

const run = (ranks) => ranks.every((r, i) => r <= 11 && (!i || r === ranks[i - 1] + 1));
// 认牌型。认不出返回 null
export function classify(cards) {
  const n = cards.length, c = count(cards), rs = c.flatMap((k, r) => (k ? [r] : []));
  if (!n || c.some((k, r) => k > FULL[r])) return null;
  const make = (type, main, len = 1) => ({ type, main, len, cards: cards.slice().sort((a, b) => a - b) });
  if (n === 1) return make('single', rs[0]);
  if (n === 2) return rs.length === 1 ? make('pair', rs[0]) : c[13] && c[14] ? make('rocket', 14) : null;
  if (n === 4 && rs.length === 1) return make('bomb', rs[0]);
  if (n >= 5 && rs.length === n && run(rs)) return make('straight', rs[0], n);
  if (n >= 6 && rs.every((r) => c[r] === 2) && run(rs)) return make('pairs', rs[0], rs.length);
  for (const [w, name] of [[0, 'triple'], [1, 'triple1'], [2, 'triple2']]) {
    if (n % (3 + w)) continue;
    const k = n / (3 + w);
    for (let s = 14; s >= 0; s--) {                       // 主牌尽量取大
      const body = Array.from({ length: k }, (_, i) => s + i);
      if (body.some((r) => !(c[r] >= 3)) || (k > 1 && !run(body))) continue;
      const rest = c.slice(); for (const r of body) rest[r] -= 3;
      if (w === 2 && rest.some((x) => x % 2)) continue;
      return make(name, s, k);
    }
  }
  const four = c.indexOf(4);
  if (four >= 0 && n === 6) return make('four2', four);
  if (four >= 0 && n === 8) { const top = c.lastIndexOf(4); const rest = c.slice(); rest[top] -= 4; if (rest.every((x) => x % 2 === 0)) return make('four22', top); }
  return null;
}
export function beats(m, p) {
  if (!m) return false;
  if (!p) return true;
  if (p.type === 'rocket') return false;
  if (m.type === 'rocket') return true;
  if (m.type === 'bomb' && p.type !== 'bomb') return true;
  return m.type === p.type && m.len === p.len && m.main > p.main;
}
// 列出能出的牌。飞机和四带二的带牌只取最小的，其余牌型列全。推演会调用上百万次，所以牌型直接写明，不再逐个识别
export function moves(hand, prev = null) {
  const out = [], rep = (r, k) => new Array(k).fill(r), want = (t) => !prev || prev.type === t, asc = (a, b) => a - b;
  const add = (type, main, len, cards) => { const m = { type, main, len, cards }; if (beats(m, prev)) out.push(m); };
  const T0 = want('triple'), T1 = want('triple1'), T2 = want('triple2');
  for (let r = 0; r < 15; r++) {
    const n = hand[r]; if (!n) continue;
    if (want('single')) add('single', r, 1, [r]);
    if (n >= 2 && want('pair')) add('pair', r, 1, [r, r]);
    if (n >= 3) {
      if (T0) add('triple', r, 1, [r, r, r]);
      if (T1 || T2) for (let k = 0; k < 15; k++) if (k !== r) {
        if (T1 && hand[k] >= 1) add('triple1', r, 1, k < r ? [k, r, r, r] : [r, r, r, k]);
        if (T2 && hand[k] >= 2) add('triple2', r, 1, k < r ? [k, k, r, r, r] : [r, r, r, k, k]);
      }
    }
    if (n === 4) {
      add('bomb', r, 1, [r, r, r, r]);
      if (want('four2')) { const low = hand.flatMap((x, k) => (k !== r ? rep(k, x) : [])).slice(0, 2); if (low.length === 2) add('four2', r, 1, [...rep(r, 4), ...low].sort(asc)); }
      if (want('four22')) { const lp = hand.flatMap((x, k) => (k !== r && x >= 2 ? [k] : [])).slice(0, 2); if (lp.length === 2) add('four22', r, 1, [...rep(r, 4), ...lp.flatMap((k) => [k, k])].sort(asc)); }
    }
  }
  if (hand[13] && hand[14]) add('rocket', 14, 1, [13, 14]);
  for (const [k, min, type] of [[1, 5, 'straight'], [2, 3, 'pairs'], [3, 2, 'triple']]) {
    if (k < 3 ? !want(type) : !(T0 || T1 || T2)) continue;
    for (let s = 0; s <= 11; s++) for (let e = s; e <= 11 && hand[e] >= k; e++) {
      const len = e - s + 1; if (len < min || (prev && prev.len !== len && k < 3)) continue;
      const cards = []; for (let r = s; r <= e; r++) for (let i = 0; i < k; i++) cards.push(r);
      if (k < 3 || T0) add(type, s, len, cards);
      if (k === 3) {                                        // 带牌可能凑出更长的飞机，交给 classify 认
        const rest = minus(hand, cards), plane = (cs) => { const m = classify(cs); if (m && beats(m, prev)) out.push(m); };
        const one = rest.flatMap((n, r) => (r >= s && r <= e ? [] : rep(r, n))).slice(0, len); if (one.length === len) plane([...cards, ...one]);
        const two = rest.flatMap((n, r) => (n >= 2 ? [r] : [])).slice(0, len); if (two.length === len) plane([...cards, ...two.flatMap((r) => [r, r])]);
      }
    }
  }
  return out;
}

export function deal(seed) {
  const d = shuffle(list(FULL), rng(seed));
  return [count(d.slice(0, 20)), count(d.slice(20, 37)), count(d.slice(37))];    // 0 号是地主，已含底牌
}
// 跑一局。players[i](view) 返回一组牌（空数组 = 不出）。违规会记下来，并按「不出 / 最小单张」处理
export async function playGame(seed, players) {
  const hands = deal(seed), log = [], bad = [];
  let turn = 0, last = null, owner = -1;
  for (;;) {
    const prev = owner === turn ? null : last;
    const view = { seat: turn, hand: hands[turn].slice(), prev, prevSeat: prev ? owner : -1, log: log.slice(), left: hands.map(total) };
    let cards = (await players[turn](view)) || [];
    const m = cards.length ? classify(cards) : null;
    const ok = cards.length ? m && has(hands[turn], cards) && beats(m, prev) : !!prev;
    if (!ok) { bad.push({ turn: log.length, seat: turn, cards }); cards = prev ? [] : [hands[turn].findIndex((n) => n)]; }
    if (cards.length) { hands[turn] = minus(hands[turn], cards); last = classify(cards); owner = turn; }
    log.push({ seat: turn, cards });
    if (!total(hands[turn])) return { winner: turn, landlordWins: turn === 0, log, bad };
    turn = (turn + 1) % 3;
  }
}
