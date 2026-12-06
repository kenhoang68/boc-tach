// Biển vẫy cầm tay: fomex in UV, cắt bế theo đường bao phần in.
// Vẽ lại thiết kế ra ảnh (giữ cả ảnh chụp, gradient), bỏ nền trong suốt + nền trắng sát mép ảnh,
// lấy đường bao ngoài của phần in màu rồi nới ra "viền" 0–5mm làm đường cắt.
// File in và file cắt cùng gốc toạ độ (khung ảnh in) để cắt khớp hình in.
import * as G from "./geom.js";
import * as O from "./out.js";

const K = 25.4 / 72;
export const VAY_SET = { vien: 3, mauVien: "#ffffff", boNenTrang: true, nguong: 235, gom: 3, muot: 8, day: "5mm", dpi: 300 };
export const VAY_DAY = ["3mm", "5mm", "8mm"];

// khung có nội dung (bỏ hình phủ gần hết artboard: nền artboard)
export function contentBox(cap) {
  const P = cap.pageBox, PA = (P[2] - P[0]) * (P[3] - P[1]);
  let b = null;
  const add = (x) => { b = b ? [Math.min(b[0], x[0]), Math.min(b[1], x[1]), Math.max(b[2], x[2]), Math.max(b[3], x[3])] : x.slice(); };
  for (const im of cap.images) add(im);
  for (const s of cap.shapes) {
    const xs = s.rings.flat(), x0 = Math.min(...xs.map((p) => p[0])), y0 = Math.min(...xs.map((p) => p[1])), x1 = Math.max(...xs.map((p) => p[0])), y1 = Math.max(...xs.map((p) => p[1]));
    if ((x1 - x0) * (y1 - y0) > 0.9 * PA) continue;
    if (s.alpha !== undefined && s.alpha < 0.05) continue;
    add([x0, y0, x1, y1]);
  }
  for (const g of cap.glyphs) for (const r of g.rings) for (const p of r) add([p[0], p[1], p[0], p[1]]);
  if (!b) throw new Error("File không có hình hay ảnh nào để in");
  return [Math.max(P[0], b[0]), Math.max(P[1], b[1]), Math.min(P[2], b[2]), Math.min(P[3], b[3])];
}

// vẽ vùng box (mm) ra ảnh res px/mm
export function renderBox(mupdf, cap, box, res, alpha) {
  const W = Math.max(1, Math.ceil((box[2] - box[0]) * res)), H = Math.max(1, Math.ceil((box[3] - box[1]) * res));
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, W, H], alpha);
  if (alpha) pix.clear(); else pix.clear(255);
  const dev = new mupdf.DrawDevice(mupdf.Matrix.concat(mupdf.Matrix.translate(-box[0] / K, -box[1] / K), mupdf.Matrix.scale(res * K, res * K)), pix);
  for (const pg of cap.pages || [{ page: cap.page, M: mupdf.Matrix.identity, box: cap.pageBox }]) {
    if (pg.box[0] > box[2] || pg.box[2] < box[0]) continue;
    pg.page.run(dev, pg.M);
  }
  dev.close();
  const px = pix.getPixels().slice(), st = pix.getStride(), nc = pix.getNumberOfComponents(); // đã gồm kênh alpha
  try { dev.destroy(); } catch (e) {}
  try { pix.destroy(); } catch (e) {}
  return { px, W, H, st, nc };
}

// mặt nạ phần in: nền = trong suốt + (tuỳ chọn) trắng nối liền với mép
export function maskOf(r, { boNenTrang = true, nguong = 235 } = {}) {
  const { px, W, H, st, nc } = r, N = W * H, bg = new Uint8Array(N), stack = new Int32Array(N);
  const like = (i) => { const o = ((i / W) | 0) * st + (i % W) * nc, a = nc === 4 ? px[o + 3] : 255;
    return a < 128 || (boNenTrang && px[o] >= nguong && px[o + 1] >= nguong && px[o + 2] >= nguong); };
  let sp = 0;
  const push = (i) => { if (!bg[i] && like(i)) { bg[i] = 1; stack[sp++] = i; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (sp) { const i = stack[--sp], x = i % W;
    if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W); }
  for (let i = 0; i < N; i++) bg[i] = bg[i] ? 0 : 1; // -> phần in
  return bg;
}

// mặt nạ -> đa giác (theo mép điểm ảnh), toạ độ mm
export function traceMask(m, W, H, ox, oy, res) {
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] === 1;
  const W1 = W + 1, next = new Map();
  const add = (x0, y0, x1, y1) => { const k = y0 * W1 + x0; const v = next.get(k); const e = y1 * W1 + x1; if (v === undefined) next.set(k, e); else if (Array.isArray(v)) v.push(e); else next.set(k, [v, e]); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!on(x, y)) continue;
    if (!on(x, y - 1)) add(x, y, x + 1, y);           // cạnh trên: trái -> phải
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);   // phải: xuống
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);   // dưới: phải -> trái
    if (!on(x - 1, y)) add(x, y + 1, x, y);           // trái: lên
  }
  const take = (k) => { const v = next.get(k); if (v === undefined) return -1; if (Array.isArray(v)) { const e = v.pop(); if (!v.length) next.delete(k); return e; } next.delete(k); return v; };
  const rings = [];
  for (const start of [...next.keys()]) {
    while (next.has(start)) {
      const ring = []; let k = start, guard = 0;
      do { ring.push(k); k = take(k); } while (k >= 0 && k !== start && ++guard < 1e7);
      if (ring.length < 4) continue;
      const pts = []; // bỏ điểm thẳng hàng (bậc thang giữ góc)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
        const ax = a % W1, ay = (a / W1) | 0, bx = b % W1, by = (b / W1) | 0, cx = c % W1, cy = (c / W1) | 0;
        if ((bx - ax) * (cy - by) - (by - ay) * (cx - bx) !== 0) pts.push([ox + bx / res, oy + by / res]);
      }
      if (pts.length >= 3) rings.push(pts);
    }
  }
  return G.fromRings(rings, false);
}

// phân tích: vẽ ra ảnh ~4 px/mm, lấy phần in (chưa nới viền) — giữ lại để đổi viền nhanh
export function vayPhanTich(mupdf, cap, opt = VAY_SET) {
  const box0 = contentBox(cap), pad = 12;
  const box = [box0[0] - pad, box0[1] - pad, box0[2] + pad, box0[3] + pad];
  const area = (box[2] - box[0]) * (box[3] - box[1]), res = Math.max(1.5, Math.min(4, Math.sqrt(16e6 / area)));
  const r = renderBox(mupdf, cap, box, res, true);
  const m = maskOf(r, opt);
  let fg = G.outerOnly(traceMask(m, r.W, r.H, box[0], box[1], res));
  fg = G.offset(G.offset(fg, -0.3, "round"), 0.3, "round"); // bỏ gai/vụn 1 điểm ảnh
  return { fg, box, res, prev: r };
}

// đường cắt từ phần in: gom chi tiết rời gần nhau, bỏ vụn, nới viền
export function vayDuongCat(fg, opt = VAY_SET) {
  let g = G.outerOnly(fg);
  const gom = Math.max(0, +opt.gom || 0);
  if (gom > 0) g = G.outerOnly(G.offset(G.offset(g, gom, "round"), -gom, "round"));
  g = G.union(G.polys(g).filter((p) => G.area([p.outer]) >= 100).map((p) => p.outer)); // bỏ vụn < 1cm²
  const vien = Math.max(0, Math.min(5, +opt.vien || 0));
  let cut = vien > 0 ? G.outerOnly(G.offset(g, vien, "round")) : G.offset(G.offset(g, 0.3, "round"), -0.3, "round");
  // làm mịn: lấp các khe lõm hẹp (lá rau, tóc, chi tiết sát nhau) thành 1 nét vòng mềm;
  // rồi bo các gai lồi nhỏ trong phạm vi viền (không ăn vào phần in vì r ≤ viền)
  const muot = Math.max(0, +opt.muot || 0);
  if (muot > 0) {
    const r = Math.min(vien, muot) * 0.95;
    cut = G.union(G.polys(cut).map((p) => {
      let q = G.outerOnly(G.offset(G.offset([p.outer], muot, "round"), -muot, "round"));
      if (r > 0.2) q = G.offset(G.offset(q, -r, "round"), r, "round");
      return G.polys(q).sort((a, b) => G.area([b.outer]) - G.area([a.outer]))[0]?.outer || p.outer;
    }));
  }
  cut = G.clean(cut, 0.03);
  const pieces = G.polys(cut).map((p) => ({ g: [p.outer], b: G.bounds([p.outer]), a: G.area([p.outer]) }))
    .sort((p, q) => (p.b[1] < q.b[3] && q.b[1] < p.b[3] ? p.b[0] - q.b[0] : p.b[1] - q.b[1]));
  return { fgG: g, cut, pieces };
}

const hexRgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));

// dpi file in: theo độ phân giải ảnh gốc trong thiết kế (không phóng to vô ích), 150–300
export function dpiAnh(cap) { // độ phân giải thật của ảnh nét nhất trong file (0 = không có ảnh)
  let d = 0;
  for (const b of cap.images) if (b.px) d = Math.max(d, (b.px[0] / (b[2] - b[0])) * 25.4, (b.px[1] / (b[3] - b[1])) * 25.4);
  return d;
}
export function dpiGoc(cap) {
  const d = dpiAnh(cap);
  if (!d || cap.shapes.length + cap.glyphs.length > 20) return 300; // thiết kế vector: 300dpi
  return Math.max(150, Math.min(300, Math.ceil(d / 50) * 50));
}

// 1 biển: file in UV (CMYK SWOP, kênh trắng để trống vì fomex trắng không cần lót) + DXF đường cắt, cùng khung
export function vayXuat(mupdf, cap, piece, fgG, opt) {
  const bleed = 1.5; // in tràn ra ngoài đường cắt (không lộ mép trắng khi cắt lệch)
  const cb = G.bounds(piece), box = [cb[0] - bleed - 2, cb[1] - bleed - 2, cb[2] + bleed + 2, cb[3] + bleed + 2];
  let dpi = opt.dpi || 300; const mm2 = (box[2] - box[0]) * (box[3] - box[1]);
  while (mm2 * (dpi / 25.4) ** 2 > 40e6 && dpi > 150) dpi -= 50; // giữ vừa bộ nhớ máy
  const res = dpi / 25.4, r = renderBox(mupdf, cap, box, res, false), { W, H, px, st, nc } = r;
  const inMask = G.rasterize(G.offset(piece, bleed, "round"), box[0], box[1], 1 / res, W, H);
  const vien = (opt.mauVien || "#ffffff").toLowerCase(), coVien = vien !== "#ffffff" && +opt.vien > 0;
  const fgMask = coVien ? G.rasterize(G.inter(fgG, piece), box[0], box[1], 1 / res, W, H) : null;
  const vc = hexRgb(vien), out = new Uint8Array(W * H * 5);
  const cache = new Uint32Array(1 << 21), has = new Uint8Array(1 << 21);
  // ảnh xem trước nhỏ: màu in + đường cắt đỏ
  const f = Math.max(1, Math.ceil(W / 700)), pw = Math.floor(W / f), ph = Math.floor(H / f), prev = new Uint8ClampedArray(pw * ph * 4);
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
    const o = p * 5; out[o + 4] = 255; // không lót trắng
    if (!inMask[p]) continue;
    let R, Gc, B;
    if (fgMask && !fgMask[p]) [R, Gc, B] = vc; else { const q = y * st + x * nc; R = px[q]; Gc = px[q + 1]; B = px[q + 2]; }
    const key = ((R >> 1) << 14) | ((Gc >> 1) << 7) | (B >> 1);
    if (!has[key]) { const c = O.rgb2cmyk(R, Gc, B); cache[key] = (c[0] << 24 | c[1] << 16 | c[2] << 8 | c[3]) >>> 0; has[key] = 1; }
    const c = cache[key]; out[o] = c >>> 24; out[o + 1] = (c >>> 16) & 255; out[o + 2] = (c >>> 8) & 255; out[o + 3] = c & 255;
    if (x % f === 0 && y % f === 0 && x / f < pw && y / f < ph) { const v = ((y / f) * pw + x / f) * 4; prev[v] = R; prev[v + 1] = Gc; prev[v + 2] = B; prev[v + 3] = 255; }
  }
  const tif = O.tiff(W, H, out, dpi);
  const Hmm = H / res, Wmm = W / res, cutPaths = G.translate(piece, -box[0], -box[1]);
  const pm = G.rasterize(G.diff(G.offset(cutPaths, (1.2 * f) / res), G.offset(cutPaths, (-1.2 * f) / res)), 0, 0, f / res, pw, ph);
  for (let i = 0; i < pw * ph; i++) if (pm[i]) { prev[i * 4] = 230; prev[i * 4 + 1] = 20; prev[i * 4 + 2] = 30; prev[i * 4 + 3] = 255; }
  // DXF: khung file in (lớp KHUNG-FILE-IN) + đường cắt (lớp CAT), gốc = góc trên-trái file in
  const dxf = O.dxfLop([{ ten: "KHUNG-FILE-IN", mau: 8, g: G.rect(0, 0, Wmm, Hmm) }, { ten: "CAT", mau: 1, g: cutPaths }], Hmm);
  return { tif, dxf, W, H, dpi, wmm: Wmm, hmm: Hmm, prev: { w: pw, h: ph, rgba: prev }, chuVi: G.polys(piece).reduce((t, p) => t + chuVi(p.outer), 0) };
}
function chuVi(path) { let L = 0; for (let i = 0; i < path.length; i++) { const a = path[i], b = path[(i + 1) % path.length]; L += Math.hypot(a.X - b.X, a.Y - b.Y); } return L / G.SC; }
