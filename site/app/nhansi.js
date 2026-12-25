// Nhận dạng theo hình dáng: con số trong font hỏng (thiếu bảng tra chữ nên đọc ra "�"), hình tim, ốc tròn.
// Chỉ dùng để đặt tên / biết đâu là số nhà — không đổi đường cắt.
import * as G from "./geom.js";

const W = 20, H = 28;
// ép hình về lưới W×H theo khung bao: mỗi ô = tỉ lệ phủ; kèm tỉ lệ rộng/cao và số lòng kín
function luoi(g) {
  const b = G.bounds(g), bw = b[2] - b[0], bh = b[3] - b[1]; if (!(bw > 0 && bh > 0)) return null;
  const k = 4, res = 1, m = G.rasterize(g.map((p) => p.map((q) => ({ X: ((q.X / G.SC - b[0]) / bw) * W * k * G.SC, Y: ((q.Y / G.SC - b[1]) / bh) * H * k * G.SC }))), 0, 0, res, W * k, H * k), o = new Float32Array(W * H);
  for (let y = 0; y < H * k; y++) for (let x = 0; x < W * k; x++) if (m[y * W * k + x]) o[((y / k) | 0) * W + ((x / k) | 0)] += 1 / (k * k);
  const ps = G.polys(g), at = G.area(g); let lo = 0; for (const p of ps) for (const r of p.holes) if (Math.abs(G.area([r])) > 0.004 * at) lo++;
  return { o, tl: bw / bh, lo, manh: ps.length };
}
const lech = (a, b) => { let s = 0; for (let i = 0; i < a.o.length; i++) s += Math.abs(a.o[i] - b.o[i]); return s / a.o.length + 0.25 * Math.abs(Math.log(a.tl / b.tl)); };

let mau = null; // hình 10 chữ số + chữ cái của 4 font có sẵn trong MuPDF
function dungMau(mupdf) {
  const ds = [];
  for (const f of ["Times-Roman", "Times-Bold", "Helvetica", "Helvetica-Bold"]) for (const ch of "0123456789ABCDEFGHKLMNOPQRSTUVXYabcdeghklmnopqrstuvxy") {
    const font = new mupdf.Font(f), t = new mupdf.Text(); t.showGlyph(font, [100, 0, 0, -100, 20, 110], font.encodeCharacter(ch.codePointAt(0)), ch.codePointAt(0));
    const N = 150, pm = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, 0, N, N], false); pm.clear(255);
    const dv = new mupdf.DrawDevice(mupdf.Matrix.identity, pm); dv.fillText(t, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, [0], 1); dv.close();
    const px = pm.getPixels(), st = pm.getStride(), hang = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (px[y * st + x] < 128) { let e = x; while (e < N && px[y * st + e] < 128) e++; hang.push(G.rect(x, y, e, y + 1)); x = e; }
    if (hang.length) ds.push({ ch, ...luoi(G.union(...hang)) });
  }
  return ds;
}
// trả về "0".."9" hoặc "" nếu không chắc
export function docSo(mupdf, rings, ghi) {
  try {
    mau = mau || dungMau(mupdf);
    const h = luoi(G.fromRings(rings)); if (!h || h.manh !== 1) return "";
    const d = mau.filter((m) => m.lo === h.lo && m.manh === 1).map((m) => [lech(h, m), m.ch]).sort((a, b) => a[0] - b[0]);
    const so = d.find((x) => /\d/.test(x[1])), chu = d.find((x) => !/\d/.test(x[1])), so2 = so && d.find((x) => /\d/.test(x[1]) && x[1] !== so[1]);
    if (ghi) ghi([so, chu, so2]);
    if (!so || so[0] > 0.21 || (chu && chu[0] <= so[0]) || (so2 && so2[0] - so[0] < 0.03)) return "";
    return so[1];
  } catch (e) { return ""; }
}
// "Tim" | "Ốc tròn" | "" cho 1 hình đơn
let tim = null;
export function tenHinh(g) {
  const ps = G.polys(g); if (ps.length !== 1) return "";
  const p = [ps[0].outer], b = G.bounds(p), w = b[2] - b[0], h = b[3] - b[1], a = Math.abs(G.area(p));
  if (Math.abs(w - h) < 0.06 * w && Math.abs(a / ((Math.PI * w * h) / 4) - 1) < 0.03 && p[0].every((q) => Math.abs(Math.hypot(q.X / G.SC - (b[0] + b[2]) / 2, q.Y / G.SC - (b[1] + b[3]) / 2) / ((w + h) / 4) - 1) < 0.08)) return w >= 4 && w <= 18 ? "Ốc tròn" : "Hình tròn";
  if (!tim) { const r = []; for (let i = 0; i < 80; i++) { const t = (i * Math.PI) / 40; r.push([16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); } const g0 = G.fromRings([r]); tim = [-30, -20, -10, 0, 10, 20, 30].map((d) => luoi(G.rotate(g0, d, 0, 0))); }
  const x = luoi(p); return x && Math.min(...tim.map((t) => lech(x, t))) < 0.1 ? "Tim" : "";
}
