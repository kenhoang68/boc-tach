// Ảnh thật trong thiết kế (hình chibi, logo dạng ảnh…) — khác ảnh hiệu ứng mockup (bóng đổ, ánh kim: ảnh 1 màu + mặt nạ mờ).
// Vẽ riêng từng ảnh (giữ đúng khung cắt của file) để đưa vào file in UV.
import * as G from "./geom.js";
import { traceMask } from "./vay.js";

const K = 25.4 / 72;

// ảnh thật hay ảnh hiệu ứng: ảnh bảng màu ≤ 4 màu là bóng/ánh; còn lại đếm số màu trên ảnh thu nhỏ
export function laAnhThat(mupdf, img) {
  try {
    const w = img.getWidth(), h = img.getHeight();
    if (w < 24 || h < 24 || img.getImageMask()) return false;
    const cs = img.getColorSpace(), ten = cs ? cs.getName() : "";
    const m = /^Indexed\((\d+)/.exec(ten); if (m && +m[1] <= 3) return false;
    let pm = img.toPixmap();
    if (pm.getColorSpace() && pm.getColorSpace().getNumberOfComponents() !== 3) pm = pm.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, false);
    const n = pm.getNumberOfComponents(), st = pm.getStride(), px = pm.getPixels(), set = new Set(), buoc = Math.max(1, Math.floor(Math.sqrt((w * h) / 20000)));
    for (let y = 0; y < h; y += buoc) for (let x = 0; x < w; x += buoc) { const o = y * st + x * n; set.add(((px[o] >> 4) << 8) | ((px[o + 1] >> 4) << 4) | (px[o + 2] >> 4)); if (set.size > 40) return true; }
    return false;
  } catch (e) { return false; }
}

// vẽ riêng ảnh thứ idx (thứ tự như capture), có kênh trong suốt, trong khung box (mm), res điểm/mm
export function veAnh(mupdf, cap, idx, box, res) {
  const W = Math.max(1, Math.ceil((box[2] - box[0]) * res)), H = Math.max(1, Math.ceil((box[3] - box[1]) * res));
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, W, H], true); pix.clear();
  const draw = new mupdf.DrawDevice(mupdf.Matrix.concat(mupdf.Matrix.translate(-box[0] / K, -box[1] / K), mupdf.Matrix.scale(res * K, res * K)), pix);
  let dem = 0, trongMask = 0; const kep = []; // kep: true = khung cắt đã chuyển cho máy vẽ
  const clip = (f) => { if (trongMask) return; kep.push(true); f(); };
  const dev = new mupdf.Device({
    clipPath(p, eo, ctm) { clip(() => draw.clipPath(p, eo, ctm)); },
    clipStrokePath(p, s, ctm) { clip(() => draw.clipStrokePath(p, s, ctm)); },
    clipText(t, ctm) { clip(() => draw.clipText(t, ctm)); },
    clipStrokeText(t, s, ctm) { clip(() => draw.clipStrokeText(t, s, ctm)); },
    clipImageMask(im, ctm) { if (trongMask) return; kep.push(true); draw.clipImageMask(im, ctm); },
    popClip() { if (trongMask) return; if (kep.pop()) draw.popClip(); },
    beginMask() { trongMask++; }, endMask() { trongMask--; if (!trongMask) kep.push(false); }, // mặt nạ mờ của nhóm: bỏ, popClip tương ứng cũng bỏ
    fillImage(im, ctm, alpha) { if (trongMask) return; const k = dem++; if (k === idx) draw.fillImage(im, ctm, 1); },
  });
  for (const pg of cap.pages) { if (pg.box[0] > box[2] || pg.box[2] < box[0]) continue; pg.page.run(dev, pg.M); }
  dev.close(); draw.close();
  const px = pix.getPixels().slice(), st = pix.getStride();
  try { draw.destroy(); } catch (e) {} try { pix.destroy(); } catch (e) {}
  return { px, W, H, st, box, res };
}

// hình bao phần ảnh nhìn thấy (bỏ chỗ trong suốt), toạ độ mm
export function vienAnh(r, nguong = 128) {
  const m = new Uint8Array(r.W * r.H);
  for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) if (r.px[y * r.st + x * 4 + 3] >= nguong) m[y * r.W + x] = 1;
  return traceMask(m, r.W, r.H, r.box[0], r.box[1], r.res);
}

// các ảnh thật trong file: [{ idx, box, g (hình bao), rgb (màu trung bình) }]
export function timAnhThat(mupdf, cap) {
  const out = [];
  cap.images.forEach((b, idx) => {
    if (!b.that) return;
    const box = [Math.floor(b[0]), Math.floor(b[1]), Math.ceil(b[2]), Math.ceil(b[3])];
    const r = veAnh(mupdf, cap, idx, box, 2); // 0,5mm/điểm: đủ để lấy hình bao
    let g = vienAnh(r); if (!g.length) return;
    g = G.offset(G.offset(g, 0.6, "round"), -0.6, "round");
    let s = [0, 0, 0], n = 0;
    for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) { const o = y * r.st + x * 4; if (r.px[o + 3] > 200) { s[0] += r.px[o] / r.px[o + 3]; s[1] += r.px[o + 1] / r.px[o + 3]; s[2] += r.px[o + 2] / r.px[o + 3]; n++; } }
    out.push({ idx, box, g, rgb: n ? s.map((v) => v / n) : [0.5, 0.5, 0.5], px: b.px });
  });
  return out;
}
