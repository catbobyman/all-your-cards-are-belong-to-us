// 中国象棋：局面用 FEN（红方大写在下，黑方小写在上）。走法写成「列行-列行」，列 a..i 从左到右，行 0..9 从下到上。
export function parseFen(fen) {
  const rows = String(fen).trim().split(/\s+/)[0].split('/');
  const b = rows.map((r) => [...r].flatMap((x) => (/\d/.test(x) ? new Array(+x).fill('') : [x])));
  return b.length === 10 && b.every((r) => r.length === 9 && r.every((x) => !x || /[kabnrcpKABNRCP]/.test(x))) ? b : null;
}
const red = (p) => p === p.toUpperCase();
const inside = (r, c) => r >= 0 && r < 10 && c >= 0 && c < 9;
function targets(b, r, c) {
  const p = b[r][c], R = red(p), t = p.toLowerCase(), out = [];
  const go = (y, x) => { if (inside(y, x) && (!b[y][x] || red(b[y][x]) !== R)) out.push([y, x]); };
  const palace = (y, x) => x >= 3 && x <= 5 && (R ? y >= 7 && y <= 9 : y >= 0 && y <= 2);
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], X4 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  if (t === 'k') {
    for (const [y, x] of D4) if (palace(r + y, c + x)) go(r + y, c + x);
    for (let y = r + (R ? -1 : 1); inside(y, c); y += R ? -1 : 1) if (b[y][c]) { if (b[y][c].toLowerCase() === 'k') go(y, c); break; }
  }
  if (t === 'a') for (const [y, x] of X4) if (palace(r + y, c + x)) go(r + y, c + x);
  if (t === 'b') for (const [y, x] of X4) if (inside(r + 2 * y, c + 2 * x) && !b[r + y][c + x] && (R ? r + 2 * y >= 5 : r + 2 * y <= 4)) go(r + 2 * y, c + 2 * x);
  if (t === 'n') for (const [y, x] of D4) if (inside(r + y, c + x) && !b[r + y][c + x]) for (const s of [1, -1]) go(r + 2 * y + (y ? 0 : s), c + 2 * x + (x ? 0 : s));
  if (t === 'r' || t === 'c') for (const [y, x] of D4) { let jumped = false; for (let i = r + y, j = c + x; inside(i, j); i += y, j += x) { if (t === 'r') { go(i, j); if (b[i][j]) break; } else if (!jumped) { if (b[i][j]) jumped = true; else out.push([i, j]); } else if (b[i][j]) { go(i, j); break; } } }
  if (t === 'p') { go(r + (R ? -1 : 1), c); if (R ? r <= 4 : r >= 5) { go(r, c + 1); go(r, c - 1); } }
  return out;
}
export function inCheck(b, R) {
  let k; b.forEach((row, r) => row.forEach((p, c) => { if (p === (R ? 'K' : 'k')) k = [r, c]; }));
  return !k || b.some((row, r) => row.some((p, c) => p && red(p) !== R && targets(b, r, c).some(([y, x]) => y === k[0] && x === k[1])));
}
export const name = (r, c) => 'abcdefghi'[c] + (9 - r);
export function apply(b, mv) { const m = String(mv).match(/([a-i])(\d)\D?([a-i])(\d)/i); if (!m) return null; const f = (x) => x.toLowerCase().charCodeAt(0) - 97; const n = b.map((r) => r.slice()); n[9 - m[4]][f(m[3])] = n[9 - m[2]][f(m[1])]; n[9 - m[2]][f(m[1])] = ''; return n; }
export function legal(b, R = true) {
  const out = [];
  b.forEach((row, r) => row.forEach((p, c) => { if (p && red(p) === R) for (const [y, x] of targets(b, r, c)) { const mv = name(r, c) + '-' + name(y, x); if (!inCheck(apply(b, mv), R)) out.push(mv); } }));
  return out;
}
export const mates = (b, R = true) => legal(b, R).filter((m) => { const n = apply(b, m); return inCheck(n, !R) && !legal(n, !R).length; });
