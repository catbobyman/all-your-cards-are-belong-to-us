// 合成牌桌画面（HTML）。三档条件：clean 正上方清楚；glass 模拟戴眼镜低头看，斜视角、偏暗、轻微模糊；hard 更远、更暗、手抖拖影加反光。
const S = { S: '♠', H: '♥', C: '♣', D: '♦' }, R = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
const card = ({ r, s }, style) => {
  if (r > 12) return `<div class="c ${r === 14 ? 'r' : ''}" style="${style}"><p class="jk">JOKER</p><b class="mid">${r === 14 ? '★' : '☆'}</b></div>`;
  return `<div class="c ${s === 'H' || s === 'D' ? 'r' : ''}" style="${style}"><p>${R[r]}<br><i>${S[s]}</i></p><b class="mid">${r >= 8 && r <= 10 ? R[r] : S[s]}</b><p class="br">${R[r]}<br><i>${S[s]}</i></p></div>`;
};
const COND = {
  clean: { t: 'none', f: 'none', extra: '' },
  glass: { t: 'perspective(1100px) rotateX(38deg) rotateZ(-3deg) scale(.98)', f: 'brightness(.72) contrast(.92) blur(.6px)', extra: '' },
  hard: { t: 'perspective(1000px) rotateX(48deg) rotateZ(5deg) scale(.72)', f: 'url(#mb) brightness(.55) contrast(.85)', extra: '<div class="glare"></div>' },
};
const page = (body, cond) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1008px;height:756px;overflow:hidden;background:#20160f}
#w{position:absolute;inset:0;filter:${COND[cond].f}}#t{position:absolute;inset:-12% -12%;background:repeating-linear-gradient(92deg,#8a5a34 0 34px,#7d5130 34px 70px,#935f38 70px 96px);transform:${COND[cond].t}}
#a{position:absolute;left:50%;top:50%;width:1008px;height:756px;margin:-378px -504px}
.c{position:absolute;width:100px;height:144px;background:#fbfaf5;border-radius:8px;box-shadow:0 1px 5px #0008;color:#151515;font:700 28px/27px Georgia,serif}.c.r{color:#c4161c}
.c p{position:absolute;left:6px;top:7px;text-align:center;min-width:22px;letter-spacing:-2px}.c i{font-style:normal;font-size:24px}.c .br{left:auto;top:auto;right:6px;bottom:7px;transform:rotate(180deg)}.c .mid{position:absolute;inset:0;text-align:center;font-size:54px;line-height:144px}.c .jk{font:700 17px/19px Arial;width:16px;min-width:0;word-break:break-all;letter-spacing:0}
.lab{position:absolute;color:#fff9;font:20px sans-serif}.cup{position:absolute;width:110px;height:110px;border-radius:50%;background:radial-gradient(#5b2d12 55%,#eee 57% 70%,#bbb)}
.glare{position:absolute;inset:0;background:radial-gradient(ellipse 260px 130px at 46% 40%,#fff9,transparent)}
</style><svg width="0" height="0"><filter id="mb"><feGaussianBlur stdDeviation="2.2 .7"/></filter></svg><div id="w"><div id="t"><div id="a">${body}</div></div>${COND[cond].extra}</div>`;
const jig = (i, k) => ((i * 37 + k * 17) % 9) - 4;
const row = (cards, cx, y, gap, rot = 0) => cards.map((c, i) => card(c, `left:${cx - (gap * (cards.length - 1) + 100) / 2 + i * gap}px;top:${y + jig(i, 1)}px;transform:rotate(${rot + jig(i, 2) / 2}deg)`)).join('');
export const tablePlay = (cards, cond) => page(`<div class="cup" style="left:800px;top:90px"></div>${row(cards, 504, 300, cards.length > 7 ? 62 : 74)}`, cond);
export const handFan = (cards, cond) => page(cards.map((c, i) => card(c, `left:${454 + (i - (cards.length - 1) / 2) * 38}px;top:${330 + Math.abs(i - (cards.length - 1) / 2) * 2}px;transform:rotate(${(i - (cards.length - 1) / 2) * 0.5}deg)`)).join(''), cond);
// 整局照片：三个人各自面前是自己这一轮最近出的牌，不出就是空的
// 牌多时收紧间距，别挤到别人那堆里
const fit = (cards, gap, room) => Math.min(gap, cards.length > 1 ? (room - 100) / (cards.length - 1) : gap);
export const tableGame = (z, cond) => page(`${row(z.left, 262, 170, fit(z.left, 44, 470))}${row(z.right, 746, 170, fit(z.right, 44, 470))}${row(z.me, 504, 440, fit(z.me, 60, 900))}`, cond);
const X = { k: '将', a: '士', b: '象', n: '马', r: '车', c: '炮', p: '卒', K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵' };
export const xiangqi = (b, cond) => {
  const g = 72, x0 = 216, y0 = 54; let l = '';
  for (let i = 0; i < 10; i++) l += `<path d="M${x0} ${y0 + i * g}h${8 * g}"/>`;
  for (let j = 0; j < 9; j++) l += j % 8 ? `<path d="M${x0 + j * g} ${y0}v${4 * g}M${x0 + j * g} ${y0 + 5 * g}v${4 * g}"/>` : `<path d="M${x0 + j * g} ${y0}v${9 * g}"/>`;
  for (const y of [0, 7]) l += `<path d="M${x0 + 3 * g} ${y0 + y * g}l${2 * g} ${2 * g}m0 ${-2 * g}l${-2 * g} ${2 * g}"/>`;
  const ps = b.flatMap((r, i) => r.map((p, j) => (p ? `<div style="position:absolute;left:${x0 + j * g - 31}px;top:${y0 + i * g - 31}px;width:62px;height:62px;border-radius:50%;background:#e9c98f;border:3px solid ${p === p.toUpperCase() ? '#b3161b' : '#222'};color:${p === p.toUpperCase() ? '#b3161b' : '#111'};font:700 38px/54px 'Kaiti SC',STKaiti,serif;text-align:center;box-shadow:0 3px 5px #0007">${X[p]}</div>` : ''))).join('');
  return page(`<div style="position:absolute;left:160px;top:4px;width:690px;height:748px;background:#e2b873"></div><svg style="position:absolute;inset:0" width="1008" height="756" fill="none" stroke="#4a2c10" stroke-width="2">${l}</svg>${ps}`, cond);
};
