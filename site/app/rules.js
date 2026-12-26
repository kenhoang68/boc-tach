// Phân tích thiết kế thành chi tiết + dựng file sản xuất theo quy tắc xưởng An Tâm Decor.
import * as G from "./geom.js";
import { xep, xepCat } from "./xep.js";
import * as O from "./out.js";
import * as N from "./nguon.js";
import { tenHinh } from "./nhansi.js";

export const DEFAULT_KHO = [
  { ten: "Mica đen", hex: "#000000" }, { ten: "Mica đỏ", hex: "#e8101c" }, { ten: "Mica vàng", hex: "#ffe600" },
  { ten: "Mica xanh lá", hex: "#4caf3c" }, { ten: "Mica trắng sữa", hex: "#ffffff" },
];
export const DEFAULT_SET = {
  gapLaser: 1, xepKieu: "cach", khoIn: 600, kheIn: 10, gapCNC: 2, daoCNC: 2, sheetW: 600, loCachMep: 10, loRe: 3, loTrung: 10, khongKhoan: false,
  loiTo: 1000, nhoCanh: 15, nhoDT: 150, dau: 1, vienLED: 20, saiSoMau: 60, gopSat: 0.5, thuMau: 0.2, thuTrang: 0.4, netDinhVi: 0.5, vienDen: 0.5,
};
// Mẫu rãnh dây nguồn LED mặc định (từ file "mica trang sua .dxf" của xưởng): toạ độ mm tính từ tâm đế, Y hướng xuống.
// Chữ U ngược 72×138 (lòng rãnh 5mm) + khe 40×6, đặt giữa đế.
export const DEFAULT_RANH = [{ ten: "Rãnh chuẩn", w: 72, h: 138, rings: [
  [[20, -51.927], [-20, -51.927], [-20, -57.927], [20, -57.927]],
  [[31, 69], [31, -64], [-31, -64], [-31, 69], [-36, 69], [-36, -69], [36, -69], [36, 69]],
] }];
export const LOAI = { re: "Giá rẻ", trung_alu: "Trung ALU", trung_inox: "Trung INOX", led: "Đèn LED", vay: "Biển vẫy cầm tay" };
// màu hiển thị của tấm vật liệu (ảnh thành phẩm, ảnh phôi) — chỉ để nhìn, file DXF vẫn là đường cắt
const MAU_VL = [
  [/trắng sữa 2/, "#f6f6f0"], [/trắng sữa/, "#efefe8"], [/trong 5/, "#a8d8ea"], [/trong/, "#cdeaf3"], [/cháo 5/, "#f0dda6"], [/cháo/, "#faeec8"],
  [/gương vàng|vàng gương|vàng xước|xước vàng/, "#dcbd66"], [/đồng/, "#b9814f"], [/hồng tím|tím/, "#a8679f"], [/hồng/, "#e889b0"],
  [/xanh dương|xanh biển|xanh ngọc/, "#2f6fc4"], [/xanh/, "#4caf3c"], [/vân gỗ|gỗ/, "#a0703f"], [/nâu/, "#5b3d2b"],
  [/đỏ mận|mận|đỏ đô/, "#7d1f2f"], [/đỏ/, "#e2252b"], [/vàng cam|cam/, "#f28c1e"], [/ghi đậm|ghi sẫm|xám đậm/, "#55595f"],
  [/ghi|xám/, "#9a9ea4"], [/bạc/, "#c4c5cb"], [/đen/, "#262626"], [/vàng/, "#ffe100"], [/trắng/, "#f4f4f4"],
];
export const mauVL = (m) => { const s = String(m || "").toLowerCase(); for (const [re, c] of MAU_VL) if (re.test(s)) return c; return "#ffffff"; };

export const NEN_MAT = ["Alu vàng gương 3mm", "Alu xước bạc 3mm", "Alu vàng xước 3mm", "Alu trắng sữa 3mm", "INOX304 gương vàng 1mm", "INOX304 xước bạc 1mm", "INOX304 xước vàng 1mm", "INOX304 xước đen 1mm", "INOX304 gương đồng 1mm"];

const hex2 = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const toHex = (c) => "#" + c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");
function metalOf(rgb) { // ánh kim gần vàng hay bạc
  const [r, g, b] = rgb.map((v) => v * 255); const sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (sat < 40) return lum([r, g, b]) < 80 ? "den" : "bac";
  if (r > g && g > b && r - b > 60) return "vang";
  return null;
}
// tên tấm vật liệu trong Kho (app Quản lý) → tên dùng trong app: bỏ mã hàng (EV2032…), thêm độ dày mặc định nếu thiếu
export function tenTam(ten, loai) {
  let t = String(ten || "").replace(/\s+/g, " ").trim();
  if (!t || t.includes("+")) return ""; // "Mica trong 3mm + 5mm" là bộ đệm ghép, không phải 1 tấm
  t = t.replace(/\b(?!INOX)[A-Z]{1,4}-?\d{3,6}\b/g, "").replace(/\s+/g, " ").trim();
  t = t.replace(/(\d)\s*(?:mm|ly|li)\b/gi, "$1mm").replace(/(\d),(\d)mm/, "$1.$2mm");
  if (/^inox/i.test(t)) t = t.replace(/^inox\s*(304|201|430)?/i, (x, so) => "INOX" + (so || "304"));
  else if (/^alu/i.test(t)) t = "Alu" + t.slice(3);
  else if (/^mica/i.test(t)) t = "Mica" + t.slice(4);
  else return "";
  if (!/\d(\.\d)?mm/.test(t)) t += t.startsWith("INOX") ? " 1mm" : t.startsWith("Alu") ? " 3mm" : loai === "led" || loai === "re" ? " 2mm" : " 3mm";
  return t;
}
// khoTam: danh sách tên tấm (mica/alu/inox) lấy từ Kho của app Quản lý — thêm đủ vào danh sách chọn
export function matList(kho, loai, khoTam = []) {
  const mica = kho.map((k) => `${k.ten} ${loai === "led" || loai === "re" ? "2mm" : "3mm"}`);
  const ds = ["Mica đen 2mm", "Mica đen 3mm", ...mica, "Mica trắng 2mm + in UV", "Mica trắng 3mm + in UV", "Mica trắng sữa 2mm + in UV", "Mica trắng sữa 3mm + in UV", "Alu trắng sữa 3mm + in UV", ...NEN_MAT, ...khoTam.map((t) => tenTam(t, loai)).filter(Boolean)];
  const da = new Set(); return ds.filter((x) => { const k = x.toLowerCase(); if (da.has(k)) return false; da.add(k); return true; });
}
// ---- khảm màu: chi tiết 2 màu (vd lá cờ đỏ + sao vàng) → cắt màu chính thủng chỗ màu phụ, màu phụ cắt riêng ghép vào ----
// vật liệu ghi dạng "Mica đỏ 3mm ⊕ khảm Mica vàng 3mm"
export const KHAM = " ⊕ khảm ";
export const tachKham = (m) => { const i = String(m || "").indexOf(KHAM); return i < 0 ? null : [m.slice(0, i), m.slice(i + KHAM.length)]; };
const hexR = (rgb) => toHex(rgb.map((v) => Math.round(v * 12) / 12));
// phần nhìn thấy của từng mảng (mảng vẽ sau che mảng vẽ trước), gom theo màu
function vungMau(e) {
  const ps = e.parts.filter((p) => !p.anh), out = new Map();
  ps.forEach((p, i) => { const sau = ps.slice(i + 1).filter((q) => hexR(q.rgb) !== hexR(p.rgb)); const g = sau.length ? G.diff(p.g, G.union(...sau.map((q) => q.g))) : p.g;
    const k = hexR(p.rgb), o = out.get(k) || { hex: k, rgb: p.rgb, g: [], parts: [] }; o.g = G.union(o.g, g); o.parts.push(p); out.set(k, o); });
  for (const o of out.values()) o.a = G.area(o.g);
  return [...out.values()].sort((a, b) => b.a - a.a);
}
// màu phụ nằm trong chi tiết (đủ lớn để cắt khảm): [{hex, a}] — rỗng nếu chi tiết 1 màu / ảnh / quá nhiều màu
export function mauPhu(e) {
  if (!e.parts || e.kind === "anh" || e.kind === "screw" || e.kind === "panel" || e.parts.length < 2) return [];
  const nMau = new Set(e.parts.filter((p) => !p.anh).map((p) => hexR(p.rgb))).size; if (nMau < 2 || nMau > 3) return [];
  const vs = vungMau(e); if (vs.length < 2 || vs.length > 3) return [];
  return vs.slice(1).filter((v) => v.a >= 4 && v.a <= 0.6 * e.a).map((v) => ({ hex: v.hex, a: Math.round(v.a), g: v.g, parts: v.parts }));
}
// gợi ý vật liệu khảm: màu chính + màu phụ lấy từ kho mica (màu phụ không có trong kho → mica trắng in UV)
export function khamGoiY(hexChinh, hexPhu, kho, S, loai) {
  const day = loai === "led" || loai === "re" ? "2mm" : "3mm", rgb = (h) => hex2(h).map((v) => v / 255);
  const a = khoMatch(rgb(hexChinh), kho, S), b = khoMatch(rgb(hexPhu), kho, S);
  if (!a) return null;
  return `${a} ${day}${KHAM}${b && b !== a ? `${b} ${day}` : `Mica trắng ${day} + in UV`}`;
}
export const nenList = (khoTam = []) => { const da = new Set(NEN_MAT.map((x) => x.toLowerCase())); return [...NEN_MAT, ...khoTam.map((t) => tenTam(t)).filter((t) => t && /^(Alu|INOX)/.test(t) && !da.has(t.toLowerCase()) && da.add(t.toLowerCase()))]; };
export const nhomOf = (m) => (m.startsWith("INOX") ? "03_LASER_INOX" : m.startsWith("Alu") ? "02_CNC_ALU" : "01_LASER_MICA");

// ================= PHÂN TÍCH =================
export function analyze(cap, S = DEFAULT_SET, sampler = null) { return analyzeFull(cap, S, sampler).A; }
// ---- 1 biển ghép từ nhiều tấm rời, không có khung chung (tấm bạc trên + tấm vàng giữa + tấm bạc dưới) ----
// Dựa vào: các tấm sát nhau, thẳng mép hai đầu, và kích thước sale ghi trong file (35cm × 25cm) khớp với cả cụm.
export const kichGhi = (runs) => [...new Set(runs.map((r) => /(\d+(?:[.,]\d+)?)\s*(cm|mm)\s*$/i.exec(r.text.trim())).filter(Boolean).map((m) => Math.round(parseFloat(m[1].replace(",", ".")) * (/cm/i.test(m[2]) ? 10 : 1))))];
export const khopKich = (w, h, D) => { const co = (v) => D.some((d) => Math.abs(d - v) <= Math.max(4, 0.025 * d)); return co(w) && co(h); };
const hopB = (...bs) => [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])), Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))];
const keNhau = (a, b) => { // 2 khung kề nhau: khe hở, có thẳng mép 2 đầu không, phần kề chiếm bao nhiêu
  const kx = Math.max(a[0], b[0]) - Math.min(a[2], b[2]), ky = Math.max(a[1], b[1]) - Math.min(a[3], b[3]), doc = ky >= kx, i = doc ? 0 : 1; // doc = chồng lên nhau theo chiều đứng
  return { khe: Math.max(kx, ky), thang: Math.abs(a[i] - b[i]) <= 2 && Math.abs(a[i + 2] - b[i + 2]) <= 2, ke: -Math.min(kx, ky) / Math.min(a[i + 2] - a[i], b[i + 2] - b[i]), i: 1 - i };
};
function gopManh(tops, cands, D, che, coChiTiet) {
  let cum = tops.map((t) => ({ b: t.b, ps: [t] })); const wh = (b) => [b[2] - b[0], b[3] - b[1]], khop = (b) => D.length > 0 && khopKich(...wh(b), D);
  const nhap = (dk) => { for (let i = 0; i < cum.length; i++) for (let j = i + 1; j < cum.length; j++) if (dk(cum[i], cum[j])) { cum[i] = { b: hopB(cum[i].b, cum[j].b), ps: [...cum[i].ps, ...cum[j].ps] }; cum.splice(j, 1); i = -1; break; } };
  if (che === "tach") return cum;
  if (che === "mot") { const co = cum.filter((c) => c.ps.some(coChiTiet)), k = co.length ? [...co] : cum.slice(0, 1); for (const c of cum) if (!k.includes(c) && k.some((o) => { const n = keNhau(o.b, c.b); return n.thang && n.khe <= 60; })) k.push(c); cum = [{ b: hopB(...k.map((c) => c.b)), ps: k.flatMap((c) => c.ps) }]; }
  else {
    const goc = [...cum]; // cả cụm đứng gần nhau khớp đúng kích thước sale ghi → chắc chắn 1 biển
    nhap((a, b) => { const k = keNhau(a.b, b.b); return k.khe <= 15 && k.ke > 0.5; });
    cum = cum.flatMap((c) => (c.ps.length > 1 && khop(c.b) && c.ps.some(coChiTiet) ? [c] : goc.filter((g) => c.ps.includes(g.ps[0]))));
    nhap((a, b) => { const k = keNhau(a.b, b.b), u = hopB(a.b, b.b); if (khop(a.b) || khop(b.b)) return false; // tự nó đã đúng khổ sale ghi → là 1 biển riêng
      return k.khe <= 2 && k.thang && k.ke > 0.5 && (khop(u) || !D.length || ![a, b].some((c) => c.ps.length === 1 && !coChiTiet(c.ps[0])) || k.khe <= 0.5) && [...a.ps, ...b.ps].some(coChiTiet); });
  }
  // tấm chồng mép lên cụm và chìa hẳn ra ngoài (thẳng mép 2 đầu) cũng là 1 phần của biển
  for (const c of cum) for (let them = true; them;) { them = false;
    for (const p of cands) { if (c.ps.includes(p) || khop(c.b)) continue; const k = keNhau(c.b, p.b), dai = p.b[k.i + 2] - p.b[k.i], u = hopB(c.b, p.b), ra = u[k.i + 2] - u[k.i] - (c.b[k.i + 2] - c.b[k.i]);
      if (k.thang && k.khe <= 0.5 && ra >= 5 && ra > 0.5 * dai && (!D.length || u[k.i + 2] - u[k.i] <= Math.max(...D) * 1.03) && !cum.some((o) => o !== c && keNhau(o.b, p.b).khe < 0)) { c.ps.push(p); c.b = u; them = true; } } }
  return cum;
}
// các tấm của 1 cụm → 1 viền biển kín + cho biết tấm nào là tấm chính, tấm nào là tấm nền phụ
function vienCum(c, thuTu) {
  if (c.ps.length < 2) return c.ps[0];
  const ps = [...c.ps].sort((p, q) => thuTu(p) - thuTu(q)), chinh = [...ps].sort((p, q) => q.a - p.a)[0]; let g = null;
  for (const d of [0.15, 1.1, 8]) { const x = G.offset(G.offset(G.union(...ps.map((p) => p.g)), d, "miter"), -d, "miter"); if (G.polys(x).length === 1) { g = x; break; } }
  g = g ? G.outerOnly(g) : G.rect(...c.b);
  return { g, b: G.bounds(g), a: G.area(g), rgb: chinh.rgb, kind: chinh.kind, src: chinh.src, ghep: { ps, chinh } };
}
// chữ số to đã thành hình (6A, 68): ≥ 2 mảnh cao bằng nhau, thẳng hàng, không phải khối chữ nhật → là ký tự, không phải tấm nền phụ
const laKyTu = (s) => { const ps = G.polys(s.g).map((p) => ({ a: G.area(p.g), b: G.bounds(p.g) })).filter((p) => p.a > 0.03 * s.a), h = s.b[3] - s.b[1];
  return ps.length >= 2 && ps.every((p) => p.b[3] - p.b[1] > 0.85 * h && p.a < 0.88 * (p.b[2] - p.b[0]) * (p.b[3] - p.b[1])); };
export function analyzeFull(cap, S = DEFAULT_SET, sampler = null, { gop = "auto" } = {}) {
  const shapes = [], khungG = new WeakMap();
  for (const s of cap.shapes) {
    if (s.alpha !== undefined && s.alpha < 0.15) continue; // gần như trong suốt (vân xước, ánh sáng mockup…) → không phải vật liệu
    let g;
    if (s.kind === "stroke") { if (s.width < 0.2) continue; g = G.strokeToPoly(s.rings, s.closed, s.width); }
    else g = G.fromRings(s.rings, s.eo);
    // sale hay phóng to vân vật liệu rồi lồng vào khung (clip mask): chỉ lấy phần nằm trong khung
    if (s.clips && s.clips.length) for (const c of s.clips) { let k = khungG.get(c); if (!k) khungG.set(c, (k = G.fromRings(c.rings, c.eo))); if (k.length) g = G.inter(g, k); }
    if (!g.length) continue;
    const a = G.area(g); if (a < 0.02) continue;
    shapes.push({ kind: s.kind, g, rgb: s.rgb || [0.8, 0.8, 0.8], b: G.bounds(g), a, src: s });
  }
  // chữ: gom glyph thành dòng
  const runs = []; let cur = null;
  for (const gl of cap.glyphs) {
    const g = G.fromRings(gl.rings, false);
    const same = cur && Math.abs(gl.size - cur.size) < cur.size * 0.03 && Math.abs(gl.dir[1] - cur.dir[1]) < 1e-3 &&
      (Math.abs(gl.dir[1]) < 1e-3 ? Math.abs(gl.base[1] - cur.base[1]) < cur.size * 0.3 && gl.base[0] - cur.lastX < cur.size * 1.5 && gl.base[0] >= cur.lastX - cur.size * 0.2 : true);
    if (!same) { cur = { size: gl.size, dir: gl.dir, base: gl.base, lastX: gl.base[0], text: "", glyphs: [], rgb: gl.rgb }; runs.push(cur); }
    cur.text += gl.ch; cur.lastX = gl.base[0];
    if (g.length) cur.glyphs.push({ g, rgb: gl.rgb, ch: gl.ch }); (cur.gls ||= []).push(gl);
  }
  // font hỏng: chỉ tin khi cả cụm đều đọc ra số; còn 1 chữ lạ thì coi như chưa đọc được
  for (const r of runs) if (r.gls.some((g) => g.doan && g.ch === "\uFFFD")) r.text = r.gls.map((g) => (g.doan ? "\uFFFD" : g.ch)).join("");
  for (const r of runs) { r.g = G.union(...r.glyphs.map((x) => x.g)); r.b = G.bounds(r.g); }
  const dimRuns = runs.filter((r) => /\d+([.,]\d+)?\s*(cm|mm)\s*$/i.test(r.text.trim()));
  const inside = (b, B) => b[0] >= B[0] - 0.5 && b[1] >= B[1] - 0.5 && b[2] <= B[2] + 0.5 && b[3] <= B[3] + 0.5;
  // viền biển: hình lớn nhất không chứa chữ ghi kích thước
  const cands = shapes.filter((s) => s.a > 2000 && s.kind !== "stroke" && !dimRuns.some((r) => inside(r.b, s.b)));
  cands.sort((p, q) => q.a - p.a);
  if (!cands.length) throw new Error("Không tìm thấy viền biển trong file (nếu là biển vẫy/ảnh cắt theo hình, chọn loại “Biển vẫy cầm tay”)");
  const runsOk = runs.filter((r) => !dimRuns.includes(r) && r.glyphs.length);
  // nhiều biển trong 1 file: mỗi khung lớn không nằm trong khung khác và có chi tiết bên trong là 1 biển
  const inB = (b, B) => b[0] >= B[0] - 0.5 && b[1] >= B[1] - 0.5 && b[2] <= B[2] + 0.5 && b[3] <= B[3] + 0.5;
  const cham = (b, B) => b[0] < B[2] && B[0] < b[2] && b[1] < B[3] && B[1] < b[3];
  const tops = []; // từ lớn đến nhỏ, bỏ khung chạm/chồng lên biển đã nhận (tấm nền phụ tràn mép, bản sao clip)
  for (const c of cands) if (!tops.some((t) => cham(c.b, t.b))) tops.push(c);
  const D = kichGhi(dimRuns), coCT = new Map(), coChiTiet = (t) => { if (!coCT.has(t)) coCT.set(t, buildElements(t.g, shapes, runsOk, cap, S).els.some((e) => e.kind !== "screw")); return coCT.get(t); };
  const cum = tops.length ? gopManh(tops, cands, D, gop, coChiTiet) : [], thuTu = (s) => shapes.indexOf(s);
  if (sampler) { for (const t of cum.length ? cum : [cands[0]]) sampler(t.b); for (const sh of shapes) if (sh.kind === "shade" && sh.src.rgb) sh.rgb = sh.src.rgb; }
  const store = { shapes, runs: runsOk, cands: cands.slice(0, 6), plateIdx: 0, kich: D, nCum: cum.length, coGhep: false };
  const signs = [];
  for (const c of cum) {
    const t = vienCum(c, thuTu), A = buildElements(t.g, shapes, runsOk, cap, S, t.ghep); A.plateRgb = toHex(t.rgb); A.platePhang = t.kind === "fill";
    if (!A.els.some((e) => e.kind !== "screw")) continue; // khung trơn (ô màu, khung ghi chú) không phải biển
    signs.push({ A, plateRgb: toHex(t.rgb), cands: [...(t.ghep ? [t] : []), ...cands.filter((c) => inB(c.b, t.b))].slice(0, 6), plateIdx: 0, qty: 1, on: true, ghep: t.ghep ? t.ghep.ps.length : 0 });
    if (t.ghep) store.coGhep = true;
  }
  if (signs.length === 1 && signs[0].ghep) return { A: signs[0].A, store: { ...store, cands: signs[0].cands }, plateRgb: signs[0].plateRgb, signs };
  if (signs.length < 2) { // 1 biển: giữ đúng cách cũ (khung lớn nhất)
    const A = buildElements(cands[0].g, shapes, runsOk, cap, S); A.plateRgb = toHex(cands[0].rgb); A.platePhang = cands[0].kind === "fill";
    return { A, store, plateRgb: toHex(cands[0].rgb), signs: [{ A, plateRgb: toHex(cands[0].rgb), cands: store.cands, plateIdx: 0, qty: 1, on: true }] };
  }
  // thứ tự: artboard/hàng trên xuống, trái sang phải
  signs.sort((p, q) => { const a = p.A.PB, b = q.A.PB; return a[1] < b[3] && b[1] < a[3] ? a[0] - b[0] : a[1] - b[1]; });
  const ds = gopTrung(signs);
  return { A: ds[0].A, store: { ...store, cands: ds[0].cands }, plateRgb: ds[0].plateRgb, signs: ds };
}
// biển giống hệt nhau (cùng khổ, cùng chi tiết ở cùng chỗ) -> gộp 1, tăng số lượng
export function sigOf(A) {
  const [x0, y0] = A.PB;
  return { w: A.PB[2] - x0, h: A.PB[3] - y0, els: A.els.map((e) => ({ n: e.name, a: e.a, x: e.b[0] - x0, y: e.b[1] - y0 })).sort((p, q) => p.y - q.y || p.x - q.x) };
}
export function giongNhau(A, B) {
  const a = sigOf(A), b = sigOf(B);
  if (Math.abs(a.w - b.w) > 1 || Math.abs(a.h - b.h) > 1 || a.els.length !== b.els.length) return false;
  return a.els.every((e, i) => { const f = b.els[i]; return e.n === f.n && Math.abs(e.a - f.a) <= Math.max(2, 0.03 * e.a) && Math.abs(e.x - f.x) <= 1 && Math.abs(e.y - f.y) <= 1; });
}
export function gopTrung(signs) {
  const out = [];
  for (const s of signs) { const d = out.find((o) => giongNhau(o.A, s.A)); if (d) d.qty += s.qty; else out.push(s); }
  return out;
}

export function buildElements(plate, shapes, runs, cap, S = DEFAULT_SET, ghep = null) {
  const PB = G.bounds(plate), PA = G.area(plate);
  const near = (b) => { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; return cx > PB[0] - 1 && cx < PB[2] + 1 && cy > PB[1] - 1 && cy < PB[3] + 1; };
  const PW = PB[2] - PB[0], PH = PB[3] - PB[1];
  let pool = shapes.filter((s) => near(s.b) && !(s.a > 0.95 * PA) && s.b[2] - s.b[0] < 1.15 * PW && s.b[3] - s.b[1] < 1.15 * PH); // bỏ nền artboard, khung ghi kích thước
  // vân xước (nét mảnh dài, nhiều) -> bỏ
  const thin = pool.filter((s) => { const w = s.b[2] - s.b[0], h = s.b[3] - s.b[1]; return Math.min(w, h) < 1.6 && Math.max(w, h) > 8 && (lum(s.rgb.map((v) => v * 255)) > 200 || s.kind === "stroke"); });
  if (thin.length >= 30) { const set = new Set(thin); pool = pool.filter((s) => !set.has(s)); }
  // ốc trang trí ở 4 góc
  const corners = [[PB[0], PB[1]], [PB[2], PB[1]], [PB[0], PB[3]], [PB[2], PB[3]]];
  const isScrew = (b) => b[2] - b[0] < 22 && b[3] - b[1] < 22 && corners.some(([x, y]) => Math.hypot((b[0] + b[2]) / 2 - x, (b[1] + b[3]) / 2 - y) < 30);
  const screws = pool.filter((s) => isScrew(s.b)); { const set = new Set(screws); pool = pool.filter((s) => !set.has(s)); }
  const panels = [];
  if (ghep) { // biển ghép nhiều tấm: tấm cùng màu tấm chính là nền chính, khác màu là tấm nền phụ (trừ phần bị tấm vẽ sau đè lên)
    const { ps, chinh } = ghep, trung = (s, p) => Math.abs(p.a - s.a) < 0.05 * p.a && p.b.every((v, i) => Math.abs(v - s.b[i]) < 1.5);
    pool = pool.filter((s) => s.kind === "stroke" || !ps.some((p) => trung(s, p)));
    ps.forEach((p, i) => { if (p === chinh || p.rgb.every((v, k) => Math.abs(v - chinh.rgb[k]) < 0.16)) return;
      const sau = ps.slice(i + 1), g = sau.length ? G.diff(p.g, G.union(...sau.map((q) => q.g))) : p.g, a = G.area(g); if (a > 50) panels.push({ ...p, g, a, b: G.bounds(g) }); });
  }
  // tấm nền phụ (>15% mặt biển)
  const panelShapes = pool.filter((s) => s.a >= 0.15 * PA && s.kind !== "stroke" && !laKyTu(s));
  for (const s of panelShapes.sort((p, q) => (p.kind === "shade" ? -1 : 1))) {
    if (panels.some((p) => Math.abs(p.a - s.a) < 0.03 * s.a && Math.abs(p.b[0] - s.b[0]) < 1.5 && Math.abs(p.b[1] - s.b[1]) < 1.5)) continue;
    panels.push(s);
  }
  { const set = new Set(panelShapes); pool = pool.filter((s) => !set.has(s)); }
  // bỏ hình trùng chính khung tấm nền phụ (bản sao clip)
  pool = pool.filter((s) => !panels.some((p) => Math.abs(p.a - s.a) < 0.05 * p.a && Math.abs(p.b[0] - s.b[0]) < 2));
  // nét kẻ mảnh chạy đúng mép biển / mép tấm nền phụ chỉ là nét vẽ mockup → bỏ (không thì dính vào chi tiết gần đó, cắt ra khung mảnh)
  { const mep = [{ g: plate, b: PB }, ...panels];
    pool = pool.filter((s) => !(s.kind === "stroke" && s.src.width <= 0.6 && mep.some((p) => s.b.every((v, i) => Math.abs(v - p.b[i]) < 1) && G.area(G.diff(s.g, G.diff(G.offset(p.g, 0.8, "miter"), G.offset(p.g, -0.8, "miter")))) < 0.05 * s.a))); }
  // gom hình rời thành chi tiết: raster 0.25mm, nới 0.5mm, gán nhãn vùng liền
  const res = 0.25, W = Math.ceil((PB[2] - PB[0] + 4) / res), H = Math.ceil((PB[3] - PB[1] + 4) / res), ox = PB[0] - 2, oy = PB[1] - 2;
  const grid = new Uint8Array(W * H);
  const rboxes = pool.map((s) => { // raster từng hình (chỉ trong khung của nó)
    const b = s.b;
    const x0 = Math.max(0, Math.floor((b[0] - ox) / res)), y0 = Math.max(0, Math.floor((b[1] - oy) / res));
    const w = Math.min(W - x0, Math.ceil((b[2] - b[0]) / res) + 2), h = Math.min(H - y0, Math.ceil((b[3] - b[1]) / res) + 2);
    if (w <= 0 || h <= 0) return null;
    const m = G.rasterize(s.g, ox + x0 * res, oy + y0 * res, res, w, h);
    let seed = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { grid[(y0 + y) * W + x0 + x] = 1; if (seed < 0) seed = (y0 + y) * W + x0 + x; }
    if (seed < 0) { seed = (y0 + (h >> 1)) * W + x0 + (w >> 1); grid[seed] = 1; } // hình quá mảnh: lấy điểm giữa
    return seed;
  });
  { // nới 0,5mm (2 px) để mảnh sát nhau dính vùng
    const r = Math.round(0.5 / res);
    for (let pass = 0; pass < 2; pass++) { // ngang rồi dọc
      const src = grid.slice();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (src[i]) continue;
        for (let d = 1; d <= r; d++) { if (pass === 0 ? (x - d >= 0 && src[i - d]) || (x + d < W && src[i + d]) : (y - d >= 0 && src[i - d * W]) || (y + d < H && src[i + d * W])) { grid[i] = 1; break; } } }
    }
  }
  const lab = new Int32Array(W * H); let nl = 0; const st = [];
  for (let i = 0; i < W * H; i++) if (grid[i] && !lab[i]) {
    nl++; lab[i] = nl; st.push(i);
    while (st.length) { const p = st.pop(), x = p % W, y = (p - x) / W;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && grid[q] && !lab[q]) { lab[q] = nl; st.push(q); } }
  }
  const groups = new Map();
  pool.forEach((s, i) => { const sd = rboxes[i]; if (sd == null || sd < 0) return; const L = lab[sd]; if (!groups.has(L)) groups.set(L, []); groups.get(L).push(s); });

  const els = [];
  const fillSmallHoles = (g, lim) => G.union(...G.polys(g).map((p) => [p.outer, ...p.holes.filter((h) => Math.abs(G.area([h])) >= lim)]));
  const mk = (kind, name, parts) => {
    let g = G.union(...parts.map((p) => p.g));
    if (kind === "art" && parts.length > 1) g = G.offset(G.offset(g, 0.4, "round"), -0.4, "round"); // hình ghép nhiều mảng: đóng khe li ti giữa các mảng
    g = fillSmallHoles(g, kind === "art" ? 15 : 1);
    const a = G.area(g); if (a < 0.5) return;
    // màu chủ đạo theo diện tích
    const acc = new Map();
    for (const p of parts) { const k = toHex(p.rgb.map((v) => Math.round(v * 12) / 12)); acc.set(k, (acc.get(k) || 0) + p.a); }
    const sorted = [...acc.entries()].sort((x, y) => y[1] - x[1]);
    const tot = sorted.reduce((s, x) => s + x[1], 0);
    const multi = sorted.filter((x) => x[1] > 0.08 * tot).length >= 3;
    const dom = parts.reduce((best, p) => (toHex(p.rgb.map((v) => Math.round(v * 12) / 12)) === sorted[0][0] ? p.rgb : best), parts[0].rgb);
    els.push({ id: els.length + 1, kind, name, g, a, b: G.bounds(g), parts, rgb: dom, multi, metal: parts.some((p) => p.kind === "shade") ? metalOf(dom) : null });
  };
  panels.forEach((p, i) => mk("panel", `Tấm nền phụ ${i + 1}`, [p]));
  let chuLa = 0; // chữ không đọc được tên
  for (const r of runs) { if (!near(r.b)) continue; mk("text", r.text.replace(/\uFFFD+/g, "").trim() ? r.text.replace(/\uFFFD/g, "?").trim() : `Chữ ${++chuLa}`, r.glyphs.map((x) => ({ g: x.g, rgb: x.rgb, a: G.area(x.g), kind: "fill", ch: x.ch }))); }
  let hi = 0;
  for (const [L, parts] of [...groups.entries()]) { const a = parts.reduce((t, p) => t + p.a, 0); if (a < 4) groups.delete(L); } // mảnh vụn (vân xước, nét lẻ) -> bỏ
  for (const [, parts] of [...groups.entries()].sort((a, b) => G.bounds(a[1][0].g)[1] - G.bounds(b[1][0].g)[1])) mk("art", `Hình ${++hi}`, parts);
  if (screws.length) mk("screw", "Ốc trang trí (bỏ)", screws);
  // ảnh thật (chibi, logo dạng ảnh…) nằm trên biển: thành 1 chi tiết in UV; ảnh hiệu ứng mockup đã bị bỏ từ lúc đọc file
  let ai = 0;
  for (const x of (cap && cap.anhThat) || []) {
    const b = G.bounds(x.g); if (!near(b)) continue;
    const g = G.inter(x.g, plate), a = G.area(g); if (a < 4) continue;
    mk("anh", `Ảnh ${++ai}`, [{ g, rgb: x.rgb, a, kind: "anh", anh: { idx: x.idx, box: [Math.max(x.box[0], PB[0] - 1), Math.max(x.box[1], PB[1] - 1), Math.min(x.box[2], PB[2] + 1), Math.min(x.box[3], PB[3] + 1)] } }]);
  }
  // hình quen thuộc: gọi đúng tên cho thợ dễ tìm (Tim 1, Ốc tròn 2…)
  { const dem = {}; for (const e of els) if (e.kind === "art" && !e.multi) { const kim = e.parts.reduce((s, p) => s + (p.kind === "shade" ? p.a : 0), 0) > 0.6 * e.a, w = e.b[2] - e.b[0], h = e.b[3] - e.b[1], day = e.a / (w * h);
    const t = kim && w > 4 && w < 16 && w / h > 0.8 && w / h < 1.25 && day > 0.7 && day < 0.83 ? "Ốc vít" : tenHinh(e.g); if (t) e.name = `${t} ${(dem[t] = (dem[t] || 0) + 1)}`; } }
  // chữ là số nhà
  for (const e of els) e.isNumber = e.kind === "text" && /^\d{1,4}[A-Za-z]?(\/\d+)?$/.test(e.name.replace(/\s+/g, ""));
  // nằm trên tấm nền phụ nào
  for (const e of els) {
    e.parent = "nen";
    if (e.kind === "panel" || e.kind === "screw") continue;
    for (const p of els.filter((x) => x.kind === "panel")) if (G.area(G.inter(e.g, p.g)) > 0.8 * e.a) e.parent = p.id;
  }
  // nằm trong lòng khung của chi tiết khác
  for (const e of els) {
    e.inFrame = false;
    if (e.kind === "panel" || e.kind === "screw") continue;
    for (const f of els) if (f !== e && f.kind !== "panel" && f.kind !== "screw" && f.a < 0.15 * PA) {
      const hull = G.outerOnly(f.g); if (G.area(G.inter(e.g, hull)) > 0.95 * e.a && G.area(G.inter(e.g, f.g)) < 0.05 * e.a) e.inFrame = true;
    }
  }
  return { plate, PB, PA, els, images: cap ? cap.images : [] };
}

// ================= MẶC ĐỊNH THEO LOẠI BIỂN =================
export function khoMatch(rgb, kho, S) {
  const c = rgb.map((v) => v * 255); let best = null;
  for (const k of kho) { const d = dist(c, hex2(k.hex)); if (!best || d < best.d) best = { d, k }; }
  return best && best.d <= S.saiSoMau ? best.k.ten : null;
}
// Chi tiết chính của biển (đệm dày hơn cho nổi bật): số nhà. Không đọc được số nào (chữ đã chuyển thành hình, biển công ty, biển tên)
// thì đoán: dãy ký tự cao nhất — đánh dấu doan để người bóc tách xác nhận.
const khongDau = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/\s+/g, " ");
export const laCongTy = (s) => /\b(cong ty|cty|tnhh|co phan|doanh nghiep|tap doan|van phong|jsc|ltd|company|corporation|ma so thue|mst)\b/.test(khongDau(s));
const laThongTin = (s) => /dia chi|hotline|\bmst\b|ma so thue|dien thoai|\b(tel|sdt|dt|email|website|address|add)\b|www|@/.test(khongDau(s)) || /\d{8,}/.test(String(s).replace(/[\s.\-]/g, ""));
// Biển công ty: tên công ty + logo là chi tiết chính (anh Ken chốt 25/12/2026). Luôn là đoán → người bóc tách xác nhận.
function chinhCongTy(A, cao) {
  const [W, H] = [A.PB[2] - A.PB[0], A.PB[3] - A.PB[1]], chu = A.els.filter((e) => e.kind === "text" && !laThongTin(e.name)), hMax = Math.max(0, ...chu.map(cao));
  const ten = chu.filter((e) => cao(e) >= 0.85 * hMax || /\b(cong ty|cty|tap doan|doanh nghiep)\b/.test(khongDau(e.name)));
  if (!ten.length) ten.push(...A.els.filter((e) => e.chinh)); // tên đã thành hình: dãy ký tự cao nhất
  const co = (e) => ({ w: e.b[2] - e.b[0], h: e.b[3] - e.b[1] }), trong = (e, b) => { const w = Math.min(e.b[2], b[2]) - Math.max(e.b[0], b[0]), h = Math.min(e.b[3], b[3]) - Math.max(e.b[1], b[1]); return w > 0 && h > 0 && w * h > 0.6 * co(e).w * co(e).h; };
  const sat = (e, b) => { const { w, h } = co(e); return !e.inFrame && w / h < 5 && h / w < 5 && w * h > 0.15 * (b[2] - b[0]) * (b[3] - b[1]) && !(w > 0.6 * W && h > 0.6 * H) && e.b[0] < b[2] && e.b[2] > b[0] && e.b[1] < b[3] && e.b[3] > b[1] && !ten.some((t) => trong(t, e.b)); }; // mảnh rời đặt sát logo
  const con = A.els.filter((e) => e.kind === "art" && !ten.includes(e)), lon = con.filter((e) => { const { w, h } = co(e);
    return !e.inFrame && !/^Ốc/.test(e.name) && Math.min(w, h) >= 0.1 * H && w / h < 5 && h / w < 5 && !(w > 0.6 * W && h > 0.6 * H) && !ten.some((t) => trong(t, e.b)); });
  const dau = lon.sort((p, q) => co(q).w * co(q).h - co(p).w * co(p).h)[0], logo = dau ? [dau] : [];
  for (let k = 0, n = 0; k < 3 && n !== logo.length; k++) { n = logo.length; const b = G.bounds(G.union(...logo.map((e) => e.g))), m = 0.04 * H, bb = [b[0] - m, b[1] - m, b[2] + m, b[3] + m]; // logo nhiều màu = nhiều mảnh
    for (const e of con) if (!logo.includes(e) && !/^Ốc/.test(e.name) && (trong(e, bb) || sat(e, bb))) logo.push(e); }
  for (const e of A.els) { e.chinh = e.doan = false; e.vai = ""; }
  for (const [ds, vai] of [[ten, "Tên"], [logo, "Logo"]]) for (const e of ds) { e.chinh = e.doan = true; e.vai = vai; }
}
export function timChinh(A) {
  const so = A.els.some((e) => e.isNumber), cty = A.els.some((e) => e.kind === "text" && laCongTy(e.name)) || (A.congTy && !so); // đơn ghi biển công ty nhưng tấm này có số nhà → vẫn là biển số nhà
  timSo(A);
  if (cty) chinhCongTy(A, (e) => Math.max(...G.polys(e.g).map((p) => { const b = G.bounds(p.g); return b[3] - b[1]; })));
}
function timSo(A) {
  for (const e of A.els) { e.chinh = !!e.isNumber; e.doan = false; e.vai = ""; }
  if (A.els.some((e) => e.isNumber)) return;
  const H = A.PB[3] - A.PB[1], cum = []; // {h, els}
  const manh = (e) => G.polys(e.g).map((p) => G.bounds(p.g)).map((b) => ({ e, x0: b[0], x1: b[2], y0: b[1], y1: b[3], w: b[2] - b[0], h: b[3] - b[1] }));
  for (const e of A.els) if (e.kind === "text") cum.push({ h: Math.max(...manh(e).map((k) => k.h)), els: [e] });
  // chữ số đã thành hình: ≥ 2 mảnh cao bằng nhau, thẳng hàng, đứng sát nhau (loại tim, ốc, khung, hoa rời)
  const ks = A.els.filter((e) => e.kind === "art" && !e.multi && !/^(Tim|Ốc|Hình tròn)/.test(e.name)).flatMap(manh).filter((k) => k.w / k.h > 0.15 && k.w / k.h < 1.15).sort((p, q) => p.x0 - q.x0);
  for (const k of ks) { const c = cum.find((c) => c.cuoi && Math.abs(c.cuoi.h - k.h) < 0.08 * k.h && Math.abs(c.cuoi.y1 - k.y1) < 0.08 * k.h && k.x0 - c.cuoi.x1 < 0.6 * k.h && k.x0 > c.cuoi.x0 + 0.3 * c.cuoi.w);
    if (c) { c.cuoi = k; c.n++; if (!c.els.includes(k.e)) c.els.push(k.e); } else cum.push({ h: k.h, els: [k.e], n: 1, cuoi: k }); }
  const to = cum.filter((c) => (!c.cuoi || c.n >= 2) && c.h >= 0.08 * H).sort((p, q) => q.h - p.h)[0];
  if (to) for (const e of to.els) e.chinh = e.doan = true;
}
export const demMac = (e) => (e.nhom === "noi" && e.chinh ? "5" : "3");
// tấm nền theo màu sale vẽ: bạc → xước bạc, vàng → gương vàng, đen → xước đen, trắng phẳng → Alu trắng sữa (INOX không có trắng → bạc); màu khác → mặc định của loại biển
export function nenTheoMau(A, loai) {
  const inox = loai === "trung_inox" || loai === "led", BAC = inox ? "INOX304 xước bạc 1mm" : "Alu xước bạc 3mm", VANG = inox ? "INOX304 gương vàng 1mm" : "Alu vàng gương 3mm";
  if (A.plateRgb) {
    const c = hex2(A.plateRgb), k = metalOf(c.map((v) => v / 255));
    if (A.platePhang && Math.min(...c) >= 225) return inox ? BAC : "Alu trắng sữa 3mm";
    if (k === "bac") return BAC; if (k === "vang") return VANG; if (k === "den" && inox) return "INOX304 xước đen 1mm";
  }
  return loai === "led" ? BAC : VANG;
}
export function defaults(A, loai, kho, S = DEFAULT_SET) {
  timChinh(A);
  A.nenMat = A.nenMat || nenTheoMau(A, loai);
  const day = loai === "re" || loai === "led" ? "2mm" : "3mm";
  for (const e of A.els) {
    e.nhom = "noi"; e.mat = ""; e.dem = "";
    if (e.kind === "screw") { e.nhom = "bo"; continue; }
    if (e.kind === "anh") { e.nhom = "in"; continue; } // ảnh thật: in UV thẳng lên tấm (có lót trắng)
    if (loai === "re") {
      e.nhom = e.isNumber ? "noi" : "in";
      if (e.kind === "panel") e.nhom = "in";
    } else if (e.kind === "panel") e.nhom = "panel";
    if (e.nhom === "in" || e.nhom === "bo") continue;
    // vật liệu mặt
    if (e.kind === "panel") e.mat = loai === "trung_alu" ? (e.metal === "vang" ? "Alu vàng gương 3mm" : !e.metal && Math.min(...e.rgb) >= 0.88 ? "Alu trắng sữa 3mm" : "Alu xước bạc 3mm") : (e.metal === "vang" ? "INOX304 gương vàng 1mm" : "INOX304 xước bạc 1mm");
    else if (e.metal === "bac" || e.metal === "vang") e.mat = loai === "trung_alu" ? (e.metal === "vang" ? "Alu vàng gương 3mm" : "Alu xước bạc 3mm") : loai === "led" ? `Mica đen ${day}` : (e.metal === "vang" ? "INOX304 gương vàng 1mm" : "INOX304 xước bạc 1mm");
    else if (e.multi) e.mat = `Mica trắng ${day} + in UV`;
    else { const k = khoMatch(e.rgb, kho, S); e.mat = k ? `${k} ${day}` : `Mica trắng ${day} + in UV`; }
    // đệm / chân
    if (loai === "re") { e.dem = ""; continue; }
    e.dem = demMac(e);
  }
}

// ================= DỰNG FILE SẢN XUẤT =================
function gopSat(g, thr) { // mảnh cách nhau < thr mm -> nối
  const ps = G.polys(g); if (ps.length < 2) return g;
  const dil = ps.map((p) => ({ g: G.offset(p.g, thr / 2, "round"), b: G.bounds(p.g) }));
  const add = [];
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = dil[i].b, b = dil[j].b; if (a[0] > b[2] + thr || b[0] > a[2] + thr || a[1] > b[3] + thr || b[1] > a[3] + thr) continue;
    const x = G.inter(dil[i].g, dil[j].g); if (x.length) add.push(x);
  }
  return add.length ? G.union(g, ...add) : g;
}
function nho(p, S) { const b = G.bounds(p); return Math.max(b[2] - b[0], b[3] - b[1]) < S.nhoCanh && G.area(p) < S.nhoDT; }
function tachCum(g, gop = 2) { // dấu chữ đi chung cụm; lõi rời nằm trong lòng tấm đi chung tấm
  const ps = G.polys(g).map((p) => ({ g: p.g, o: p.outer, b: G.bounds(p.g) }));
  const groups = [];
  for (const p of ps) {
    const pd = G.offset(p.g, gop / 2, "miter");
    const hit = groups.filter((gr) => G.inter(gr.z, pd).length || G.inter(gr.hull, [p.o]).length && G.area(G.inter(gr.hull, [p.o])) > 0.9 * G.area([p.o]));
    const merged = G.union(p.g, ...hit.map((h) => h.g));
    for (const h of hit) groups.splice(groups.indexOf(h), 1);
    groups.push({ g: merged, z: G.offset(merged, gop / 2, "miter"), hull: G.outerOnly(merged) });
  }
  return groups.map((x) => x.g);
}
function giuLoi(g, w, loiTo) { // nối lõi rời vào nền, ưu tiên xuống dưới
  const cau = [], notes = [];
  for (let iter = 0; iter < 60; iter++) {
    const ps = G.polys(g).sort((a, b) => G.area(b.g) - G.area(a.g));
    const vun = ps.slice(1).filter((p) => G.area(p.g) < 1);
    if (vun.length) { g = G.diff(g, G.offset(G.union(...vun.map((p) => p.g)), 0.01)); continue; }
    const isl = ps.slice(1).filter((p) => G.area(p.g) < loiTo);
    if (!isl.length) { for (const p of ps.slice(1)) if (G.area(p.g) >= loiTo && !notes.some((n) => n.startsWith(`Lõi to ${Math.round(G.area(p.g))}`))) notes.push(`Lõi to ${Math.round(G.area(p.g))} mm² cắt rời`); break; }
    const add = [];
    for (const p of isl) { const others = ps.filter((q) => q !== p); const br = cauNoi(p, others, w);
      if (!br) { notes.push("Không nối được 1 lõi"); continue; }
      add.push(br.g); cau.push(br.g); notes.push(`Nối lõi ${Math.round(G.area(p.g))} mm² hướng ${br.huong}, dài ${br.L.toFixed(1)} mm`); }
    if (!add.length) break;
    g = G.union(g, ...add);
  }
  return { g, cau, notes };
}
function segsOf(polys, vertical, lo, hi) { // các cạnh nằm trong dải [lo,hi] theo trục vuông góc tia
  const out = [];
  for (const P of polys) for (const p of P.g) { const n = p.length;
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n];
      const ax = (vertical ? a.X : a.Y) / G.SC, bx = (vertical ? b.X : b.Y) / G.SC;
      if (Math.max(ax, bx) < lo || Math.min(ax, bx) > hi) continue;
      out.push([ax, (vertical ? a.Y : a.X) / G.SC, bx, (vertical ? b.Y : b.X) / G.SC]); } }
  return out;
}
function crossSegs(segs, x) { const out = []; for (const [ax, ay, bx, by] of segs) if ((ax <= x && bx > x) || (bx <= x && ax > x)) out.push(ay + ((x - ax) / (bx - ax)) * (by - ay)); return out; }
function cauNoi(isl, others, w) {
  const b = G.bounds(isl.g), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  for (const [huong, vertical, dir] of [["xuống dưới", true, 1], ["sang trái", false, -1], ["sang phải", false, 1], ["lên trên", true, -1]]) {
    const lo = vertical ? b[0] : b[1], hi = vertical ? b[2] : b[3]; const cands = [];
    const si = segsOf([isl], vertical, lo, hi), so = segsOf(others, vertical, lo, hi);
    const step = Math.max(0.5, (hi - lo) / 80);
    for (let v = lo + w / 2 + 0.05; v <= hi - w / 2 - 0.05; v += step) {
      const ci = crossSegs(si, v); if (!ci.length) continue;
      const a = dir > 0 ? Math.max(...ci) : Math.min(...ci);
      const co = crossSegs(so, v).filter((t) => (t - a) * dir > 0); if (!co.length) continue;
      const e = dir > 0 ? Math.min(...co) : Math.max(...co);
      const L = Math.abs(e - a); if (L > 80) continue;
      cands.push({ L, off: Math.abs(v - (vertical ? cx : cy)), v, a, e });
    }
    if (!cands.length) continue;
    const lmin = Math.min(...cands.map((c) => c.L));
    const c = cands.filter((k) => k.L <= lmin + 0.6).sort((p, q) => p.off - q.off)[0];
    const s0 = Math.min(c.a, c.e) - 0.05, s1 = Math.max(c.a, c.e) + 0.05;
    const g = vertical ? G.rect(c.v - w / 2, s0, c.v + w / 2, s1) : G.rect(s0, c.v - w / 2, s1, c.v + w / 2);
    return { g, huong, L: c.L };
  }
  return null;
}
const lo4 = (PB, d) => [[PB[0] + d, PB[1] + d], [PB[2] - d, PB[1] + d], [PB[0] + d, PB[3] - d], [PB[2] - d, PB[3] - d]];
// Lỗ khoan: chi tiết gán nhóm "lo" → khoan đúng tâm chi tiết đó (Ø theo e.loD, mặc định Ø lỗ vít của loại biển),
// thay cho 4 lỗ góc tự động. Không đánh dấu thì vẫn 4 lỗ góc (giá rẻ có thể chọn không khoan).
// tâm từng mảnh rời của chi tiết (vd 4 con ốc ở 4 góc gộp thành 1 chi tiết → 4 tâm). Worker có e.g, trang chính có e.rings.
function tamManh(e) {
  let bs;
  if (e.g) bs = G.polys(e.g).map((p) => G.bounds([p.outer]));
  else if (e.rings) { const all = e.rings.map((r) => { const xs = r.map((q) => q[0]), ys = r.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
    bs = all.filter((b, i) => !all.some((o, j) => j !== i && o[0] <= b[0] && o[1] <= b[1] && o[2] >= b[2] && o[3] >= b[3] && (o[2] - o[0]) * (o[3] - o[1]) > (b[2] - b[0]) * (b[3] - b[1]))); }
  if (!bs || !bs.length) bs = [e.b];
  return bs.map((b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
}
export const loCo = (loai, S) => (loai === "re" ? S.loRe : S.loTrung);
export function loKhoan(els, PB, loai, S) {
  const m = (els || []).filter((e) => e.nhom === "lo");
  if (m.length) return m.flatMap((e) => tamManh(e).map(([x, y]) => ({ x, y, d: +e.loD > 0 ? +e.loD : loCo(loai, S), id: e.id })));
  if (loai === "re" && S.khongKhoan) return [];
  return lo4(PB, S.loCachMep).map(([x, y]) => ({ x, y, d: loCo(loai, S) }));
}
export function moTaLo(ls, S) {
  if (!ls.length) return "Không khoan lỗ (dán băng dính)";
  if (ls[0].id == null) return `4 lỗ vít Ø${ls[0].d}, tâm cách 2 mép góc ${S.loCachMep}mm`;
  const dem = {}; for (const l of ls) dem[l.d] = (dem[l.d] || 0) + 1;
  return `${ls.length} lỗ khoan theo vị trí đánh dấu: ${Object.entries(dem).map(([d, n]) => `${n} × Ø${d}`).join(", ")} (tâm chi tiết #${[...new Set(ls.map((l) => l.id))].join(", #")})`;
}

// ---- vật liệu các lớp app tự sinh (đế, viền/lót, dẫn đèn, đệm) — thợ đổi được từng lớp qua S.matLop ----
export const KO = "Không chọn"; // người bóc tách bỏ 1 lớp / 1 vật liệu: không xuất file cắt, không tính độ dày
export const LOP_MAT = {
  led: { de: "Mica trắng sữa 2mm", vien: "Mica cháo 3mm", danden: "Mica cháo 3mm", dem3: "Mica cháo 3mm", dem5: "Mica cháo 5mm" },
  trung: { de: "Mica trắng sữa 2mm", lot: "Mica trong 3mm", dem3: "Mica trong 3mm", dem5: "Mica trong 5mm" },
};
export function lopMat(loai, S, k) { return (S && S.matLop && S.matLop[k]) || (loai === "led" ? LOP_MAT.led : LOP_MAT.trung)[k]; }
const ringsMM = (g) => g.map((p) => p.map((q) => [q.X / G.SC, q.Y / G.SC]));
// vùng phía trước cần sáng mạnh (nền cắt thủng, chi tiết nổi có chân sáng): bộ ốp nguồn né những chỗ này
export const canSang = (e) => e.nhom === "noi" || e.nhom === "panel" || e.nhom === "am";
export function chotNguon(A, loL) { return N.chot(N.matBang(ringsMM(A.plate), A.els.filter(canSang).map((e) => ringsMM(e.g)), loL, A.PB), A.nguon); }
const so1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");
export function moTaNguon(n, PB) { // các dòng ghi trong phiếu sản xuất
  const c = N.chiTiet(n.k, n.cao), [tx, ty] = N.tamKhe(n.k, n.x, n.y);
  return [`Bộ ốp nguồn LED ${N.BO[n.k].ten}: tấm ốp ${so1(c.op.w)}×${so1(c.op.h)}mm (${N.MAT_OP}, 2 lỗ Ø2) · thanh ngang ${c.thanh[0].dai}×${so1(c.cao)} ×1 + thanh dọc ${c.thanh[1].dai}×${so1(c.cao)} ×2 (${N.MAT_THANH})`,
    `Vị trí nguồn: tâm khe luồn dây ${c.khe[2]}×${c.khe[3]} cách mép trái đế ${so1(tx - PB[0])}mm, cách mép trên đế ${so1(ty - PB[1])}mm (nhìn từ mặt trước)`,
    `Đế cắt rãnh chữ U ${c.U[0]}×${c.U[1]}mm, rộng ${N.RANH}mm để cắm 3 thanh ốp`,
    `Mép uốn tấm ốp cao ${so1(c.cao)}mm = chiều cao thanh; uốn nhiệt theo nét đứt layer UON, không cắt`,
    ...n.canh.map((t) => `CẢNH BÁO: ${t}`)];
}

export async function build(A, loai, kho, S, maDon, onProg = () => {}) {
  return buildNhieu([{ A, qty: 1 }], loai, kho, S, maDon, onProg);
}
// Nhiều biển 1 đơn: mỗi biển bóc tách riêng (tên chi tiết có B1-, B2-), phôi cùng vật liệu xếp chung tấm, 1 phiếu ghi đủ.
export async function buildNhieu(list, loai, kho, S, maDon, onProg = () => {}) {
  const nhieu = list.length > 1;
  const bs = list.map((b, i) => ({ ...b, tag: nhieu ? `B${i + 1}-` : "", ...bocBien(b.A, loai, S, nhieu ? `B${i + 1}-` : "") }));
  return xuatGoi(bs, loai, S, maDon, onProg);
}
// Viền đế: đường ngoài cùng ôm trọn tấm chính + mọi phần chi tiết nổi / tấm nền phụ nhô ra ngoài (lót, viền, dẫn đèn cắt theo).
// Nền kim loại và 4 lỗ góc vẫn theo tấm chính. Biển giá rẻ chỉ có 1 tấm nên giữ nguyên viền.
export const nhoRa = (A, e) => (e.nho ??= e.kind !== "screw" && G.area(G.inter(e.g, A.plate)) > 1 && G.area(G.diff(e.g, G.offset(A.plate, 1, "miter"))) >= 5);
export function vienDe(A, loai) {
  const ds = loai === "re" ? [] : A.els.filter((e) => (e.nhom === "noi" || e.nhom === "panel") && nhoRa(A, e));
  if (!ds.length) return { g: A.plate, b: A.PB, nho: [] };
  const ngoai = G.union(...ds.map((e) => G.outerOnly(e.g))), g = G.polys(G.union(A.plate, ngoai)).sort((p, q) => G.area(q.g) - G.area(p.g))[0].g;
  return { g, b: G.bounds(g), nho: ds.map((e) => e.id) };
}
// Tấm nền phụ rộng gần bằng tấm chính: khoét xong sót dải mảnh < 0,5mm chạy dọc mép + mảnh vụn → bỏ, không thì máy chạy dao theo nét thừa.
export function donVun(g) {
  const manh = G.polys(G.diff(g, G.offset(G.offset(g, -0.25, "miter"), 0.26, "miter"))).filter((p) => { const b = G.bounds(p.g); return Math.max(b[2] - b[0], b[3] - b[1]) > 5; });
  const x = manh.length ? G.diff(g, G.offset(G.union(...manh.map((p) => p.g)), 0.02, "miter")) : g, ps = G.polys(x), to = ps.filter((p) => G.area(p.g) >= 1);
  return to.length === ps.length ? x : G.union(...to.map((p) => p.g));
}
// Tấm nền có cắt thủng dưới chữ số không — xét theo đèn + vật liệu, không theo tên loại biển:
//  có đèn: luôn thủng cho ánh sáng lọt qua; không đèn: INOX mỏng thủng để đệm chui qua dán xuống lót, Alu chỉ cắt đường bao, chữ số dán lên mặt.
export const thungQua = (loai, mat) => loai !== "re" && (/^INOX/.test(mat || "") || (loai === "led" && /^Alu/.test(mat || "")));
const dayTam = (m) => (m === KO ? 0 : +dayMm(m || "").replace(",", "."));
export const dayDem = (dem, loai, S) => (dem || "").split("+").filter(Boolean).reduce((t, k) => t + dayTam(lopMat(loai, S, "dem" + k)), 0);
export const coDemThat = (e, loai, S) => dayDem(e.dem, loai, S) > 0;
// Độ nổi = mặt dưới chi tiết cao hơn mặt tấm nền bao nhiêu mm. Tấm cắt thủng thì đệm chui qua lỗ nên phải trừ độ dày tấm.
export function doNoi(e, els, loai, nenMat, S) {
  const cha = els.find((p) => p.id === e.parent && p.nhom === "panel"), mat = cha ? cha.mat : nenMat, thung = e.nhom === "panel" || (thungQua(loai, mat) && coDemThat(e, loai, S)); // không đệm → không khoét, dán thẳng lên mặt tấm nền
  const v = Math.round((dayDem(e.dem, loai, S) - (thung ? dayTam(mat) : 0)) * 10) / 10;
  return { v, thung, mat, chim: e.nhom === "noi" && thung && v <= 0 };
}
// Tấm nền chính = phần tấm biển còn lại quanh các tấm nền phụ. Có tấm nền phụ thì nó là 1 tấm riêng, phải hiện ra cho thợ thấy và chọn vật liệu.
export function tamNen(A, loai) {
  const ds = loai === "re" ? [] : A.els.filter((e) => e.nhom === "panel" && G.area(G.inter(e.g, A.plate)) > 1); if (!ds.length) return null;
  const ps = G.polys(G.diff(A.plate, G.union(...ds.map((e) => e.g)))).filter((p) => G.area(p.g) > 50); if (!ps.length) return null;
  const g = G.union(...ps.map((p) => p.g)); return { g, b: G.bounds(g), a: G.area(g) };
}
// ---- âm bản: chữ/hình cắt THỦNG trên mặt (giữ lõi), nhìn xuyên thấy màu lớp ngay dưới ----
// e.mat = "" → lộ lớp dưới để nguyên (mica cháo / mica trong); e.mat = "Mica đỏ 3mm"… → khoét lớp dưới 1 ô bao trọn cụm chữ, cắt tấm màu đúng ô đó ghép vào.
export const LE_AM = 2; // ô màu chỉ rộng hơn chi tiết mỗi phía từng này (mm) cho đỡ tốn mica
const GAN_AM = 10; // các ô cùng màu cách nhau dưới 10mm thì gộp 1 hình chữ nhật cho đỡ công ghép
export function amMat({ rgb, metal, multi }, kho, S, loai) { // gợi ý màu theo thiết kế; kim loại, trắng (và đen với biển đèn) → để nguyên lớp dưới
  if (metal || multi) return ""; const k = khoMatch(typeof rgb === "string" ? hex2(rgb).map((v) => v / 255) : rgb, kho, S); return !k || /trắng|trong|cháo/i.test(k) || (loai === "led" && /đen/i.test(k)) ? "" : `${k} 3mm`;
}
const dayMm = (m) => (/(\d+(?:[.,]\d+)?)mm/.exec(m) || [0, "3"])[1];
function catAm(g, ds, mat, S) {
  const alu = mat.startsWith("Alu"), R = S.daoCNC / 2, hinh = G.union(...ds.map((e) => e.gc)), r = giuLoi(G.diff(g, hinh), mat.startsWith("INOX") ? 1 : 2, Infinity);
  let x = r.g; if (alu) x = G.offset(G.offset(x, R, "round"), -R, "round"); // dao CNC tròn
  const cau = r.cau.length ? G.union(...r.cau) : [], notes = [`Âm bản #${ds.map((e) => e.id).join(", #")}: cắt thủng, ${r.cau.length ? `giữ ${r.cau.length} lõi` : "không có lõi rời"}`, ...r.notes.filter((n) => /Không nối/.test(n))];
  if (G.area(G.inter(x, G.diff(hinh, cau))) > 0.05 * G.area(hinh)) notes.push(`CẢNH BÁO: nét âm bản mảnh hơn dao CNC ${S.daoCNC}mm, bị hụt nét`);
  for (const e of ds) e.cauG = cau.length ? G.inter(cau, e.gc) : [];
  return { g: x, cau: r.cau, notes };
}
// các ô màu: mỗi chi tiết 1 khung sát; cùng màu nằm gần nhau gộp 1 hình chữ nhật, trừ khi hình đó đè lên chi tiết khác (kc) làm lộ nhầm màu; khác màu thì ô này nhường chữ của ô kia; né lỗ vít, không tràn mép lớp
function oMau(ds, vung, holes, kc = []) {
  const de = (b, trong) => [...kc, ...ds.filter((e) => !trong.includes(e.id))].reduce((t, e) => t + G.area(G.inter(e.gc, G.rect(b[0] - LE_AM, b[1] - LE_AM, b[2] + LE_AM, b[3] + LE_AM))), 0);
  const o = ds.filter((e) => e.mat).map((e) => ({ mat: e.mat, ids: [e.id], b: G.bounds(e.gc), chu: e.gc }));
  for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) { const p = o[i], q = o[j], L = 2 * LE_AM + GAN_AM;
    if (p.mat !== q.mat || p.b[0] > q.b[2] + L || q.b[0] > p.b[2] + L || p.b[1] > q.b[3] + L || q.b[1] > p.b[3] + L) continue;
    const b = [Math.min(p.b[0], q.b[0]), Math.min(p.b[1], q.b[1]), Math.max(p.b[2], q.b[2]), Math.max(p.b[3], q.b[3])], ids = [...p.ids, ...q.ids], cung = ds.filter((e) => e.mat === p.mat).map((e) => e.id);
    if (de(b, cung) > de(p.b, cung) + de(q.b, cung) + 1) continue;
    o[i] = { mat: p.mat, ids, b, chu: G.union(p.chu, q.chu) }; o.splice(j, 1); i = -1; break; }
  const hop = (b, d) => G.rect(b[0] - d, b[1] - d, b[2] + d, b[3] + d), trong = G.offset(vung, -3, "miter"), ne = holes.length ? G.offset(holes, 2, "round") : [];
  o.forEach((p, i) => {
    let g = hop(p.b, LE_AM); o.forEach((q, j) => { if (j === i) return; if (q.mat !== p.mat) g = G.diff(g, G.offset(q.chu, 1.5, "miter")); if (j < i) g = G.diff(g, q.g); }); for (const e of ds) if (!e.mat) g = G.diff(g, G.offset(e.gc, 1.5, "miter")); // chữ để lộ lớp dưới thì ô màu nhường
    g = G.inter(g, trong); if (ne.length) g = G.diff(g, ne);
    p.g = g; p.hut = G.area(G.diff(p.chu, g)) > 1;
  });
  return o.filter((p) => G.area(p.g) > 1);
}
function bocBien(A, loai, S, tag) {
  const plate = A.plate, PB = A.PB, VD = vienDe(A, loai);
  const LO = loCo(loai, S), loL = loKhoan(A.els, PB, loai, S);
  const holes = loL.length ? G.union(...loL.map((l) => G.circle(l.x, l.y, l.d / 2))) : [];
  const base = G.diff(plate, holes), de0 = VD.nho.length ? G.diff(VD.g, holes) : base;
  const used = A.els.filter((e) => e.nhom !== "bo" && e.nhom !== "lo");
  const noi = used.filter((e) => e.nhom === "noi" || e.nhom === "panel");
  const inUV = used.filter((e) => e.nhom === "in"), am = used.filter((e) => e.nhom === "am");
  for (const e of used) e.gc = gopSat(e.g, S.gopSat);
  const R = S.daoCNC / 2;
  const isAlu = (m) => m.startsWith("Alu"), isInox = (m) => m.startsWith("INOX");
  // ---- tấm nền ----
  const nenMat = A.nenMat;
  const khoet = (e) => e.nhom === "panel" || loai === "re" || coDemThat(e, loai, S); // chi tiết không đệm dán thẳng lên mặt, không khoét tấm dưới
  const onNen = noi.filter((e) => e.parent === "nen" && khoet(e));
  // lỗ trên Alu: dao CNC tròn nên góc lỗ bị bo → nới 0,3mm cho đệm / chân góc vuông vẫn lọt; nét mảnh hơn dao thì báo hụt
  const loAlu = (g) => G.offset(G.offset(G.offset(g, 0.3, "miter"), -R, "round"), R, "round"), hutAlu = (g, lo) => G.area(G.diff(g, lo)) > 0.03 * G.area(g);
  const CB_HUT = `CẢNH BÁO: có nét chữ mảnh hơn dao CNC ${S.daoCNC}mm, lỗ bị hụt — cân nhắc nền INOX`;
  let thung = [], hutNen = false;
  if (thungQua(loai, nenMat)) { thung = G.inter(G.union(...onNen.map((e) => e.gc)), plate); if (isAlu(nenMat) && thung.length) { const lo = loAlu(thung); hutNen = hutAlu(thung, lo); thung = G.inter(lo, plate); } }
  else if (loai !== "re") { const pn = onNen.filter((e) => e.nhom === "panel"); if (pn.length) thung = G.offset(G.offset(G.inter(G.union(...pn.map((e) => e.gc)), plate), -R, "round"), R, "round"); }
  const amNen = am.filter((e) => !noi.some((p) => p.id === e.parent)), rAm = amNen.length ? catAm(base, amNen, nenMat, S) : null;
  let nen = onNen.some((e) => e.nhom === "panel") ? donVun(G.diff(rAm ? rAm.g : base, thung)) : G.diff(rAm ? rAm.g : base, thung), cau = { nen: [] }, notes = [];
  if (A.ghiSale && A.ghiSale.length) { const g = A.ghiSale.join(" · "); notes.push(...(g.length > 190 ? A.ghiSale.map((x) => `Ghi chú sale: ${x}`) : [`Ghi chú sale: ${g}`])); }
  const tron = (g) => G.offset(G.offset(g, R, "round"), -R, "round"), CAU_ALU = "Cầu giữ lõi trên Alu rộng 2mm — thợ kiểm tra độ chắc trước khi cắt loạt";
  if (thungQua(loai, nenMat) && thung.length) { const alu = isAlu(nenMat), r = giuLoi(nen, alu ? 2 : 1, S.loiTo); nen = alu ? tron(r.g) : r.g; cau.nen = r.cau; notes.push("Nền: " + (r.notes.join("; ") || "không có lõi rời"));
    if (alu && r.cau.length) notes.push(CAU_ALU); if (hutNen) notes.push(CB_HUT); }
  { const doan = noi.filter((e) => e.doan && e.dem), chim = noi.filter((e) => loai !== "re" && doNoi(e, noi, loai, nenMat, S).chim);
    if (doan.length) notes.push(`Chi tiết chính #${doan.map((e) => e.id).join(", #")} là app đoán theo cỡ chữ — kiểm tra lại đệm`);
    if (chim.length) notes.push(`CẢNH BÁO: #${chim.map((e) => e.id).join(", #")} không nổi lên khỏi mặt nền — cần đệm dày hơn`); }
  if (VD.nho.length) notes.push(`Đế + ${loai === "led" ? "viền, dẫn đèn" : "lót giữa"} cắt theo viền ngoài cùng ${so1(VD.b[2] - VD.b[0])}×${so1(VD.b[3] - VD.b[1])}mm, ôm phần nhô của chi tiết #${VD.nho.join(", #")}; nền ${so1(PB[2] - PB[0])}×${so1(PB[3] - PB[1])}mm`);
  if (rAm) { cau.nen = [...cau.nen, ...rAm.cau]; notes.push(...rAm.notes); }
  // lớp ngay dưới mặt có chữ âm bản: khoét ô màu + cắt tấm màu cùng hình ghép vào
  const ghepMau = (lopG, mat, ds, ten) => {
    if (mat === KO) return lopG;
    for (const o of oMau(ds, lopG, holes, noi.filter((e) => !ds.some((d) => d.parent === e.id)))) {
      const m = o.mat.replace(/\d+(?:[.,]\d+)?mm/, `${dayMm(mat)}mm`), b = G.bounds(o.g); lopG = G.diff(lopG, o.g);
      phoi.push({ mat: m, ma: `${tag}MAU-CT${o.ids.join("-")}`, g: o.g });
      notes.push(`Âm bản #${o.ids.join(", #")}: khoét ${ten} (${mat}) ô ${so1(b[2] - b[0])}×${so1(b[3] - b[1])}mm, ghép tấm ${m} cùng hình vào${o.hut ? " — CẢNH BÁO: ô màu không phủ hết chữ (sát mép hoặc lỗ vít)" : ""}`);
    }
    return lopG;
  };
  // ---- chi tiết nổi (mặt) ----
  const phoi = []; // {mat, ma, g}
  const lop = [];
  if (loai === "trung_alu" || loai === "trung_inox") { lop.push(["L1-DE", "Đế", lopMat(loai, S, "de"), de0], ["L2-LOT", "Lót giữa", lopMat(loai, S, "lot"), ghepMau(de0, lopMat(loai, S, "lot"), amNen, "lót giữa")]); }
  let ranhNote = "", nguon = null;
  if (loai === "led") {
    let de = de0, ten = "Đế (không khoét rãnh dây nguồn)";
    const mau = S.ranhMau; // không có = dùng bộ ốp nguồn; null = không khoét gì; có mẫu = khoét rãnh theo mẫu DXF riêng
    if (mau === undefined) {
      nguon = chotNguon(A, loL);
      const c = N.chiTiet(nguon.k, nguon.cao), [kx, ky, kw, kh] = c.khe, { x: gx, y: gy } = nguon;
      de = G.diff(de0, G.union(G.rect(gx + kx, gy + ky, gx + kx + kw, gy + ky + kh), G.fromRings([N.hinhU(nguon.k, gx, gy)]))); ten = `Đế có rãnh chữ U + khe luồn dây ${kw}×${kh}`;
      const ds = moTaNguon(nguon, VD.b); ranhNote = ds[0]; notes.push(...ds);
      // tấm ốp mặt trên: lỗ Ø2 cắt, đường uốn đi kèm (layer UON). Thanh ốp cắt rời, cắm vào rãnh chữ U trên đế.
      phoi.push({ mat: N.MAT_OP, ma: `${tag}NGUON-TAMOP`, g: G.diff(G.rect(c.op.x0, c.op.y0, c.op.x1, c.op.y1), G.union(...c.op.lo.map(([x, y]) => G.circle(x, y, N.D_LO / 2)))), uon: [[c.op.x0, c.op.uon], [c.op.x1, c.op.uon]] });
      for (const t of c.thanh) for (let i = 0; i < t.sl; i++) phoi.push({ mat: N.MAT_THANH, ma: `${tag}NGUON-${t.ten}${t.sl > 1 ? i + 1 : ""}`, g: G.rect(0, 0, t.dai, c.cao) });
    }
    if (mau && mau.rings && mau.rings.length) {
      const cx = (PB[0] + PB[2]) / 2, cy = (PB[1] + PB[3]) / 2;
      const rg = G.union(...mau.rings.map((r) => G.fromRings([r.map(([x, y]) => [x + cx, y + cy])])));
      de = G.diff(de0, rg); ten = `Đế khoét ${mau.ten}`;
      ranhNote = `Đế LED khoét ${mau.ten} (${mau.w}×${mau.h}mm) đặt giữa biển`;
      const ra = G.area(G.diff(rg, G.offset(plate, -2, "miter"))), va = G.area(G.inter(rg, G.offset(holes, 2, "round")));
      if (ra > 0.01) ranhNote += " — CẢNH BÁO: rãnh sát/vượt mép đế, kiểm tra lại";
      if (va > 0.01) ranhNote += " — CẢNH BÁO: rãnh chạm lỗ vít";
      notes.push(ranhNote);
    }
    lop.push(["L1-DE", ten, lopMat(loai, S, "de"), de], ["L2-VIEN", `Khung viền rỗng ${S.vienLED}mm`, lopMat(loai, S, "vien"), G.diff(de0, G.offset(VD.g, -S.vienLED, "miter"))], ["L3-DANDEN", "Dẫn đèn", lopMat(loai, S, "danden"), ghepMau(de0, lopMat(loai, S, "danden"), amNen, "dẫn đèn")]); }
  lop.push(["NEN", "Nền", nenMat, nen]);
  for (const [ma, , mat, g] of lop) phoi.push({ mat, ma: tag + ma, g });
  const prints = []; // {ten, piece, items, opts}
  for (const e of noi) {
    let g = e.gc;
    const children = noi.filter((c) => c.parent === e.id && khoet(c)), amCon = am.filter((c) => c.parent === e.id);
    if (amCon.length) { const r = catAm(g, amCon, e.mat, S); g = r.g; cau[e.id] = r.cau; notes.push(...r.notes.map((n) => `${e.name}: ${n}`)); }
    if (children.length && e.nhom === "panel" ? thungQua(loai, e.mat) : children.length && isInox(e.mat)) { // tấm có chi tiết dán lên -> thủng + giữ lõi
      const alu = isAlu(e.mat), cg = G.union(...children.map((c) => c.gc)), lo = alu ? loAlu(cg) : cg, r = giuLoi(G.diff(g, lo), alu ? 2 : 1, S.loiTo); if (alu && r.cau.length) notes.push(`${e.name}: ${CAU_ALU}`); if (alu && hutAlu(cg, lo)) notes.push(`${e.name}: ${CB_HUT}`); g = r.g; cau[e.id] = [...(cau[e.id] || []), ...r.cau]; notes.push(`${e.name}: ` + (r.notes.join("; ") || "không có lõi rời"));
    }
    if (isAlu(e.mat)) g = G.offset(G.offset(g, R, "round"), -R, "round");
    const km = tachKham(e.mat); e.khamG = null;
    if (km) { // màu chính thủng chỗ màu phụ; màu phụ cắt đúng hình đó, ghép vào lỗ (dán xuống lớp chân/đệm bên dưới)
      const phu = mauPhu(e), kg = phu.length ? G.inter(G.union(...phu.map((p) => p.g)), g) : [];
      if (G.area(kg) > 1) {
        e.khamG = kg; g = G.diff(g, kg);
        phoi.push({ mat: km[1].replace(" + in UV", ""), ma: `${tag}CT${e.id}-KHAM`, g: kg });
        if (km[1].includes("+ in UV")) prints.push({ ten: `${tag}CT${e.id}-KHAM_${slug(e.name)}`, mat: km[1].replace(" + in UV", ""), piece: kg, items: phu.flatMap((p) => p.parts), opts: { vungIn: G.offset(kg, -S.thuMau), vungTrang: G.offset(kg, -S.thuMau - S.thuTrang) } });
        notes.push(`${e.name}: khảm — ${km[0]} cắt thủng, ${km[1]} cắt rời ghép vào lỗ`);
      }
    }
    const lo = e.nhom === "panel" && holes.length ? holes : []; // tấm nền phụ phủ lên góc biển: lỗ vít phải xuyên qua cả tấm lẫn lớp đệm của nó
    if (lo.length) g = G.diff(g, lo);
    e.pieceG = g;
    const matChinh = km ? km[0] : e.mat;
    phoi.push({ mat: matChinh.replace(" + in UV", ""), ma: `${tag}CT${e.id}`, g });
    if (matChinh.includes("+ in UV")) prints.push({ ten: `${tag}CT${e.id}_${slug(e.name)}`, mat: matChinh.replace(" + in UV", ""), piece: g, items: e.parts, opts: { vungIn: G.offset(g, -S.thuMau), vungTrang: G.offset(g, -S.thuMau - S.thuTrang) } });
    // đệm / chân
    if (e.dem) {
      const m3 = lopMat(loai, S, "dem3"), m5 = lopMat(loai, S, "dem5"), layers = { "3": [m3], "5": [m5], "3+5": [m3, m5], "3+3": [m3, m3] }[e.dem];
      const pc = cau[e.parent] || [], chaAlu = isAlu((noi.find((p) => p.id === e.parent) || { mat: nenMat }).mat), kM = layers ? Math.max(layers.lastIndexOf(m3), 0) : 0; // ô màu nằm ở lớp đệm 3mm trên cùng
      (layers || []).forEach((m, k) => { let dg = lo.length ? G.diff(e.gc, lo) : e.gc; if (k === 0 && pc.length) dg = G.diff(dg, G.offset(G.union(...pc), chaAlu ? 1 : 0.2, "miter")); if (amCon.length && k === kM) dg = ghepMau(dg, m, amCon, `đệm của ${e.name}`); phoi.push({ mat: m, ma: `${tag}CHAN${k + 1}-CT${e.id}`, g: dg }); });
    }
  }
  // ---- file in lên tấm (nền / tấm nền phụ): màu chi tiết "In UV" + nét định vị chi tiết nổi không thủng ----
  const baseTargets = [{ id: "nen", ten: `${tag}NEN`, piece: nen, mat: nenMat }, ...noi.filter((e) => e.nhom === "panel").map((e) => ({ id: e.id, ten: `${tag}CT${e.id}`, piece: e.pieceG, mat: e.mat }))];
  for (const t of baseTargets) {
    const ins = inUV.filter((e) => e.parent === t.id || (t.id === "nen" && !baseTargets.some((x) => x.id === e.parent)));
    const lineEls = loai === "re" || (isAlu(t.mat) && !thungQua(loai, t.mat)) ? noi.filter((e) => e.parent === t.id && !(loai !== "re" && e.nhom === "panel")) : [];
    if (!ins.length && !lineEls.length) continue;
    const items = ins.flatMap((e) => e.parts.map((p) => ({ g: p.g, rgb: p.rgb, anh: p.anh })));
    const noiFoot = lineEls.length ? G.union(...lineEls.map((e) => e.gc)) : [];
    let vungIn = ins.length ? G.diff(G.inter(G.union(...ins.map((e) => e.gc)), t.piece), noiFoot) : [];
    const lines = lineEls.map((e) => ({ g: G.diff(e.gc, G.offset(e.gc, -S.netDinhVi, "miter")) }));
    prints.push({ ten: `${t.ten}_in-len-tam`, mat: t.mat, piece: t.piece, items, opts: { vungIn, vungTrang: ins.length ? G.offset(vungIn, -S.thuTrang) : [], lines } });
  }
  const boLop = [...lop.filter((l) => l[2] === KO).map((l) => l[1]), ...["3", "5"].filter((k) => lopMat(loai, S, "dem" + k) === KO && noi.some((e) => (e.dem || "").split("+").includes(k))).map((k) => `đệm ${k}mm`), ...noi.filter((e) => e.mat === KO).map((e) => `mặt #${e.id} ${e.name}`)];
  if (boLop.length) notes.push(`Không cắt (người bóc tách bỏ chọn): ${boLop.join(", ")}`);
  { const dan = loai === "re" ? [] : noi.filter((e) => e.nhom === "noi" && e.mat !== KO && !coDemThat(e, loai, S)); if (dan.length) notes.push(`Dán thẳng lên mặt nền, không đệm: #${dan.map((e) => e.id).join(", #")}`); }
  for (const ds of [phoi, prints]) ds.splice(0, ds.length, ...ds.filter((p) => p.mat !== KO));
  return { phoi, prints, notes, holes, loL, LO, nen, thung, ranhNote, nenMat, nguon };
}
// Gộp file in UV: các phôi in cùng vật liệu + độ dày (kể cả biển SL ×n) xếp lên 1 khung in theo hàng,
// cách nhau khe in, khổ ngang ≤ khổ bàn in → 1 file viền đen định vị + 1 file màu cho cả nhóm.
export function gopIn(ps, S) {
  const KHE = +S.kheIn || 10, KHO = +S.khoIn || 600, nhom = new Map();
  for (const p of ps) { const k = p.mat || p.ten; if (!nhom.has(k)) nhom.set(k, []); for (let i = 0; i < (p.qty || 1); i++) nhom.get(k).push(p); }
  const out = [];
  for (const [mat, arr] of nhom) {
    if (arr.length < 2) { out.push(arr[0]); continue; }
    const bx = (p) => G.bounds(p.piece), cao = (p) => bx(p)[3] - bx(p)[1];
    const ds = [...arr].sort((a, b) => cao(b) - cao(a));
    let x = 0, y = 0, hang = 0; const piece = [], items = [], vungIn = [], vungTrang = [], lines = [];
    for (const p of ds) {
      const b = bx(p), w = b[2] - b[0], h = b[3] - b[1];
      if (x > 0 && x + w > KHO) { x = 0; y += hang + KHE; hang = 0; }
      const T = (g) => G.translate(g, x - b[0], y - b[1]);
      piece.push(T(p.piece));
      for (const it of p.items) items.push({ ...it, g: T(it.g), anh: it.anh && { ...it.anh, ox: (it.anh.ox || 0) + x - b[0], oy: (it.anh.oy || 0) + y - b[1] } });
      vungIn.push(T(p.opts.vungIn || G.inter(G.union(...p.items.map((it) => it.g)), p.piece)));
      if (p.opts.vungTrang) vungTrang.push(T(p.opts.vungTrang));
      for (const l of p.opts.lines || []) lines.push({ ...l, g: T(l.g) });
      x += w + KHE; hang = Math.max(hang, h);
    }
    const U = (a) => a.length ? G.union(...a) : [];
    const gom = arr.map((p) => p.ten);
    out.push({ ten: `IN-GOP_${slug(mat)}`, mat, gom, qty: 1, piece: [].concat(...piece), items, opts: { vungIn: U(vungIn), vungTrang: U(vungTrang), lines } });
  }
  return out;
}

// phôi sau khi xếp = phôi gốc xoay 0/90/180/270° + dời: tìm lại phép xoay (so lệch hình nhỏ nhất) để đưa đường uốn theo
export function dichDuong(goc, dat, duong) {
  const d = G.bounds(dat); let nhat = null;
  for (const q of [0, 90, 180, 270]) {
    const g = G.rotate(goc, q, 0, 0), b = G.bounds(g), dx = d[0] - b[0], dy = d[1] - b[1], t = G.translate(g, dx, dy);
    const lech = G.area(G.diff(t, dat)) + G.area(G.diff(dat, t));
    if (!nhat || lech < nhat.lech - 1e-6) { const r = G.rotate([G.toPath(duong)], q, 0, 0)[0]; nhat = { lech, d: r.map((p) => [p.X / G.SC + dx, p.Y / G.SC + dy]) }; }
  }
  return nhat.d;
}
async function xuatGoi(bs, loai, S, maDon, onProg) {
  const sheets = [], nhieu = bs.length > 1, isAlu = (m) => m.startsWith("Alu");
  // phôi: biển số lượng ×n thì phôi nhân n lần
  const phoi = bs.flatMap((b) => b.phoi.flatMap((p) => Array.from({ length: b.qty || 1 }, () => p)));
  const prints = gopIn(bs.flatMap((b) => b.prints.map((p) => Object.assign(p, { qty: b.qty || 1 }))), S);
  // ---- xếp phôi từng vật liệu ----
  const mats = [...new Set(phoi.map((p) => p.mat))];
  const zipFiles = [];
  let done = 0; const total = mats.length + prints.length;
  for (const mat of mats) {
    const ps = phoi.filter((p) => p.mat === mat);
    const units = [], uon = []; let du = 0;
    for (const p of ps) {
      for (const u of tachCum(p.g)) { if (p.uon) uon.push({ i: units.length, duong: p.uon }); units.push(u); }
      if (mat.startsWith("Mica")) for (const q of G.polys(p.g)) if (nho(q.g, S)) { units.push(q.g, q.g); du += 2; }
    }
    const gap = isAlu(mat) ? S.gapCNC : S.gapLaser;
    // CNC alu luôn giữ khe dao; laser kiểu trùng cạnh thì thử cả xếp ưu tiên cạnh đối diện, lấy cách cắt ít nhất
    const { placed, khe, trung } = await xepCat(units, { kieu: isAlu(mat) ? "cach" : S.xepKieu, gap, width: S.sheetW, res: 0.8, onTick: async (i, n) => { if (i % 3 === 0) await onProg(`Xếp phôi ${mat}: ${i}/${n}`, (done + i / n) / total); } });
    const all = [].concat(...placed); const b = G.bounds(all);
    const fn = `${nhomOf(mat)}/${maDon}_${mat.replace(/\s+/g, "-").replace(/\+/g, "")}.dxf`;
    const net = uon.map((u) => dichDuong(units[u.i], placed[u.i], u.duong)); // đường uốn đi theo phôi đã xoay/dời khi xếp
    zipFiles.push([fn, net.length ? O.dxfLop([{ ten: "CAT", mau: 1, g: all }, { ten: "UON", mau: 5, g: [], net }], b[3], trung) : O.dxf(all, trung)]);
    sheets.push({ mat, uon: net, placed, w: b[2], h: b[3], n: units.length, du, gap, khe, gom: [...new Set(ps.map((p) => p.ma))] });
    done++;
  }
  for (const p of prints) {
    await onProg(`Xuất file in ${p.ten}`, done / total);
    const v = O.vienTif(p.piece, S.vienDen ?? 0.5); // ① viền đen định vị đi kèm, cùng khung, in trước
    p.vienPath = `04_IN_UV/${maDon}_${p.ten}_1-VIEN-DEN-dinh-vi_300dpi.tif`;
    zipFiles.push([p.vienPath, v.bytes]); p.vienPrev = O.vienPreview(v);
    const r = O.printTif(p.piece, p.items, p.opts); // ② in màu
    zipFiles.push([`04_IN_UV/${maDon}_${p.ten}_2-MAU_CMYK-SpotTrang_300dpi.tif`, r.bytes]);
    p.W = r.W; p.H = r.H; p.prev = O.printPreview(r); done++;
  }
  // ---- phiếu ----
  const coLo = (b) => moTaLo(b.loL, S);
  const ctList = (b, L) => { const tn = tamNen(b.A, loai); if (tn) L.push(`  #N Tấm nền chính ${so1(tn.b[2] - tn.b[0])}×${so1(tn.b[3] - tn.b[1])}mm → Tấm nền · ${b.nenMat}`); for (const e of b.A.els) L.push(`  #${e.id} ${e.name} → ${e.nhom === "lo" ? `Lỗ khoan Ø${+e.loD > 0 ? +e.loD : loCo(loai, S)}mm (tâm chi tiết)` : `${{ noi: "Nổi", panel: "Tấm nền phụ", in: "In UV lên nền", am: "Âm bản (cắt thủng giữ lõi)", bo: "Bỏ qua" }[e.nhom]}${e.nhom === "am" ? (e.mat ? " · ô màu " + e.mat : " · lộ lớp dưới") : e.mat ? " · " + e.mat : ""}${e.dem && e.nhom !== "am" ? " · đệm/chân " + e.dem + "mm" + (loai !== "re" && (e.nhom === "noi" || e.nhom === "panel") ? ` (nổi ${so1(doNoi(e, b.A.els, loai, b.nenMat, S).v)}mm)` : "") : ""}`}`); };
  const kh = (b) => { const k = vienDe(b.A, loai).b; return `${(k[2] - k[0]).toFixed(1)} × ${(k[3] - k[1]).toFixed(1)} mm`; };
  let L;
  if (!nhieu) {
    const b = bs[0];
    L = [`PHIẾU BÓC TÁCH — ${maDon} · ${LOAI[loai]}`, `Khổ biển ${kh(b)}`, coLo(b), `Nền: ${b.nenMat}`, ...b.notes, "", "CHI TIẾT:"];
    ctList(b, L);
  } else {
    const tong = bs.reduce((t, b) => t + (b.qty || 1), 0);
    L = [`PHIẾU BÓC TÁCH — ${maDon} · ${LOAI[loai]}`, `Đơn có ${tong} biển (${bs.length} mẫu): ${bs.map((b, i) => `B${i + 1} ${kh(b)}${b.qty > 1 ? " ×" + b.qty : ""}`).join(" · ")}`, coLo(bs[0]), `Nền: ${bs[0].nenMat}`,
      ...bs.flatMap((b, i) => b.notes.map((n) => `B${i + 1} · ${n}`)), ""];
    bs.forEach((b, i) => { L.push(`BIỂN ${i + 1} (B${i + 1}) — khổ ${kh(b)}${b.qty > 1 ? ` — số lượng ${b.qty} (giống hệt nhau)` : ""}:`); ctList(b, L); L.push(""); });
    L.pop();
  }
  L.push("", nhieu ? "FILE CẮT (chung cả đơn, phôi cùng vật liệu xếp chung tấm):" : "FILE CẮT:");
  for (const s of sheets) L.push(`  ${nhomOf(s.mat)}/${s.mat}: ${s.n} phôi · khổ ${s.w.toFixed(0)} × ${s.h.toFixed(0)} mm · ${s.khe || `cách ${s.gap}mm`}${s.du ? ` · +${s.du} chi tiết nhỏ dư (x3)` : ""}`);
  if (prints.length) { L.push("", "FILE IN UV (CMYK SWOP 300dpi + Spot Color 1 = trắng):"); for (const p of prints) L.push(`  ${p.ten}${p.gom ? ` (gộp ${p.gom.length} phôi ${p.mat}: ${p.gom.join(", ")})` : ""}: ${p.W}×${p.H}px + file viền đen định vị (K100, không lót trắng, nét ${S.vienDen ?? 0.5}mm, cùng khung)${p.qty > 1 ? ` — in ${p.qty} lần` : ""}`);
    L.push("  Cách in: in file viền đen trước -> đặt mica đã cắt khớp viền -> in file màu cùng gốc toạ độ."); }
  if (loai === "led" && !bs.every((b) => b.ranhNote)) L.push("", "LƯU Ý: đế LED không khoét rãnh dây nguồn.");
  zipFiles.push([`${maDon}_phieu-boc-tach.txt`, L.join("\r\n")]);
  return { zipFiles, sheets, prints, phieu: L, nen: bs[0].nen, thung: bs[0].thung, bien: bs.map((b) => ({ A: b.A, qty: b.qty || 1, notes: b.notes, tag: b.tag, nguon: b.nguon })) };
}
export const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "chi-tiet";
