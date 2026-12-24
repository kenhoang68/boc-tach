// Xuất file: DXF (R12, mm), TIF in UV (CMYK SWOP + Spot Color 1 = trắng), raster màu.
import * as G from "./geom.js";
import { catChung } from "./trung.js";
import { LUT_N, LUT_B64, ICC_B64 } from "./assets.js";

const b64 = (s) => { if (typeof atob === "function") { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; } return new Uint8Array(Buffer.from(s, "base64")); };
let LUT = null, ICC = null;
const lut = () => (LUT ||= b64(LUT_B64));
const icc = () => (ICC ||= b64(ICC_B64));

// ---------- DXF ----------
// chung = true: đoạn cắt trùng giữa các phôi chỉ xuất 1 lần (đường hở), xem trung.js
export function dxf(g, chung = false) {
  // g: paths (mm*SC) đã dời về gốc 0; trục Y lật lên trên
  return dxfLop([{ ten: "CAT", mau: 1, g }], G.bounds(g)[3], chung);
}

// DXF nhiều lớp: lops [{ten, mau (mã màu ACI), g, net}], H = chiều cao khung (mm) để lật trục Y cho mọi lớp cùng gốc
// net: [[[x,y],[x,y]]…] đường hở nét đứt (đường uốn) — chỉ để thợ nhìn, không phải đường cắt
export function dxfLop(lops, H, chung = false) {
  const L = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "9", "$INSUNITS", "70", "4", "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES"];
  if (lops.some((l) => l.net)) L.push("0", "TABLE", "2", "LTYPE", "70", "2", "0", "LTYPE", "2", "CONTINUOUS", "70", "0", "3", "Solid", "72", "65", "73", "0", "40", "0",
    "0", "LTYPE", "2", "DASHED", "70", "0", "3", "- - - -", "72", "65", "73", "2", "40", "8", "49", "5", "49", "-3", "0", "ENDTAB"); // gạch 5mm, hở 3mm
  L.push("0", "TABLE", "2", "LAYER", "70", String(lops.length));
  for (const l of lops) L.push("0", "LAYER", "2", l.ten, "70", "0", "62", String(l.mau || 7), "6", l.net ? "DASHED" : "CONTINUOUS");
  L.push("0", "ENDTAB", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES");
  const pl = (ten, pts, kin) => {
    L.push("0", "POLYLINE", "8", ten, "66", "1", "10", "0", "20", "0", "30", "0", "70", kin ? "1" : "0");
    for (const q of pts) L.push("0", "VERTEX", "8", ten, "10", (q.X / G.SC).toFixed(3), "20", (H - q.Y / G.SC).toFixed(3), "30", "0");
    L.push("0", "SEQEND", "8", ten);
  };
  if (chung) {
    const r = catChung(lops.flatMap((l) => l.g.map((p) => ({ p, lop: l.ten }))));
    for (const l of lops) { for (const k of r.kin) if (k.lop === l.ten) pl(l.ten, k.p, true); for (const m of r.mo) if (m.lop === l.ten) pl(l.ten, m.pts, false); }
  } else for (const l of lops) for (const p of l.g) pl(l.ten, p, true);
  for (const l of lops) for (const [a, b] of l.net || []) L.push("0", "LINE", "8", l.ten, "6", "DASHED", "10", a[0].toFixed(3), "20", (H - a[1]).toFixed(3), "30", "0", "11", b[0].toFixed(3), "21", (H - b[1]).toFixed(3), "31", "0");
  L.push("0", "ENDSEC", "0", "EOF");
  return L.join("\r\n") + "\r\n";
}

// ---------- màu ----------
export function rgb2cmyk(r, g, b) { // 0..255 -> 4 bytes, nội suy 3 chiều trên LUT SWOP
  const N = LUT_N, T = lut(), s = (N - 1) / 255;
  const fr = r * s, fg = g * s, fb = b * s;
  const r0 = Math.min(N - 2, Math.floor(fr)), g0 = Math.min(N - 2, Math.floor(fg)), b0 = Math.min(N - 2, Math.floor(fb));
  const dr = fr - r0, dg = fg - g0, db = fb - b0, out = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    let v = 0;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let l = 0; l < 2; l++) {
      const w = (i ? dr : 1 - dr) * (j ? dg : 1 - dg) * (l ? db : 1 - db);
      v += w * T[(((r0 + i) * N + (g0 + j)) * N + (b0 + l)) * 4 + k];
    }
    out[k] = Math.round(v);
  }
  return out;
}

function rasterBox(g, ox, oy, res, W, H) { // chỉ quét trong khung của hình
  const b = G.bounds(g);
  const x0 = Math.max(0, Math.floor((b[0] - ox) / res) - 1), y0 = Math.max(0, Math.floor((b[1] - oy) / res) - 1);
  const x1 = Math.min(W, Math.ceil((b[2] - ox) / res) + 1), y1 = Math.min(H, Math.ceil((b[3] - oy) / res) + 1);
  if (x1 <= x0 || y1 <= y0) return null;
  const w = x1 - x0, h = y1 - y0;
  return { x0, y0, w, h, m: G.rasterize(g, ox + x0 * res, oy + y0 * res, res, w, h) };
}

// ---------- TIF ----------
function imageResources(dpi = 300) {
  const parts = [];
  const blk = (id, data) => { const len = data.length, pad = len % 2; const a = new Uint8Array(4 + 2 + 2 + 4 + len + pad); const dv = new DataView(a.buffer); a.set([56, 66, 73, 77], 0); dv.setUint16(4, id); dv.setUint16(6, 0); dv.setUint32(8, len); a.set(data, 12); parts.push(a); };
  const ri = new Uint8Array(16), dv = new DataView(ri.buffer); dv.setUint32(0, dpi << 16); dv.setUint16(4, 1); dv.setUint16(6, 2); dv.setUint32(8, dpi << 16); dv.setUint16(12, 1); dv.setUint16(14, 2); blk(1005, ri);
  const nm = "Spot Color 1"; const pn = new Uint8Array(nm.length + 1); pn[0] = nm.length; for (let i = 0; i < nm.length; i++) pn[i + 1] = nm.charCodeAt(i); blk(1006, pn);
  const u = nm + "\0"; const un = new Uint8Array(4 + u.length * 2); const dvu = new DataView(un.buffer); dvu.setUint32(0, u.length); for (let i = 0; i < u.length; i++) dvu.setUint16(4 + i * 2, u.charCodeAt(i)); blk(1045, un);
  blk(1077, new Uint8Array([0, 0, 0, 1, 0, 0, 255, 255, 0, 0, 0, 0, 0, 0, 0, 0, 2]));
  const tot = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(tot); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
export function tiff(W, H, px5, dpi = 300) { // px5: Uint8Array W*H*5 (C,M,Y,K,Spot)
  const ICCb = icc(), IR = imageResources(dpi), soft = new TextEncoder().encode("An Tam Decor - Boc tach lop bien\0");
  const tags = [];
  const T = (tag, type, count, val) => tags.push({ tag, type, count, val });
  // val: số (SHORT/LONG) hoặc {data: Uint8Array}
  T(256, 4, 1, W); T(257, 4, 1, H); T(258, 3, 5, { shorts: [8, 8, 8, 8, 8] }); T(259, 3, 1, 1); T(262, 3, 1, 5);
  T(273, 4, 1, 0); T(277, 3, 1, 5); T(278, 4, 1, H); T(279, 4, 1, W * H * 5); T(282, 5, 1, { rat: [dpi, 1] }); T(283, 5, 1, { rat: [dpi, 1] });
  T(284, 3, 1, 1); T(296, 3, 1, 2); T(305, 2, soft.length, { data: soft }); T(338, 3, 1, 0);
  T(34377, 7, IR.length, { data: IR }); T(34675, 7, ICCb.length, { data: ICCb });
  tags.sort((a, b) => a.tag - b.tag);
  const ifdSize = 2 + tags.length * 12 + 4;
  let extraOff = 8 + ifdSize; const extras = [];
  for (const t of tags) {
    const v = t.val;
    let bytes = null;
    if (v && v.data) bytes = v.data; else if (v && v.shorts) { bytes = new Uint8Array(v.shorts.length * 2); const d = new DataView(bytes.buffer); v.shorts.forEach((s, i) => d.setUint16(i * 2, s, true)); } else if (v && v.rat) { bytes = new Uint8Array(8); const d = new DataView(bytes.buffer); d.setUint32(0, v.rat[0], true); d.setUint32(4, v.rat[1], true); }
    if (bytes && bytes.length > 4) { t.off = extraOff; extras.push(bytes); extraOff += bytes.length + (bytes.length % 2); } else if (bytes) t.inline = bytes;
  }
  const dataOff = extraOff;
  tags.find((t) => t.tag === 273).val = dataOff;
  const total = dataOff + W * H * 5;
  const buf = new Uint8Array(total), dv = new DataView(buf.buffer);
  buf.set([73, 73], 0); dv.setUint16(2, 42, true); dv.setUint32(4, 8, true);
  dv.setUint16(8, tags.length, true);
  tags.forEach((t, i) => {
    const o = 10 + i * 12; dv.setUint16(o, t.tag, true); dv.setUint16(o + 2, t.type, true); dv.setUint32(o + 4, t.count, true);
    if (t.off !== undefined) dv.setUint32(o + 8, t.off, true);
    else if (t.inline) buf.set(t.inline, o + 8);
    else if (t.type === 3) dv.setUint16(o + 8, t.val, true); else dv.setUint32(o + 8, t.val, true);
  });
  dv.setUint32(10 + tags.length * 12, 0, true);
  let eo = 8 + ifdSize; for (const e of extras) { buf.set(e, eo); eo += e.length + (e.length % 2); }
  buf.set(px5, dataOff);
  return buf;
}

// File in cho 1 phôi: items [{g, rgb(0..1)}] vẽ theo thứ tự; vùng in màu = vungIn (đã thu), trắng = vungTrang;
// lines: [{g}] nét định vị K100 không lót trắng. Khung ảnh = khung phôi.
export function printTif(piece, items, { vungIn = null, vungTrang = null, lines = [] } = {}) {
  const dpi = 300, res = 25.4 / dpi;
  const b = G.bounds(piece);
  const W = Math.ceil((b[2] - b[0]) / res), H = Math.ceil((b[3] - b[1]) / res);
  const rgb = new Uint8Array(W * H * 3).fill(255);
  const has = new Uint8Array(W * H);
  for (const it of items) {
    const r = rasterBox(it.g, b[0], b[1], res, W, H); if (!r) continue;
    const c = it.rgb.map((v) => Math.round(v * 255)), ra = it.anh && it.anh.ras;
    if (ra) { // ảnh thật: lấy từng điểm ảnh đã vẽ sẵn (RGBA nhân alpha), đặt lên nền trắng
      const ox = ra.box[0] + (it.anh.ox || 0), oy = ra.box[1] + (it.anh.oy || 0);
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { if (!r.m[y * r.w + x]) continue;
        const p = (r.y0 + y) * W + r.x0 + x, sx = Math.floor((b[0] + (r.x0 + x + 0.5) * res - ox) * ra.res), sy = Math.floor((b[1] + (r.y0 + y + 0.5) * res - oy) * ra.res);
        if (sx < 0 || sy < 0 || sx >= ra.W || sy >= ra.H) continue;
        const o = sy * ra.st + sx * 4, a = ra.px[o + 3]; if (a < 8) continue;
        rgb[p * 3] = Math.min(255, ra.px[o] + 255 - a); rgb[p * 3 + 1] = Math.min(255, ra.px[o + 1] + 255 - a); rgb[p * 3 + 2] = Math.min(255, ra.px[o + 2] + 255 - a); has[p] = 1; }
      continue;
    }
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.m[y * r.w + x]) { const p = (r.y0 + y) * W + r.x0 + x; rgb[p * 3] = c[0]; rgb[p * 3 + 1] = c[1]; rgb[p * 3 + 2] = c[2]; has[p] = 1; }
  }
  const inMask = vungIn ? G.rasterize(vungIn, b[0], b[1], res, W, H) : has;
  const trMask = vungTrang ? G.rasterize(vungTrang, b[0], b[1], res, W, H) : new Uint8Array(W * H);
  const lnMask = lines.length ? G.rasterize(G.union(...lines.map((l) => l.g)), b[0], b[1], res, W, H) : null;
  const px = new Uint8Array(W * H * 5);
  const cache = new Map();
  for (let p = 0; p < W * H; p++) {
    const o = p * 5;
    if (lnMask && lnMask[p]) { px[o + 3] = 255; px[o + 4] = 255; continue; }
    if (inMask[p]) {
      const key = (rgb[p * 3] << 16) | (rgb[p * 3 + 1] << 8) | rgb[p * 3 + 2];
      let c = cache.get(key); if (!c) { c = rgb2cmyk(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]); cache.set(key, c); }
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = c[3];
    }
    px[o + 4] = trMask[p] ? 0 : 255;
  }
  return { bytes: tiff(W, H, px), W, H, rgb, inMask, lnMask };
}

// File in viền đen định vị (đi kèm mỗi file in màu): cùng khung ảnh với file màu để trùng gốc toạ độ khi in,
// nét K100 chạy sát mép trong đường cắt (cả lỗ/lòng trong), bề rộng w mm, KHÔNG lót trắng.
// Cách dùng: in viền lên bàn/tấm lót -> đặt phôi mica đã cắt khớp viền -> in file màu cùng gốc.
export function vienTif(piece, w = 0.5) {
  const dpi = 300, res = 25.4 / dpi;
  const b = G.bounds(piece);
  const W = Math.ceil((b[2] - b[0]) / res), H = Math.ceil((b[3] - b[1]) / res);
  const m = G.rasterize(G.diff(piece, G.offset(piece, -w, "miter")), b[0], b[1], res, W, H);
  const px = new Uint8Array(W * H * 5);
  for (let p = 0; p < W * H; p++) { if (m[p]) px[p * 5 + 3] = 255; px[p * 5 + 4] = 255; }
  return { bytes: tiff(W, H, px), W, H, mask: m };
}
export function vienPreview(r, maxW = 900) {
  const f = Math.max(1, Math.ceil(r.W / maxW)), w = Math.floor(r.W / f), h = Math.floor(r.H / f);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // lấy cả ô f×f để nét mảnh không mất khi thu nhỏ
    let on = 0; for (let dy = 0; dy < f && !on; dy++) for (let dx = 0; dx < f; dx++) if (r.mask[(y * f + dy) * r.W + x * f + dx]) { on = 1; break; }
    if (on) out[(y * w + x) * 4 + 3] = 255;
  }
  return { w, h, rgba: out };
}

// Ảnh xem trước file in (RGBA thu nhỏ): màu in đúng vùng in, nét định vị đen, ngoài vùng in trong suốt.
export function printPreview(r, maxW = 900) {
  const f = Math.max(1, Math.ceil(r.W / maxW)), w = Math.floor(r.W / f), h = Math.floor(r.H / f);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y * f + (f >> 1)) * r.W + x * f + (f >> 1), o = (y * w + x) * 4;
    if (r.lnMask && r.lnMask[p]) { out[o + 3] = 255; continue; }
    if (r.inMask[p]) { out[o] = r.rgb[p * 3]; out[o + 1] = r.rgb[p * 3 + 1]; out[o + 2] = r.rgb[p * 3 + 2]; out[o + 3] = 255; }
  }
  return { w, h, rgba: out };
}
