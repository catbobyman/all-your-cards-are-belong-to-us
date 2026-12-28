// node ai-eval/score-look.mjs <jsonl...> [--detail]：不转直接认 vs 一致才记
import { readFileSync } from 'node:fs'; import { key, settle, TABLE, HAND } from '../rules/look.js';
const here = new URL('.', import.meta.url), rd = (f) => JSON.parse(readFileSync(new URL('real/' + f, here), 'utf8')), sets = { ...rd('truth.json').sets, ...rd('holdout.json') };
const cards = (r) => { try { const c = JSON.parse(r.text.match(/\{[\s\S]*\}/)[0]).cards; return Array.isArray(c) ? c.map(String) : null; } catch (e) { return null; } };
export function score(rows) {
  const shots = {}; for (const r of rows) { const m = r.id.match(/^V([a-z]+)(\d+)_(\w+)$/); if (m && /^[th]\d/.test(m[3])) ((shots[m[1]] ||= {})[m[2]] ||= {})[m[3]] = r.err ? null : cards(r); }
  const out = {};
  for (const [k, S] of Object.entries(shots)) {
    const o = out[k] = { name: sets[k].name, n: 0, plain: 0, kept: 0, right: 0, wrong: [], retry: [] };
    for (const [f, v] of Object.entries(S)) {
      const t = sets[k].shots[f].split(' ').filter(Boolean), hand = k === 'yellow', want = hand ? ['t0', 'h0', 'h30'] : TABLE.turns.map((x) => 't' + x); if (!want.every((c) => c in v)) continue;
      const got = want.map((c) => v[c]).filter(Boolean), s = got.length ? settle(got, hand ? { ...HAND, count: t.length } : TABLE) : { ok: false, why: '没有回答' };
      o.n++; o.plain += !!v.t0 && key(v.t0) === key(t); if (!s.ok) { o.retry.push(`${f} ${s.why}`); continue; }
      o.kept++; key(s.cards) === key(t) ? o.right++ : o.wrong.push(`${f} 应为 ${t.join(' ')}，记成 ${s.cards.join(' ')}`);
    }
  }
  return out;
}
if (process.argv[1] === decodeURIComponent(new URL(import.meta.url).pathname)) {
  const a = process.argv.slice(2), sum = {};
  for (const f of a.filter((x) => x[0] !== '-')) for (const [k, o] of Object.entries(score(readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l))))) {
    console.log(`${f.split('/').pop()} ${o.name}：不转直接认 ${o.plain}/${o.n}；一致才记：记了 ${o.kept}，对 ${o.right}，记错 ${o.wrong.length}，要重看 ${o.retry.length}`);
    if (a.includes('--detail')) console.log([...o.wrong.map((x) => '  记错 ' + x), ...o.retry.map((x) => '  重看 ' + x)].join('\n'));
    const s = sum[k] ||= { name: o.name, n: 0, plain: 0, kept: 0, right: 0 }; for (const q of ['n', 'plain', 'kept', 'right']) s[q] += o[q];
  }
  console.log('合计'); for (const s of Object.values(sum)) console.log(`  ${s.name}：不转 ${s.plain}/${s.n}；一致才记 ${s.right}/${s.kept}，要重看 ${s.n - s.kept}`);
}
