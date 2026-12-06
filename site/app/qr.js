// QR code để bàn: mặt mica in UV (cháo 3mm / trong 3mm / trắng sữa 2mm) có lưỡi cắm vào khe đế mica 5mm,
// chi tiết trang trí mica gương vàng/bạc 2mm (khung rỗng quanh mã QR, viền bao mặt), fomex 5mm tặng kèm.
// Sale không vẽ đế: app tự thêm lưỡi ở đáy mặt và khe chính giữa đế.
import * as G from "./geom.js";
import * as O from "./out.js";
import { renderBox } from "./vay.js";

export const QR_MAT = {
  chao: { ten: "Mica cháo 3mm", day: 3, lot: true },
  trong: { ten: "Mica trong 3mm", day: 3, lot: true },
  sua: { ten: "Mica trắng sữa 2mm", day: 2, lot: false },
};
export const QR_DE = { trong: "Mica trong 5mm", chao: "Mica cháo 5mm" };
export const GUONG = { vang: "Mica gương vàng 2mm", bac: "Mica gương bạc 2mm", in: "In màu (không cắt gương)" };
export const QR_SET = { mat: "", de: "", luoi: 90, deW: 140, deH: 60, deR: 5, ho: 0.2, fomex: null, guong: {}, guongDe: "" };
const DAY_DE = 5, DAY_GUONG = 2;

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toUpperCase().replace(/\s+/g, " ");
const bbOf = (rings) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of rings) for (const [x, y] of r) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
const chua = (a, b, t = 0.5) => b[0] >= a[0] - t && b[1] >= a[1] - t && b[2] <= a[2] + t && b[3] <= a[3] + t;
const giong = (a, b, t = 1.5) => a.every((v, i) => Math.abs(v - b[i]) <= t);
const geomOf = (s) => (s.kind === "stroke" ? G.strokeToPoly(s.rings, s.closed, s.width) : G.fromRings(s.rings, s.eo));

// màu → loại gương: xám/ánh kim → bạc, vàng cam → vàng, màu khác → in thường
export function loaiGuong(rgb) {
  if (!rgb) return "bac";
  const [r, g, b] = rgb, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (s < 0.2 && l > 0.45) return "bac";
  let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  if (h >= 25 && h <= 65 && s > 0.35) return "vang";
  return "in";
}

// ---------- phân tích file ----------
export function qrPhanTich(cap, tenFile = "") {
  const sh = cap.shapes.map((s, i) => ({ s, i, b: bbOf(s.rings) }));
  const imgs = cap.images.map((b) => b.slice(0, 4));
  // mặt: hình tô màu trơn (hoặc nét kín) ≥ 60mm có ảnh/chữ bên trong, không chứa hình ứng viên nào khác (nền vàng, khung ngoài bị loại)
  // số chi tiết bên trong (chữ + hình + ảnh): mặt có nhiều, khung quanh mã QR chỉ có 1 ảnh
  const nTrong = (b) => cap.glyphs.filter((g) => { const [x, y] = g.base; return x > b[0] && x < b[2] && y > b[1] && y < b[3]; }).length +
    sh.filter((o) => chua(b, o.b, 0) && !giong(o.b, b)).length + imgs.filter((m) => chua(b, m, 1)).length;
  const ung = (allowShade) => sh.filter(({ s, b }) => (s.kind === "fill" || (allowShade && s.kind === "shade") || (s.kind === "stroke" && s.closed.every(Boolean))) && (s.alpha ?? 1) > 0.5 &&
    Math.min(b[2] - b[0], b[3] - b[1]) >= 60 && Math.max(b[2] - b[0], b[3] - b[1]) <= 700 && nTrong(b) >= 12);
  let cands = ung(false); if (!cands.length) cands = ung(true);
  const dt = (b) => (b[2] - b[0]) * (b[3] - b[1]);
  const cat = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3] && !chua(a, b, 0.5) && !chua(b, a, 0.5);
  cands = cands.filter((c) => !cands.some((o) => dt(o.b) > dt(c.b) && cat(o.b, c.b))); // hình bóng/hiệu ứng chồng lấn mép mặt
  const inner = cands.filter((c) => !cands.some((o) => o !== c && !giong(o.b, c.b) && chua(c.b, o.b, 0.5)));
  const nhom = [];
  for (const c of inner) { const g = nhom.find((n) => giong(n.b, c.b)); if (g) g.ds.push(c); else nhom.push({ b: c.b, ds: [c] }); }
  if (!nhom.length) throw new Error("Không tìm thấy mặt QR trong file (cần 1 hình nền mặt có mã QR/chữ bên trong)");
  nhom.sort((a, b) => a.b[0] - b.b[0] || a.b[1] - b.b[1]);
  // ghi chú của sale: chữ nằm ngoài mọi mặt, phía trên mặt
  const ngoai = cap.glyphs.filter((g) => !nhom.some((n) => { const [x, y] = g.base; return x > n.b[0] - 1 && x < n.b[2] + 1 && y > n.b[1] - 1 && y < n.b[3] + 1; }));
  const ghiOf = (b) => { const w = b[2] - b[0]; return ngoai.filter((g) => g.base[0] > b[0] - 0.4 * w && g.base[0] < b[2] + 0.4 * w && g.base[1] < b[1]).sort((p, q) => p.base[1] - q.base[1] || p.base[0] - q.base[0])
    .reduce((t, g, i, ds) => t + (i && Math.abs(g.base[1] - ds[i - 1].base[1]) > 2 ? " · " : "") + g.ch, "").trim(); };
  const dong = (ds) => ds.slice().sort((p, q) => p.base[1] - q.base[1] || p.base[0] - q.base[0])
    .reduce((t, g, i, a) => t + (i && Math.abs(g.base[1] - a[i - 1].base[1]) > 2 ? " · " : "") + g.ch, "").trim();
  const ghiAll = dong(ngoai);
  const faces = nhom.map((n, k) => {
    const nen = n.ds.filter((d) => d.s.kind !== "stroke"), net = sh.filter(({ s, b }) => s.kind === "stroke" && giong(b, n.b, 3));
    const vienGuong = net.filter(({ s }) => s.width >= 1); // nét dày chạy theo mép mặt = viền bao mặt
    // mặt = hình nền (nét viền không làm mặt to ra: viền gương cùng cỡ, đặt đè lên mặt)
    let g = G.union(...(nen.length ? nen.map((d) => geomOf(d.s)) : n.ds.map((d) => G.fromRings(d.s.rings, false))));
    g = G.clean(G.outerOnly(g), 0.02);
    const fb = G.bounds(g);
    const anh = imgs.filter((m) => chua(fb, m, 1));
    // khung gương: hình bao quanh 1 ảnh (mã QR), cách mép ảnh 0,5–12mm mỗi phía
    const mir = [];
    for (const { s, b } of sh) {
      if (s.kind === "stroke" || !chua(fb, b, 1) || (s.alpha ?? 1) < 0.5) continue;
      const w = b[2] - b[0], h = b[3] - b[1]; if (Math.min(w, h) < 12 || w > 0.8 * (fb[2] - fb[0])) continue;
      const m = anh.find((a) => chua(b, a, 0) && [a[0] - b[0], a[1] - b[1], b[2] - a[2], b[3] - a[3]].every((d) => d >= 0.5 && d <= 12));
      if (!m || mir.some((x) => giong(x.b, b, 1))) continue;
      const ring = G.diff(geomOf(s), G.rect(m[0], m[1], m[2], m[3]));
      if (G.area(ring) < 20) continue;
      mir.push({ kieu: "khung", b, g: ring, rgb: s.rgb, loai: loaiGuong(s.rgb), qr: m });
    }
    for (const { s } of vienGuong) mir.push({ kieu: "vien", b: fb, g: G.diff(g, G.offset(g, -s.width, "round")), rgb: s.rgb, loai: loaiGuong(s.rgb), rong: s.width }); // khung cùng cỡ mặt, rộng = nét viền
    mir.sort((p, q) => (p.kieu === "vien") - (q.kieu === "vien") || p.b[1] - q.b[1] || p.b[0] - q.b[0]);
    mir.forEach((x, i) => { x.id = `${k}-${i}`; x.ten = x.kieu === "vien" ? "Viền bao mặt" : `Khung QR ${mir.filter((y, j) => j <= i && y.kieu === "khung").length}`; });
    // ô QR: ảnh trong khung gương, hoặc ảnh vuông 25–90mm
    const qrs = anh.filter((a) => mir.some((x) => x.qr === a) || (Math.abs((a[2] - a[0]) - (a[3] - a[1])) < 1 && a[2] - a[0] >= 25 && a[2] - a[0] <= 90));
    const ghi = ghiOf(n.b);
    return { g, b: fb, mir, qrs, ghi };
  });
  // mặt riêng cho fomex tặng: ghi chú có "FOMEX" mà không có "MICA" (khi file có nhiều mặt)
  for (const f of faces) f.fomexRieng = faces.length > 1 && /FOMEX/.test(norm(f.ghi)) && !/MICA|QR|CO TANG/.test(norm(f.ghi));
  const chinh = faces.filter((f) => !f.fomexRieng), fx = faces.filter((f) => f.fomexRieng);
  if (!chinh.length) throw new Error("Chỉ thấy mặt fomex tặng, không thấy mặt QR chính");
  chinh.forEach((f, i) => { f.fomexFace = fx.length ? fx[Math.min(i, fx.length - 1)] : f; });
  const n = norm(ghiAll), nf = norm(tenFile);
  const matOf = (t) => (/TRANG SUA/.test(t) ? "sua" : /\bNHAM\b|\bCHAO\b/.test(t) ? "chao" : /MICA TRONG\b|TRONG SUOT/.test(t) ? "trong" : "");
  const matTuGhi = matOf(n) || matOf(nf); // ghi chú trong file, không có thì theo tên file
  return { faces: chinh, ghi: ghiAll.trim(), matTuGhi, matNguon: matOf(n) ? "ghi chú sale" : matOf(nf) ? "tên file" : "", tangFomex: /FOMEX/.test(n) || /FOMEX/.test(nf) };
}

// tuỳ chọn có hiệu lực (giá trị tự đoán khi người dùng chưa chọn)
export function qrOpt(an, o = {}) {
  const r = { ...QR_SET, ...o };
  r.mat = r.mat || an.matTuGhi || "chao";
  r.de = r.de || (r.mat === "trong" ? "trong" : r.mat === "chao" ? "chao" : "trong");
  if (r.fomex === null || r.fomex === undefined) r.fomex = an.tangFomex;
  r.guong = { ...(o.guong || {}) };
  for (const f of an.faces) for (const m of f.mir) if (!r.guong[m.id]) r.guong[m.id] = m.loai;
  const co = Object.values(r.guong);
  r.guongDe = r.mat === "sua" ? r.guongDe || (co.includes("vang") ? "vang" : "bac") : "";
  return r;
}

// ---------- hình cắt ----------
const bo = (x0, y0, x1, y1, r) => (r > 0 ? G.offset(G.rect(x0 + r, y0 + r, x1 - r, y1 - r), r, "round") : G.rect(x0, y0, x1, y1));
export function qrHinh(f, o) {
  const M = QR_MAT[o.mat], hDe = DAY_DE + (o.guongDe ? DAY_GUONG : 0), L = Math.min(+o.luoi || 90, f.b[2] - f.b[0] - 10);
  const cx = (f.b[0] + f.b[2]) / 2, y1 = f.b[3];
  const luoi = G.rect(cx - L / 2, y1 - 2, cx + L / 2, y1 + hDe);
  const mat = G.clean(G.outerOnly(G.union(f.g, luoi)), 0.02);
  // đế: chữ nhật bo góc, khe xuyên chính giữa (rộng hơn lưỡi/độ dày mặt 1 khoảng hở)
  const W = Math.max(+o.deW || 140, L + 20), D = Math.max(+o.deH || 60, M.day + 20), ho = +o.ho || 0.2;
  const de = G.diff(bo(0, 0, W, D, +o.deR || 5), G.rect(W / 2 - (L + ho) / 2, D / 2 - (M.day + ho) / 2, W / 2 + (L + ho) / 2, D / 2 + (M.day + ho) / 2));
  return { mat, luoi: [L, hDe], de, deKho: [W, D], fomex: G.clean(G.outerOnly(f.fomexFace.g), 0.02), hDe };
}

// ---------- file in ----------
// Vẽ lại vùng mặt 300dpi rồi lọc: ngoài mặt không in; chỗ dán gương không in; nền trắng không in (mica trong/cháo,
// có lót trắng dưới phần màu, ô QR lót trắng cả ô); mica trắng sữa: không lót. Fomex: in 100% chi tiết, không lót.
export function qrIn(mupdf, cap, f, khung, o, fomex = false) {
  const dpi = 300, res = dpi / 25.4, b = G.bounds(khung);
  const r = renderBox(mupdf, cap, b, res, false), { W, H, px, st, nc } = r;
  const src = fomex ? f.fomexFace : f;
  const vung = G.offset(G.outerOnly(src.g), -0.3, "round"); // bỏ nét chỉ mép (đường cắt sale vẽ)
  const inM = G.rasterize(vung, b[0], b[1], 1 / res, W, H);
  const guong = fomex ? [] : f.mir.filter((m) => o.guong[m.id] !== "in").map((m) => m.g);
  const gM = guong.length ? G.rasterize(G.offset(G.union(...guong), 0.2, "round"), b[0], b[1], 1 / res, W, H) : null;
  const lot = !fomex && QR_MAT[o.mat].lot;
  const qM = lot && f.qrs.length ? G.rasterize(G.union(...f.qrs.map((a) => G.rect(a[0], a[1], a[2], a[3]))), b[0], b[1], 1 / res, W, H) : null;
  const out = new Uint8Array(W * H * 5), rgb = new Uint8Array(W * H * 3).fill(255), mask = new Uint8Array(W * H);
  const cache = new Map();
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
    const ov = p * 5; out[ov + 4] = 255;
    if (!inM[p] || (gM && gM[p])) continue;
    const q = y * st + x * nc, R = px[q], Gc = px[q + 1], B = px[q + 2];
    const trang = R >= 245 && Gc >= 245 && B >= 245, oQR = qM && qM[p];
    if (trang && !oQR && !fomex) continue; // nền trắng: không in
    mask[p] = 1; rgb[p * 3] = R; rgb[p * 3 + 1] = Gc; rgb[p * 3 + 2] = B;
    if (!trang) { const k = (R << 16) | (Gc << 8) | B; let c = cache.get(k); if (!c) { c = O.rgb2cmyk(R, Gc, B); cache.set(k, c); } out[ov] = c[0]; out[ov + 1] = c[1]; out[ov + 2] = c[2]; out[ov + 3] = c[3]; }
    if (lot) out[ov + 4] = 0; // lót trắng
  }
  return { bytes: O.tiff(W, H, out, dpi), W, H, rgb, inMask: mask, lnMask: null, wmm: W / res, hmm: H / res };
}
