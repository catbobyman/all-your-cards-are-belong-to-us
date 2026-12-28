// 真实照片认牌：node ai-eval/build-real.mjs。沿用 probe 的页面和 V 组流程，只换题目和图。full 整张原图；zoom 固定裁出 800×450 的牌桌区域（只裁切，不放大）；turn 在 zoom 的基础上逆时针转 90 度，让横躺的牌立起来。
import { rmSync, cpSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process'; import { join } from 'node:path';
const here = decodeURIComponent(new URL('.', import.meta.url).pathname), out = join(here, 'dist/BoardMasterReal'), { ask, sets } = JSON.parse(readFileSync(join(here, 'real/truth.json'), 'utf8'));
const only = process.argv.slice(2), wants = (k, c) => !only.length || only.includes(k) || only.includes(k + ':' + c);   // 例：white:turn dim yellow
rmSync(out, { recursive: true, force: true }); cpSync(join(here, 'probe'), out, { recursive: true }); mkdirSync(join(out, 'assets')); mkdirSync(join(out, 'rules'));
for (const f of ['ddz.js', 'ledger.js', 'bot.js', 'xiangqi.js']) copyFileSync(join(here, '../rules', f), join(out, 'rules', f));
const V = [], CARD = /^([SHCD](A|[2-9]|10|J|Q|K)|大王|小王)$/;
for (const [k, s] of Object.entries(sets)) { 
  for (const [f, t] of Object.entries(s.shots)) {
    const truth = t ? t.split(' ') : [], src = join(here, 'real/photos', `${k}_${f}.jpg`), [x, y, w, h] = s.crop || [];
    if (truth.some((c) => !CARD.test(c)) || new Set(truth).size !== truth.length) throw new Error('答案写错了 ' + k + f);
    for (const cond of s.crop ? ['full', 'zoom', 'turn'] : ['full']) { if (!wants(k, cond)) continue; const id = `V${k}${f}_${cond}`, jpg = join(out, 'assets', id + '.jpg');
      if (cond === 'full') copyFileSync(src, jpg); else execFileSync('sips', ['-c', h, w, '--cropOffset', y, x, src, '-s', 'format', 'jpeg', '-s', 'formatOptions', '85', '--out', jpg], { stdio: 'ignore' });
      if (cond === 'turn') execFileSync('sips', ['-r', 270, jpg], { stdio: 'ignore' });   // 必须单独转，和裁切写在一条命令里会裁错位置
      V.push({ id, cond, set: k, type: s.name, truth, ask: s.ask || ask }); }
  } }
writeFileSync(join(out, 'data.js'), `export const V = ${JSON.stringify(V)};\nexport const GAMES = [];\nexport const C = [];\n`);
writeFileSync(join(out, 'assets.js'), V.map((v) => `import ${v.id} from './assets/${v.id}.jpg';`).join('\n') + `\nexport const ASSETS = { ${V.map((v) => v.id).join(', ')} };\n`);
console.log(out, V.length, '题');
