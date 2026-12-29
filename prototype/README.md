# 眼镜界面原型

- `canvas/`：线上画布的原样副本，共 48 张画板，分真实牌桌、第三版、第二版、第一版四页。`canvas.json` 记录位置和标题。
- `frames/`、`frames.json`：真人牌桌画面，以及它们在画布里的编号。来源和许可见 `NOTICE.md`。
- `runtime.js`、`index.template.html`：让画板脱离画布也能打开。
- `build.mjs`：把以上内容生成到 `docs/prototype/`。

画布更新后，把新文件放进 `canvas/`，再运行 `node prototype/build.mjs`。

本地查看：`python3 -m http.server -d docs`，然后打开 http://localhost:8000/ 。
