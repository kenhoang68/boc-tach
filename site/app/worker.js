// Web Worker: đọc file, phân tích, dựng file sản xuất — chạy nền để giao diện không đơ.
import "../lib/clipper.js";
import "../lib/jszip.min.js";
import * as mupdf from "../lib/mupdf.js";
import * as G from "./geom.js";
import { capture, sampleShadeColors } from "./capture.js";
import * as R from "./rules.js";
import { renderPhieuSX, renderPhieuVay } from "./phieusx.js";
import * as V from "./vay.js";

G.setClipper(self.ClipperLib);
let cap = null, A = null, store = null, lastFiles = null, lastMa = "";
let vay = null; // biển vẫy: { pt: phần in đã tách, opt, dc: đường cắt, bmp: ảnh xem trước }
let bien = [], cur = 0; // nhiều biển trong 1 file: mỗi biển 1 bộ chi tiết riêng, A = biển đang xem
const post = (type, data, tr) => self.postMessage({ type, ...data }, tr || []);
const prog = (msg, p) => post("prog", { msg, p });

function simplify(g, tol = 0.15) {
  const out = self.ClipperLib.Clipper.CleanPolygons(g, tol * G.SC);
  return out.filter((p) => p.length >= 3).map((p) => p.map((q) => [q.X / G.SC, q.Y / G.SC]));
}
function elView(e) {
  return { id: e.id, kind: e.kind, name: e.name, a: e.a, b: e.b, rgb: R.toHex(e.rgb), multi: e.multi, metal: e.metal, isNumber: e.isNumber,
    parent: e.parent, inFrame: e.inFrame, rings: simplify(e.g), nhom: e.nhom, mat: e.mat, dem: e.dem };
}
async function renderPreview() { // ảnh biển (mọi chi tiết đúng màu) để hiển thị
  const s = 3, PB = A.VB, W = Math.ceil((PB[2] - PB[0] + 8) * s), H = Math.ceil((PB[3] - PB[1] + 8) * s);
  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  const path = (g) => { const p = new Path2D(); for (const r of g) { r.forEach((q, i) => { const x = (q.X / G.SC - PB[0] + 4) * s, y = (q.Y / G.SC - PB[1] + 4) * s; i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); } return p; };
  c.fillStyle = A.plateRgb || "#c9cbd0"; c.fill(path(A.plate), "evenodd");
  for (const e of A.els) for (const p of e.parts) { c.fillStyle = R.toHex(p.rgb); c.fill(path(p.g), "evenodd"); }
  return await cv.convertToBlob({ type: "image/png" });
}
// gán nhóm / vật liệu / đệm / tên người dùng đã chỉnh trên giao diện
function applyAssign(assign) {
  if (!assign) return;
  for (const a of assign) { const e = A.els.find((x) => x.id === a.id); if (e) Object.assign(e, { nhom: a.nhom, mat: a.mat, dem: a.dem, name: a.name || e.name }); }
}
function newId() { A.idSeq = Math.max(A.idSeq || 0, ...A.els.map((x) => x.id)) + 1; return A.idSeq; }
// Tách: chi tiết đã gộp thì trả lại các chi tiết gốc; còn lại tách theo từng mảng liền
function splitEl(e) {
  if (e.src) { A.idSeq = Math.max(A.idSeq || 0, ...A.els.map((x) => x.id)); return e.src; }
  const comps = G.polys(e.g).map((c) => ({ g: c.g, b: G.bounds(c.g) })); if (comps.length < 2) return [];
  // gom mảng gần nhau: chữ tách theo từ (dấu đi cùng chữ), hình tách theo cụm cách nhau > 1mm
  const isText = e.kind === "text", gap = isText ? 0.18 * (e.b[3] - e.b[1]) : 1;
  const par = comps.map((_, i) => i), find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
  const dil = comps.map((c) => G.offset(c.g, gap / 2, "round"));
  for (let i = 0; i < comps.length; i++) for (let j = i + 1; j < comps.length; j++) {
    const a = comps[i].b, b = comps[j].b;
    if (a[0] > b[2] + gap || b[0] > a[2] + gap || a[1] > b[3] + gap || b[1] > a[3] + gap) continue;
    if (G.inter(dil[i], dil[j]).length) par[find(i)] = find(j);
  }
  const groups = new Map();
  comps.forEach((c, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(c); });
  if (groups.size < 2) return [];
  const left = new Set(e.parts);
  const cl = [...groups.values()].map((cs) => { const g = G.union(...cs.map((c) => c.g)); return { g, b: G.bounds(g) }; })
    .sort((p, q) => (isText ? p.b[0] - q.b[0] : p.b[1] - q.b[1] || p.b[0] - q.b[0]));
  const out = cl.map((c, k) => {
    const parts = e.parts.filter((p) => left.has(p) && G.area(G.inter(p.g, c.g)) > 0.5 * (p.a || G.area(p.g)));
    for (const p of parts) left.delete(p);
    const a = G.area(c.g);
    const chars = isText ? parts.map((p) => p.ch || "").join("").trim() : "";
    const name = chars || `${e.name} (${k + 1})`;
    return Object.assign({}, e, { id: k ? newId() : e.id, src: null, g: c.g, a, b: c.b, name,
      parts: parts.length ? parts : [{ g: c.g, rgb: e.rgb, a, kind: "fill" }],
      isNumber: isText && /^\d{1,4}[A-Za-z]?(\/\d+)?$/.test(name) });
  });
  if (left.size) out[0].parts.push(...left);
  return out;
}
async function sendAnalysis() {
  A.VB = G.bounds(G.union(A.plate, ...A.els.filter((e) => e.kind !== "screw").map((e) => e.g)));
  const png = await renderPreview();
  if (bien[cur]) { bien[cur].A = A; bien[cur].plateIdx = store.plateIdx; }
  const bienV = bien.map((b) => ({ w: b.A.PB[2] - b.A.PB[0], h: b.A.PB[3] - b.A.PB[1], n: b.A.els.length, qty: b.qty, on: b.on }));
  post("analysis", { bien: bienV, cur, PB: A.PB, VB: A.VB, els: A.els.map(elView), plateCands: store.cands.map((c) => ({ w: c.b[2] - c.b[0], h: c.b[3] - c.b[1] })), plateIdx: store.plateIdx, nenMat: A.nenMat, png, nImg: cap.images.length, nText: cap.glyphs.length });
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "open" && m.loai === "vay") {
      prog("Đang đọc file thiết kế…", 0.05);
      cap = capture(mupdf, new Uint8Array(m.bytes)); A = null; bien = [];
      prog("Đang tách hình khỏi nền…", 0.4);
      const opt = { ...V.VAY_SET, ...(m.vay || {}) };
      vay = { opt, pt: V.vayPhanTich(mupdf, cap, opt), dpiGoc: V.dpiGoc(cap), dpiAnh: V.dpiAnh(cap) };
      await sendVay();
    } else if (m.type === "vayOpt") { // đổi viền / màu / nền: chỉ tính lại đường cắt (đổi cách bỏ nền thì tách lại)
      const o = vay.opt, n = { ...o, ...m.vay };
      if (n.boNenTrang !== o.boNenTrang || n.nguong !== o.nguong) { prog("Đang tách lại hình…", 0.4); vay.pt = V.vayPhanTich(mupdf, cap, n); vay.bmp = null; }
      vay.opt = n; await sendVay();
    } else if (m.type === "open") {
      prog("Đang đọc file thiết kế…", 0.05);
      cap = capture(mupdf, new Uint8Array(m.bytes)); vay = null;
      prog("Đang tách chi tiết…", 0.3);
      const sampler = (box) => sampleShadeColors(mupdf, cap.page, cap.shapes, box, cap.pages);
      // giữ lại dữ liệu để đổi viền biển / gộp chi tiết
      const res = R.analyzeFull(cap, m.S, sampler);
      bien = res.signs; cur = 0;
      for (const b of bien) { b.A.plateRgb = b.plateRgb; R.defaults(b.A, m.loai, m.kho, m.S); }
      A = bien[0].A; store = { ...res.store, cands: bien[0].cands, plateIdx: 0 };
      await sendAnalysis();
    } else if (m.type === "bien") { // chuyển sang xem biển khác trong file
      applyAssign(m.assign); A.nenMat = m.nenMat;
      cur = Math.max(0, Math.min(bien.length - 1, m.idx)); A = bien[cur].A; A.nenMat = m.nenMat;
      store.cands = bien[cur].cands; store.plateIdx = bien[cur].plateIdx;
      await sendAnalysis();
    } else if (m.type === "bienOn") {
      if (bien[m.idx]) bien[m.idx].on = !!m.on;
    } else if (m.type === "plate") {
      prog("Đang tách lại theo viền mới…", 0.3);
      store.plateIdx = m.idx;
      A = R.buildElements(store.cands[m.idx].g, store.shapes, store.runs, cap, m.S);
      A.plateRgb = R.toHex(store.cands[m.idx].rgb);
      R.defaults(A, m.loai, m.kho, m.S);
      await sendAnalysis();
    } else if (m.type === "defaults") {
      for (const b of bien.length ? bien : [{ A }]) { b.A.nenMat = null; R.defaults(b.A, m.loai, m.kho, m.S); }
      post("assign", { els: A.els.map((e) => ({ id: e.id, nhom: e.nhom, mat: e.mat, dem: e.dem })), nenMat: A.nenMat });
    } else if (m.type === "plateEl") { // "Đặt làm viền biển": lấy viền ngoài của chi tiết đang chọn
      applyAssign(m.assign);
      const el = A.els.find((e) => e.id === m.id); if (!el) return;
      prog("Đang tách lại theo viền mới…", 0.3);
      const plate = G.outerOnly(el.g);
      A = R.buildElements(plate, store.shapes, store.runs, cap, m.S);
      A.plateRgb = R.toHex(el.rgb); store.plateIdx = -1;
      R.defaults(A, m.loai, m.kho, m.S);
      await sendAnalysis();
    } else if (m.type === "merge") {
      applyAssign(m.assign);
      const ids = new Set(m.ids); const sel = A.els.filter((e) => ids.has(e.id)); if (sel.length < 2) return;
      const keep = Object.assign({}, sel[0]);
      keep.src = sel.map((e) => e); // giữ bản gốc để Tách trả lại đúng như trước
      keep.parts = sel.flatMap((e) => e.parts); keep.g = G.union(...sel.map((e) => e.g)); keep.a = G.area(keep.g); keep.b = G.bounds(keep.g);
      keep.name = sel.map((e) => e.name).join(" + ").slice(0, 60); if (sel.some((e) => e.kind === "text")) keep.kind = "text";
      A.els = A.els.map((e) => (e === sel[0] ? keep : e)).filter((e) => e === keep || !ids.has(e.id));
      for (const e of A.els) if (ids.has(e.parent)) e.parent = keep.id;
      await sendAnalysis();
    } else if (m.type === "split") {
      applyAssign(m.assign);
      let nNew = 0;
      for (const id of m.ids) {
        const e = A.els.find((x) => x.id === id); if (!e) continue;
        const pieces = splitEl(e); if (pieces.length < 2) continue;
        for (const x of A.els) if (x.parent === e.id) { // chi tiết con theo mảnh chứa nó
          const host = pieces.find((p) => G.area(G.inter(x.g, p.g)) > 0.5 * x.a); x.parent = host ? host.id : pieces[0].id; }
        A.els.splice(A.els.indexOf(e), 1, ...pieces); nNew += pieces.length - 1;
      }
      if (!nNew) { post("note", { msg: "Chi tiết đang chọn là 1 mảng liền, không tách được." }); return; }
      await sendAnalysis();
    } else if (m.type === "file") { // tải 1 file lẻ từ gói vừa dựng
      const f = lastFiles && lastFiles.find(([n]) => n === m.path); if (!f) return;
      const type = /\.tif$/i.test(m.path) ? "image/tiff" : /\.dxf$/i.test(m.path) ? "application/dxf" : "text/plain;charset=utf-8";
      post("file", { name: m.path.split("/").pop(), blob: new Blob([f[1]], { type }) });
    } else if (m.type === "allFiles") { // gửi cả gói sang thư mục máy xưởng
      if (!lastFiles) return;
      post("allFiles", { ma: lastMa, files: lastFiles.map(([n, d]) => ({ path: n, blob: new Blob([d]) })) });
    } else if (m.type === "zipGroup") { // tải cả 1 nhóm máy (.zip)
      if (!lastFiles) return;
      const zip = new self.JSZip(), dir = zip.folder(`${lastMa}_${m.folder}`);
      for (const [n, d] of lastFiles) if (n.startsWith(m.folder + "/")) dir.file(n.slice(m.folder.length + 1), d);
      post("file", { name: `${lastMa}_${m.folder}.zip`, blob: await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } }) });
    } else if (m.type === "build" && vay) {
      await buildVay(m);
    } else if (m.type === "build") {
      applyAssign(m.assign);
      const lam = (bien.length ? bien : [{ A, qty: 1, on: true }]).filter((b) => b.on);
      if (!lam.length) throw new Error("Chưa chọn biển nào để làm");
      for (const b of lam) b.A.nenMat = m.nenMat;
      const nhieu = lam.length > 1;
      const out = await R.buildNhieu(lam.map((b) => ({ A: b.A, qty: b.qty })), m.loai, m.kho, m.S, m.ma, async (msg, p) => { prog(msg, 0.05 + 0.8 * p); await new Promise((r) => setTimeout(r, 0)); });
      prog("Đang vẽ ảnh mô phỏng…", 0.88);
      const sheetPngs = [];
      for (const sh of out.sheets) {
        const png = await drawSheet(sh); sheetPngs.push({ mat: sh.mat, path: `${R.nhomOf(sh.mat)}/${m.ma}_${sh.mat.replace(/\s+/g, "-").replace(/\+/g, "")}.dxf`, png, w: sh.w, h: sh.h, n: sh.n, du: sh.du, gap: sh.gap, gom: sh.gom, nhom: R.nhomOf(sh.mat) });
      }
      const printPngs = [];
      for (const p of out.prints) {
        const cv = new OffscreenCanvas(p.prev.w, p.prev.h);
        cv.getContext("2d").putImageData(new ImageData(p.prev.rgba, p.prev.w, p.prev.h), 0, 0);
        const vc = new OffscreenCanvas(p.vienPrev.w, p.vienPrev.h);
        vc.getContext("2d").putImageData(new ImageData(p.vienPrev.rgba, p.vienPrev.w, p.vienPrev.h), 0, 0);
        printPngs.push({ ten: p.ten, W: p.W, H: p.H, png: await cv.convertToBlob({ type: "image/png" }), vienPath: p.vienPath, vienPng: await vc.convertToBlob({ type: "image/png" }) });
      }
      const tp = nhieu ? await ghepNgang(await Promise.all(lam.map((b) => renderThanhPham(m.loai, m.S, b.A))), lam.map((b, i) => `Biển ${i + 1}${b.qty > 1 ? " ×" + b.qty : ""}`)) : await renderThanhPham(m.loai, m.S, lam[0].A);
      prog("Đang vẽ phiếu sản xuất…", 0.91);
      const prs = printPngs.map((p) => Object.assign(p, { path: `04_IN_UV/${m.ma}_${p.ten}_2-MAU_CMYK-SpotTrang_300dpi.tif` }));
      const ranh = m.loai === "led" && m.S.ranhMau ? m.S.ranhMau.ten : null;
      // nhiều biển: mỗi biển 1 trang A4 (chi tiết + lắp ráp riêng, file cắt chung), ghép thành 1 phiếu
      const phieuPages = [];
      for (const [i, b] of out.bien.entries()) {
        const tag = `B${i + 1}-`;
        phieuPages.push(await renderPhieuSX({ A: b.A, loai: m.loai, S: m.S, ma: m.ma, kh: m.kh, out, ranh, ngay: m.ngay,
          sheets: sheetPngs, prints: nhieu ? prs.filter((p) => p.ten.startsWith(tag)) : prs,
          ...(nhieu ? { notes: b.notes, bienLbl: `Biển ${i + 1}/${out.bien.length}${b.qty > 1 ? ` · SL ${b.qty}` : ""}`, tag } : {}) }));
      }
      const phieuPng = phieuPages.length > 1 ? await ghepDoc(phieuPages) : phieuPages[0];
      prog("Đang nén gói .zip…", 0.94);
      const zip = new self.JSZip();
      const root = zip.folder(m.ma);
      for (const [n, d] of out.zipFiles) root.file(n, d);
      for (const s of sheetPngs) root.file(`xem-truoc/${m.ma}_${s.mat.replace(/\s+/g, "-").replace(/\+/g, "")}.png`, s.png);
      for (const p of printPngs) { root.file(`xem-truoc/${m.ma}_IN_${p.ten}.png`, p.png); root.file(`xem-truoc/${m.ma}_IN_${p.ten}_VIEN-DEN.png`, p.vienPng); }
      root.file(`xem-truoc/${m.ma}_thanh-pham.png`, tp);
      root.file(`${m.ma}_PHIEU-SAN-XUAT.png`, phieuPng);
      if (nhieu) phieuPages.forEach((p, i) => root.file(`${m.ma}_PHIEU-SAN-XUAT_B${i + 1}.png`, p));
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      lastFiles = out.zipFiles; lastMa = m.ma;
      const files = out.zipFiles.map(([n, d]) => ({ path: n, size: typeof d === "string" ? d.length : d.byteLength }));
      const khoTxt = lam.map((b) => `${(b.A.PB[2] - b.A.PB[0]).toFixed(0)} × ${(b.A.PB[3] - b.A.PB[1]).toFixed(0)} mm${b.qty > 1 ? " ×" + b.qty : ""}`).join(" + ");
      post("built", { zip: blob, sheets: sheetPngs, phieu: out.phieu, prints: prs, thanhPham: tp, phieuPng, phieuPages, khoTxt, nBien: lam.reduce((t, b) => t + b.qty, 0), files });
    }
  } catch (err) {
    post("error", { msg: String(err && err.message || err) });
  }
};

const COL = (m) => m.includes("trắng sữa 2") ? "#f6f6f0" : m.includes("trong 3") ? "#cdeaf3" : m.includes("trong 5") ? "#a8d8ea" : m.includes("cháo 3") ? "#faeec8" : m.includes("cháo 5") ? "#f0dda6" :
  /gương vàng|vàng gương|vàng xước|xước vàng/.test(m) ? "#dcbd66" : /bạc/.test(m) ? "#c4c5cb" : /đen/.test(m) ? "#262626" : /đỏ/.test(m) ? "#e2252b" : /vàng/.test(m) ? "#ffe100" : /xanh/.test(m) ? "#4caf3c" : "#ffffff";
// Ảnh ghép thành phẩm: nền theo vật liệu nền, chi tiết nổi tô màu vật liệu (in UV thì giữ màu thiết kế),
// chi tiết in UV lên nền giữ màu thiết kế, có bóng đổ nhẹ cho chi tiết nổi.
async function renderThanhPham(loai, S, A) {
  const s = 4, PB = A.PB, pad = 6, W = Math.ceil((PB[2] - PB[0]) * s) + pad * 2, H = Math.ceil((PB[3] - PB[1]) * s) + pad * 2;
  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  const path = (g) => { const p = new Path2D(); for (const r of g) { r.forEach((q, i) => { const x = (q.X / G.SC - PB[0]) * s + pad, y = (q.Y / G.SC - PB[1]) * s + pad; i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); } return p; };
  c.fillStyle = COL(A.nenMat || ""); c.fill(path(A.plate), "evenodd");
  const drawEl = (e) => {
    const noi = e.nhom === "noi" || e.nhom === "panel";
    if (noi) { c.save(); c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 6; c.shadowOffsetX = 3; c.shadowOffsetY = 4; }
    if (noi && !/in UV/.test(e.mat)) { c.fillStyle = COL(e.mat); c.fill(path(e.g), "evenodd"); }
    else for (const p of e.parts) { c.fillStyle = R.toHex(p.rgb); c.fill(path(p.g), "evenodd"); }
    if (noi) c.restore();
  };
  const used = A.els.filter((e) => e.nhom !== "bo");
  for (const e of used.filter((e) => e.nhom === "in")) drawEl(e);
  for (const e of used.filter((e) => e.nhom === "panel")) drawEl(e);
  for (const e of used.filter((e) => e.nhom === "noi")) drawEl(e);
  const LO = loai === "re" ? S.loRe : S.loTrung, d = S.loCachMep;
  if (!(loai === "re" && S.khongKhoan)) for (const [x, y] of [[PB[0] + d, PB[1] + d], [PB[2] - d, PB[1] + d], [PB[0] + d, PB[3] - d], [PB[2] - d, PB[3] - d]]) {
    c.beginPath(); c.arc((x - PB[0]) * s + pad, (y - PB[1]) * s + pad, (LO / 2) * s, 0, 7); c.fillStyle = "#9aa0a6"; c.fill(); c.strokeStyle = "#555"; c.lineWidth = 1; c.stroke();
  }
  return await cv.convertToBlob({ type: "image/png" });
}
// ---------- biển vẫy ----------
const vayPath = (g, ox, oy, s) => { const p = new Path2D(); for (const r of g) { r.forEach((q, i) => { const x = (q.X / G.SC - ox) * s, y = (q.Y / G.SC - oy) * s; i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); } return p; };
async function vayBmp() { // ảnh thiết kế đã vẽ (nền trong suốt), thu nhỏ tối đa 1400px
  if (vay.bmp) return vay.bmp;
  const r = vay.pt.prev, im = new ImageData(r.W, r.H);
  for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) { const o = y * r.st + x * r.nc, d = (y * r.W + x) * 4, a = r.px[o + 3];
    if (a) { im.data[d] = Math.min(255, (r.px[o] * 255) / a); im.data[d + 1] = Math.min(255, (r.px[o + 1] * 255) / a); im.data[d + 2] = Math.min(255, (r.px[o + 2] * 255) / a); im.data[d + 3] = a; } }
  vay.bmp = await createImageBitmap(im); return vay.bmp;
}
async function sendVay() {
  const o = vay.opt, dc = (vay.dc = V.vayDuongCat(vay.pt.fg, o)), box = vay.pt.box, bmp = await vayBmp();
  if (!dc.pieces.length) throw new Error("Không tìm thấy hình nào để cắt (thử bỏ tích “Bỏ nền trắng của ảnh”)");
  const sc = Math.min(1400 / (box[2] - box[0]), 1000 / (box[3] - box[1])), W = Math.ceil((box[2] - box[0]) * sc), H = Math.ceil((box[3] - box[1]) * sc);
  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  const cut = vayPath(dc.cut, box[0], box[1], sc), fg = vayPath(dc.fgG, box[0], box[1], sc);
  if (+o.vien > 0) { c.fillStyle = o.mauVien || "#ffffff"; c.fill(cut, "evenodd"); }
  c.save(); if (+o.vien > 0 && (o.mauVien || "#ffffff").toLowerCase() !== "#ffffff") c.clip(fg, "evenodd"); else c.clip(cut, "evenodd");
  c.drawImage(bmp, 0, 0, W, H); c.restore();
  c.lineWidth = 2; c.strokeStyle = "#e4141e"; c.setLineDash([]); c.stroke(cut);
  dc.pieces.forEach((p, i) => { const x = (p.b[0] - box[0]) * sc, y = (p.b[1] - box[1]) * sc; c.beginPath(); c.arc(x + 14, y + 14, 13, 0, 7); c.fillStyle = "#106030"; c.fill();
    c.fillStyle = "#fff"; c.font = "800 15px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(i + 1), x + 14, y + 15); });
  const png = await cv.convertToBlob({ type: "image/png" });
  const PB = G.bounds(dc.cut);
  post("analysis", { vay: { opt: o, dpiGoc: vay.dpiGoc, dpiAnh: vay.dpiAnh, pieces: dc.pieces.map((p) => ({ w: p.b[2] - p.b[0], h: p.b[3] - p.b[1], a: p.a })) }, PB, VB: box, els: [], plateCands: [], plateIdx: 0, bien: [], png, nImg: cap.images.length, nText: cap.glyphs.length });
}
async function buildVay(m) {
  const o = { ...vay.opt, dpi: vay.dpiGoc }, dc = vay.dc, nhieu = dc.pieces.length > 1, zipFiles = [], sheets = [], tps = [];
  const mat = `Fomex ${o.day}`, mau = (o.mauVien || "#ffffff").toLowerCase();
  const L = [`PHIẾU BÓC TÁCH — ${m.ma} · Biển vẫy cầm tay`, `Vật liệu: ${mat} trắng · in UV CMYK (không lót trắng) · cắt bế theo viền`,
    `Viền ${+o.vien ? o.vien + "mm quanh phần in" : "trùng mép phần in"}${+o.vien ? ` · màu viền ${mau === "#ffffff" ? "trắng (không in)" : mau}` : ""}`,
    `File in ${o.dpi}dpi${vay.dpiAnh && vay.dpiAnh < 100 ? ` — CẢNH BÁO: ảnh gốc trong file chỉ ~${Math.round(vay.dpiAnh)}dpi, in ra có thể mờ` : ""}`, ""];
  for (const [i, p] of dc.pieces.entries()) {
    prog(`Đang dựng file in biển ${i + 1}/${dc.pieces.length}…`, 0.05 + (0.8 * i) / dc.pieces.length);
    await new Promise((r) => setTimeout(r, 0));
    const x = V.vayXuat(mupdf, cap, p.g, dc.fgG, o), tag = nhieu ? `_B${i + 1}` : "";
    const dxfPath = `05_CAT_FOMEX/${m.ma}${tag}_CAT-BE_${mat.replace(/\s+/g, "-")}.dxf`, tifPath = `04_IN_UV/${m.ma}${tag}_IN-UV_CMYK_${x.dpi}dpi.tif`;
    zipFiles.push([dxfPath, x.dxf], [tifPath, x.tif]);
    const cv = new OffscreenCanvas(x.prev.w, x.prev.h); cv.getContext("2d").putImageData(new ImageData(x.prev.rgba, x.prev.w, x.prev.h), 0, 0);
    const png = await cv.convertToBlob({ type: "image/png" }); tps.push(png);
    const w = p.b[2] - p.b[0], h = p.b[3] - p.b[1];
    sheets.push({ mat: `${mat} · Biển ${i + 1}`, path: dxfPath, tif: tifPath, png, w, h, n: 1, du: 0, gap: 0, gom: [], nhom: "05_CAT_FOMEX", dpi: x.dpi, khung: [x.wmm, x.hmm], chuVi: x.chuVi });
    L.push(`BIỂN ${i + 1}: khổ cắt ${w.toFixed(0)} × ${h.toFixed(0)} mm · đường cắt dài ${(x.chuVi / 1000).toFixed(2)} m`,
      `  In: ${tifPath} (${x.W}×${x.H}px, khung ${x.wmm.toFixed(1)} × ${x.hmm.toFixed(1)} mm)`,
      `  Cắt: ${dxfPath} — lớp CAT = đường cắt, lớp KHUNG-FILE-IN = khung file in (cùng gốc để cắt khớp hình in)`, "");
  }
  L.push("CÁCH LÀM: in UV file in lên tấm fomex → đặt khung KHUNG-FILE-IN của file cắt trùng khung in → cắt theo lớp CAT → dán cán cầm → KCS.");
  zipFiles.push([`${m.ma}_phieu-boc-tach.txt`, L.join("\r\n")]);
  prog("Đang vẽ phiếu sản xuất…", 0.9);
  const tp = nhieu ? await ghepNgang(tps, sheets.map((s, i) => `Biển ${i + 1}`)) : tps[0];
  const phieuPng = await renderPhieuVay({ ma: m.ma, kh: m.kh, ngay: m.ngay, opt: o, sheets, dpiAnh: vay.dpiAnh, mat });
  prog("Đang nén gói .zip…", 0.94);
  const zip = new self.JSZip(), root = zip.folder(m.ma);
  for (const [n, d] of zipFiles) root.file(n, d);
  for (const [i, s] of sheets.entries()) root.file(`xem-truoc/${m.ma}${nhieu ? "_B" + (i + 1) : ""}_in-va-duong-cat.png`, s.png);
  root.file(`${m.ma}_PHIEU-SAN-XUAT.png`, phieuPng);
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  lastFiles = zipFiles; lastMa = m.ma;
  const files = zipFiles.map(([n, d]) => ({ path: n, size: typeof d === "string" ? d.length : d.byteLength }));
  post("built", { vay: true, zip: blob, sheets, phieu: L, prints: [], thanhPham: tp, phieuPng, phieuPages: [phieuPng], files,
    khoTxt: sheets.map((s) => `${s.w.toFixed(0)} × ${s.h.toFixed(0)} mm`).join(" + "), nBien: sheets.length });
}
// ghép ảnh: thành phẩm các biển nằm ngang (có nhãn), trang phiếu xếp dọc
async function ghepNgang(blobs, nhan) {
  const bm = await Promise.all(blobs.map((b) => createImageBitmap(b))), gap = 60, top = 70;
  const H = Math.max(...bm.map((b) => b.height)) + top, W = bm.reduce((t, b) => t + b.width, 0) + gap * (bm.length - 1);
  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d"); let x = 0;
  c.font = '800 44px "Segoe UI", Arial, sans-serif'; c.fillStyle = "#106030"; c.textBaseline = "middle";
  bm.forEach((b, i) => { c.fillText(nhan[i], x + 6, top / 2); c.drawImage(b, x, top); x += b.width + gap; });
  return await cv.convertToBlob({ type: "image/png" });
}
async function ghepDoc(blobs) {
  const bm = await Promise.all(blobs.map((b) => createImageBitmap(b)));
  const W = Math.max(...bm.map((b) => b.width)), H = bm.reduce((t, b) => t + b.height, 0);
  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d"); let y = 0;
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  for (const b of bm) { c.drawImage(b, 0, y); y += b.height; }
  return await cv.convertToBlob({ type: "image/png" });
}
async function drawSheet(sh) {
  const s = Math.min(3, 1600 / Math.max(sh.w, 1)), pad = 6;
  const W = Math.ceil(sh.w * s) + pad * 2, H = Math.ceil(sh.h * s) + pad * 2;
  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  c.fillStyle = "#ffffff"; c.fillRect(0, 0, W, H);
  c.fillStyle = COL(sh.mat); c.strokeStyle = "#3a3a3a"; c.lineWidth = 1;
  for (const g of sh.placed) { const p = new Path2D(); for (const r of g) { r.forEach((q, i) => { const x = pad + (q.X / G.SC) * s, y = pad + (q.Y / G.SC) * s; i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); } c.fill(p, "evenodd"); c.stroke(p); }
  return await cv.convertToBlob({ type: "image/png" });
}
post("ready", {}); // báo đã nạp xong (worker phân tích trước chờ tín hiệu này rồi mới gửi file)
