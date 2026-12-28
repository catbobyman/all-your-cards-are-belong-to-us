<script def>
{ "navigationBarTitleText": "桌游AI测试" }
</script>

<script setup>
import { NAMES, runGroup } from '../../run.js';
import { ASSETS } from '../../assets.js';
import { view } from '../../view.js';

// 桌游 AI 能力探测页，做法沿用灶边的 ai-eval/probe。前后滑选一组，单击跑这一组。每条结果打一行 BOARD 日志。
const GROUPS = Object.keys(NAMES);
const cache = {};
async function toDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return 'data:image/jpeg;base64,' + btoa(binary);
}
async function session(system) {
  const s = await LanguageModel.create({ initialPrompts: [{ role: 'system', content: system }] });
  return {
    async say(text, { image, view: how } = {}) {
      const started0 = Date.now(), url = !image ? '' : how ? await toDataUrl(await view(ASSETS[image], how)) : (cache[image] = cache[image] || await toDataUrl(ASSETS[image])), prep = Date.now() - started0;
      const started = Date.now(); let timer;
      try {
        const said = await Promise.race([
          s.prompt(url ? [{ role: 'user', content: [{ type: 'text', text }, { type: 'image_url', image_url: { url } }] }] : text),
          new Promise((_, no) => { timer = setTimeout(() => no(new Error('超时')), image ? 60000 : 40000); }),
        ]);
        return { text: typeof said === 'string' ? said : '', ms: Date.now() - started, prep };
      } finally { clearTimeout(timer); }
    },
    end() { try { s.destroy(); } catch (e) { /* 已销毁 */ } },
  };
}

export default {
  data: { status: '单击开始', line1: '' },
  onLoad() { this.running = false; this.at = 0; this.round = {}; this.idle(); },
  idle() { this.setData({ status: `${this.at + 1}/${GROUPS.length} ${NAMES[GROUPS[this.at]]}`, line1: '前后滑换组，单击开始' }); },
  async start() {
    if (this.running) return;
    this.running = true;
    const g = GROUPS[this.at], round = this.round[g] = (this.round[g] || 0) + 1, begin = Date.now(); let done = 0, errs = 0;
    try {
      await runGroup(g, session, (row, all) => {
        done++; if (row.err) errs++;
        console.log('BOARD ' + JSON.stringify({ round, ...row }));
        this.setData({ status: `${NAMES[g]} ${done}/${all}`, line1: row.id + (row.err ? ' ' + row.err : '') });
      });
    } catch (e) { console.log('BOARDFAIL ' + String((e && e.message) || e)); }
    console.log('BOARDDONE ' + JSON.stringify({ g, round, done, errs, sec: Math.round((Date.now() - begin) / 1000) }));
    this.running = false; this.at = (this.at + 1) % GROUPS.length; this.idle();
  },
  turn(d) { if (this.running) return; this.at = (this.at + d + GROUPS.length) % GROUPS.length; this.idle(); },
  tapStart() { this.start(); },
  onKeyUp(event) {
    if (event.code === 'Enter') { event.preventDefault(); this.start(); return; }
    if (event.code === 'ArrowUp') { event.preventDefault(); this.turn(1); return; }
    if (event.code === 'ArrowDown') { event.preventDefault(); this.turn(-1); }
  },
};
</script>

<page>
  <view class="root" bindtap="tapStart">
    <text class="status">{{status}}</text>
    <text class="line">{{line1}}</text>
  </view>
</page>

<style>
.root { display: flex; flex-direction: column; align-items: stretch; height: 100vh; padding: 16px; box-sizing: border-box; background: #000; color: #40FF5E; }
.status { display: block; width: 100%; font-size: 24px; line-height: 32px; font-weight: bold; }
.line { display: block; width: 100%; font-size: 16px; line-height: 24px; margin-top: 10px; }
</style>
