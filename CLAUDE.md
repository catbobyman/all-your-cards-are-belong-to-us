# 桌游高手：工程约定

根目录 `AGENTS.md` 是 Rokid AIUI 智能体的人设文件，工程约定写在这里。平台规则和页面写法沿用 `../rokidgym/docs/aiui-rules.md` 与 `../rokidgym/CODING_STANDARDS.md`。

- `rules/` 是纯函数，不碰界面、模型、存储。能在 Node 里测的都放这里。
- `ai-eval/` 只做测评，不随应用打包。`dist/` 是生成物，不要手改。
- `prototype/canvas/` 是原型画布的副本，`docs/prototype/` 由 `node prototype/build.mjs` 生成，不要手改。
- 改了题目或评分，先跑 `npm test` 和 `node tests/eval.test.js`：全对的假模型必须满分，乱答的不能得分。
- 模型只负责看图和说话。记账、核对、可出的牌由程序负责。
