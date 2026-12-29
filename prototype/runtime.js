// 画布文件（.dc.html）的小型独立运行时：把 {{…}}、sc-for、sc-if 渲染成页面，不依赖 claude.ai。
// 只实现了本原型用到的写法。画布里改用了新写法时，build.mjs 会报错提醒。
window.DCLogic = class { constructor(p) { this.props = p || {}; } setState(o) { this.state = { ...this.state, ...o }; if (this.redraw) this.redraw(); } };
window.startBoard = (Component) => {
  const root = document.getElementById('board'), tpl = document.getElementById('tpl').content, SVG = 'http://www.w3.org/2000/svg';
  const get = (path, sc) => path.trim().split('.').reduce((v, k) => (v == null ? v : v[k]), sc);
  const val = (s, sc) => { const m = /^\{\{([^}]*)\}\}$/.exec(s); return m ? get(m[1], sc) : s.replace(/\{\{([^}]*)\}\}/g, (_, p) => { const v = get(p, sc); return v == null ? '' : v; }); };
  // 模板展开成一棵普通的树
  const expand = (nodes, sc, out) => {
    for (const n of nodes) {
      if (n.nodeType === 3) { if (n.data.trim() || !n.data.includes('\n')) out.push({ text: String(val(n.data, sc) ?? '') }); continue; }
      if (n.nodeType !== 1) continue;
      const tag = n.localName;
      if (tag === 'sc-for') { const as = n.getAttribute('as'); for (const x of val(n.getAttribute('list'), sc) || []) expand(n.childNodes, { ...sc, [as]: x }, out); continue; }
      if (tag === 'sc-if') { if (val(n.getAttribute('value'), sc)) expand(n.childNodes, sc, out); continue; }
      const kids = []; expand(n.childNodes, sc, kids);
      out.push({ tag, svg: n.namespaceURI === SVG, attrs: [...n.attributes].map((a) => [a.name, val(a.value, sc)]), kids });
    }
    return out;
  };
  const setAttr = (e, k, v) => {
    if (k === 'ref') { if (e._ref !== v) { e._ref = v; v(e); } return; }
    if (k.startsWith('on')) { const ev = k === 'onchange' ? 'input' : k.slice(2); if (!e._on) e._on = {}; if (!e._on[ev]) e.addEventListener(ev, (x) => e._on[ev] && e._on[ev](x)); e._on[ev] = v; return; }
    if (k === 'value') { if (e.value !== String(v)) e.value = v; return; }
    if (v == null || (v === false && !k.startsWith('aria-'))) { e.removeAttribute(k); return; }
    const s = v === true && !k.startsWith('aria-') ? '' : String(v);
    if (!e._a) e._a = {}; if (e._a[k] !== s) { e._a[k] = s; e.setAttribute(k, s); }
  };
  // 按位置比对，只改变了的地方
  const patch = (el, list) => {
    list.forEach((v, i) => {
      let c = el.childNodes[i]; const same = c && (v.text != null ? c.nodeType === 3 : c.localName === v.tag);
      if (!same) { const f = v.text != null ? document.createTextNode('') : v.svg ? document.createElementNS(SVG, v.tag) : document.createElement(v.tag); if (c) el.replaceChild(f, c); else el.appendChild(f); c = f; }
      if (v.text != null) { if (c.data !== v.text) c.data = v.text; return; }
      const order = v.attrs.slice().sort((a, b) => (a[0] === 'value') - (b[0] === 'value')); for (const [k, x] of order) setAttr(c, k, x);
      const names = v.attrs.map((a) => a[0]); for (const a of [...c.attributes]) if (!names.includes(a.name)) { c.removeAttribute(a.name); if (c._a) delete c._a[a.name]; }
      if (c._on) for (const ev of Object.keys(c._on)) if (!names.includes('on' + ev) && !(ev === 'input' && names.includes('onchange'))) c._on[ev] = null;
      patch(c, v.kids);
    });
    while (el.childNodes.length > list.length) el.removeChild(el.lastChild);
  };
  const app = new Component({}); app.redraw = () => patch(root, expand(tpl.childNodes, app.renderVals(), [])); app.redraw(); if (app.componentDidMount) app.componentDidMount();
  // 整张画面缩放到窗口大小
  const [w, h] = [+root.dataset.w, +root.dataset.h], fit = () => { const k = Math.min(innerWidth / w, innerHeight / h); root.style.transform = `translate(${(innerWidth - w * k) / 2}px,${Math.max(0, (innerHeight - h * k) / 2)}px) scale(${k})`; }; fit(); addEventListener('resize', fit);
};
