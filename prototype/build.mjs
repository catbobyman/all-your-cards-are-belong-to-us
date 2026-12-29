// 把画布文件生成可以直接打开的网页：node prototype/build.mjs，结果在 docs/prototype/，不要手改。
import { readFileSync as read, writeFileSync as write, readdirSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url)), out = here + '../docs/prototype/', canvas = JSON.parse(read(here + 'canvas/canvas.json', 'utf8')), frames = JSON.parse(read(here + 'frames.json', 'utf8'));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
for (const d of ['frames', 'fonts']) cpSync(here + d, out + d, { recursive: true });
for (const f of ['runtime.js', 'NOTICE.md']) cpSync(here + f, out + f);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const known = new Set(['sc-for', 'sc-if']), pageOf = (f) => f.replace('.dc.html', '.html');
for (const f of canvas.order) {
  const src = read(here + 'canvas/' + f, 'utf8'), b = canvas.boards[f], body = /<\/helmet>([\s\S]*?)<\/x-dc>/.exec(src)[1].trim(), style = /<style>([\s\S]*?)<\/style>/.exec(src)?.[1] || '';
  let js = /data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(src)[1];
  for (const [, t] of body.matchAll(/<((?:sc|dc|x)-[a-z-]+)/g)) if (!known.has(t)) throw new Error(`${f} 用了还不支持的 <${t}>`);
  for (const [, e] of body.matchAll(/\{\{([^}]*)\}\}/g)) if (!/^ ?[\w.]+ ?$/.test(e)) throw new Error(`${f} 用了还不支持的 {{${e}}}`);
  js = js.replace(/\/_blob\/([0-9a-f]+)/g, (_, id) => { if (!frames[id]) throw new Error(`${f} 引用的图片 ${id} 不在 frames.json 里`); return 'frames/' + frames[id]; });
  if (/_blob|https?:\/\/(?!creativecommons\.org|www\.w3\.org)/.test(body + js)) throw new Error(`${f} 还引用了外部地址`);
  write(out + pageOf(f), `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${esc(b.title)}｜桌游高手原型</title>
<link rel="stylesheet" href="fonts/fonts.css">
<style>${style}html,body{height:100%;overflow:hidden;background:#000}#board{position:absolute;left:0;top:0;width:${b.w}px;height:${b.h}px;transform-origin:0 0}</style>
</head>
<body>
<div id="board" data-w="${b.w}" data-h="${b.h}"></div>
<template id="tpl">${body}</template>
<script src="runtime.js"></script>
<script>
${js}
startBoard(Component);
</script>
</body>
</html>
`);
}
// 总览页：每页按画布上的行排好
const pages = canvas.pages.map((p) => {
  const items = [...Object.entries(canvas.boards).filter(([, b]) => b.page === p.id).map(([f, b]) => ({ f, ...b })), ...Object.values(canvas.notes).filter((n) => n.page === p.id)].sort((a, b) => a.y - b.y || a.x - b.x);
  return { id: p.id, name: p.name, items: items.map((i) => (i.f ? { file: pageOf(i.f), title: i.title, w: i.w, h: i.h, play: !!i.is_interactive } : { text: i.text })) };
});
write(out + 'index.html', read(here + 'index.template.html', 'utf8').replace('__PAGES__', () => JSON.stringify(pages).replace(/</g, '\\u003c')).replace('__FIRST__', () => JSON.stringify(canvas.launch.page)));
console.log(`${canvas.order.length} 张画板，${readdirSync(out + 'frames').length} 张画面`);
