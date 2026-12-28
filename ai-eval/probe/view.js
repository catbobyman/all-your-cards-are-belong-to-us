// 在眼镜端转动、裁切照片。turn 是逆时针转的度数；box 是 [左, 上, 宽, 高]，0 到 1 的比例，先裁再转；long 是输出长边上限。
export async function view(blob, { turn = 0, box = [0, 0, 1, 1], long = 1280 } = {}) {
  const bmp = await createImageBitmap(blob);
  try {
    const [x, y, w, h] = [box[0] * bmp.width, box[1] * bmp.height, box[2] * bmp.width, box[3] * bmp.height].map(Math.round);
    const a = (-turn * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), W = w * c + h * s, H = w * s + h * c, k = Math.min(2, long / Math.max(W, H));
    const canvas = new Canvas(Math.round(W * k), Math.round(H * k)), ctx = canvas.getContext('2d');
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2); ctx.rotate(a); ctx.scale(k, k);
    ctx.drawImage(bmp, x, y, w, h, -w / 2, -h / 2, w, h);
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  } finally { bmp.close(); }
}
// 把几种转法拼成一张 2×2 的图，左上角标 1 到 4，让模型挑出数字正着的那张
export async function sheet(blob, { turns, box = [0, 0, 1, 1], cell = 640 }) {
  const bmp = await createImageBitmap(blob);
  try {
    const canvas = new Canvas(cell * 2, cell * 2), ctx = canvas.getContext('2d'), w = box[2] * bmp.width, h = box[3] * bmp.height, k = (cell - 8) / Math.max(w, h);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cell * 2, cell * 2);
    turns.forEach((turn, i) => {
      const x = (i % 2) * cell, y = (i >> 1) * cell;
      ctx.save(); ctx.translate(x + cell / 2, y + cell / 2); ctx.rotate((-turn * Math.PI) / 180); ctx.scale(k, k);
      ctx.drawImage(bmp, box[0] * bmp.width, box[1] * bmp.height, w, h, -w / 2, -h / 2, w, h); ctx.restore();
      ctx.fillStyle = '#ff0'; ctx.fillRect(x + 6, y + 6, 64, 64); ctx.fillStyle = '#000'; ctx.font = 'bold 52px sans-serif'; ctx.fillText(String(i + 1), x + 22, y + 58);
    });
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  } finally { bmp.close(); }
}
