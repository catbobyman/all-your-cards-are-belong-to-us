// 真实照片评分：node ai-eval/score-real.mjs <jsonl...> [--detail]。及格线：整张照片点数全对达到 95%。
import { readFileSync } from 'node:fs'; import { parseRank } from '../rules/ddz.js';
const { sets } = JSON.parse(readFileSync(new URL('./real/truth.json', import.meta.url), 'utf8')), args = process.argv.slice(2), dedupe = args.includes('--dedupe') /* 一副牌里同一张不会出现两次，程序去重 */, detail = args.includes('--detail');
const rows = args.filter((a) => a[0] !== '-').flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)));
const read = (t) => { try { const c = JSON.parse(String(t).match(/\{[\s\S]*\}/)[0]).cards; return Array.isArray(c) ? c.map((x) => String(x).trim().replace(/^(10|[2-9JQKA])([SHCD])$/, '$2$1')) : null; } catch (e) { return null; } };
const rank = (c) => parseRank(c.replace(/^[SHCD](?=.)/i, '')), hits = (a, b) => { const c = b.slice(); return a.filter((x) => { const i = c.indexOf(x); if (i < 0) return false; c.splice(i, 1); return true; }).length; };
const pct = (a, b) => `${a}/${b} (${b ? Math.round((a / b) * 100) : 0}%)`;
console.log(`共 ${rows.length} 条，出错 ${rows.filter((r) => r.err).length} 条`);
if (dedupe) console.log('（程序已去掉重复的牌）');
for (const [k, s] of Object.entries(sets)) for (const cond of ['full', 'zoom', 'turn']) {
  const l = rows.filter((r) => r.id.startsWith('V' + k) && r.id.endsWith(cond)); if (!l.length) continue;
  let all = 0, exact = 0, h = 0, sh = 0, n = 0, extra = 0; const size = {}, ms = l.map((r) => r.ms).sort((a, b) => a - b);
  for (const r of l) { const f = r.id.slice(1 + k.length, -5), want = s.shots[f] ? s.shots[f].split(' ') : [], got = read(r.text), g = dedupe ? [...new Set(got || [])] : got || [], x = hits(g.map(rank), want.map(rank)), y = hits(g, want);
    const ok = got && !r.err && x === want.length && g.length === want.length, b = want.length < 2 ? '0-1张' : want.length < 4 ? '2-3张' : '4张以上'; (size[b] ||= [0, 0])[1]++;
    n += want.length; h += x; sh += y; extra += g.length - x; if (ok) { all++; size[b][0]++; if (y === want.length) exact++; } else if (detail) console.log('   ✗', r.round, r.id, `应 ${want.join(' ') || '无'}｜答 ${got ? g.join(' ') || '无' : r.err || r.text}`); }
  console.log(`${s.name} ${cond === 'full' ? '整张原图' : cond === 'zoom' ? '只裁牌桌' : '裁切并转正'}：整张点数全对 ${pct(all, l.length)}，连花色也全对 ${pct(exact, l.length)}；逐张点数 ${pct(h, n)}，花色也对 ${pct(sh, n)}，多报 ${extra}；${Object.entries(size).map(([a, [p, q]]) => `${a} ${p}/${q}`).join('，')}；中位 ${ms[ms.length >> 1]}ms`);
}
