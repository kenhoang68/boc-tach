// Web Worker: đọc file, phân tích, dựng file sản xuất — chạy nền để giao diện không đơ.
import { ghiChu } from "./ghichu.js";
import { doanLoaiCT } from "./tiendo.js";
import { apVatLieu } from "./vlghi.js";
import "../lib/clipper.js";
import "../lib/jszip.min.js";
import * as mupdf from "../lib/mupdf.js";
import * as G from "./geom.js";
import { capture, sampleShadeColors } from "./capture.js";
import * as R from "./rules.js";
import { renderPhieuSX, renderPhieuVay, renderPhieuQR } from "./phieusx.js";
import * as V from "./vay.js";
import * as Q from "./qr.js";
import * as O from "./out.js";
import { xep, xepCat } from "./xep.js";
import { lamNetPdf, dauAnh } from "./lamnet.js";
import { moAI } from "./ai.js";
import { timAnhThat, veAnh } from "./anh.js";

G.setClipper(self.ClipperLib);
let cap = null, A = null, store = null, lastFiles = null, lastMa = "";
let qr = null; // QR để bàn: { an: phân tích, opt }
let vay = null; // biển vẫy: { pt: phần in đã tách, opt, dc: đường cắt, bmp: ảnh xem trước }
let bien = [], cur = 0; // nhiều biển trong 1 file: mỗi biển 1 bộ chi tiết riêng, A = biển đang xem
const post = (type, data, tr) => self.postMessage({ type, ...data }, tr || []);
const prog = (msg, p) => post("prog", { msg, p });

function simplify(g, tol = 0.15) {
  const out = self.ClipperLib.Clipper.CleanPolygons(g, tol * G.SC);
  return out.filter((p) => p.length >= 3).map((p) => p.map((q) => [q.X / G.SC, q.Y / G.SC]));
}
// độ nét ảnh trong 1 chi tiết: dpi gốc (thấp nhất), moi = dpi sau khi làm nét, ly = lý do giữ nguyên. Không có ảnh (vector) → null
function netView(e) {
  const ds = [...new Set(e.parts.filter((p) => p.anh).map((p) => p.anh.idx))].map((i) => { const b = cap.images[i]; return { px: b.px, dpi: (b.px[0] / (b[2] - b[0])) * 25.4, ...((cap.net && cap.net.get(i)) || {}) }; });
  if (!ds.length) return null;
  const x = ds.sort((p, q) => p.dpi * (p.S || 1) - q.dpi * (q.S || 1))[0];
  const S = Math.min(4, Math.floor(4000 / Math.max(...x.px))); // mức phóng của lamNetPdf
  return { dpi: Math.round(x.dpi), dich: Math.min(300, Math.round(x.dpi * S)), moi: x.S ? Math.round(x.dpi * x.S) : 0, ly: x.ly || "" };
}
// làm nét ngay trên file đang mở (giữ nguyên nhóm/vật liệu/viền cắt). idxs: chỉ các ảnh này; không có = mọi ảnh thật
async function lamNetTaiCho(idxs, onTick) {
  if (!cap.dau) { // dấu nhận dạng từng ảnh thật trên biển, theo đúng thứ tự lúc đọc file
    cap.dau = new Map(); let i = 0, mask = 0; // ảnh trong mặt nạ mờ không tính, giống capture.js
    const dev = new mupdf.Device({ beginMask() { mask++; }, endMask() { mask--; }, fillImage(im) { if (mask) return; const k = i++; if (cap.images[k] && cap.images[k].that) cap.dau.set(k, dauAnh(im)); } });
    for (const pg of cap.pages) pg.page.run(dev, mupdf.Matrix.identity); dev.close();
  }
  cap.net = cap.net || new Map();
  let ai = null, loiAI = "";
  try { ai = await moAI(); } catch (e) { loiAI = String(e.message || e); }
  const can = idxs && new Set(idxs.map((i) => cap.dau.get(i)));
  const r = await lamNetPdf(mupdf, cap.doc, cap.images, { chiAnhThat: true, chi: can ? (d) => can.has(d) : null, ai, onTick,
    sau: (d, kq) => { for (const [k, v] of cap.dau) if (v === d) { cap.net.set(k, kq); if (kq.S) for (const b of bien.length ? bien : [{ A }]) for (const e of b.A.els) for (const p of e.parts) if (p.anh && p.anh.idx === k) p.anh.ras = null; } } });
  return { lam: r.lam, bo: r.bo, loiAI };
}
const anhEls = () => A.els.map((e) => ({ id: e.id, anh: netView(e) }));
function elView(e) {
  return { anh: netView(e), id: e.id, kind: e.kind, name: e.name, a: e.a, b: e.b, rgb: R.toHex(e.rgb), multi: e.multi, metal: e.metal, isNumber: e.isNumber, chinh: !!e.chinh, doan: !!e.doan, vai: e.vai || "", matCu: e.matCu || "",
    parent: e.parent, inFrame: e.inFrame, rings: simplify(e.g), nhom: e.nhom, mat: e.mat, dem: e.dem, loD: e.loD, tran: R.nhoRa(A, e), phu: R.mauPhu(e).map((p) => ({ hex: p.hex, a: p.a })) };
}
async function renderPreview() { // ảnh biển (mọi chi tiết đúng màu) để hiển thị
  const s = 3, PB = A.VB, W = Math.ceil((PB[2] - PB[0] + 8) * s), H = Math.ceil((PB[3] - PB[1] + 8) * s);
  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  const path = (g) => { const p = new Path2D(); for (const r of g) { r.forEach((q, i) => { const x = (q.X / G.SC - PB[0] + 4) * s, y = (q.Y / G.SC - PB[1] + 4) * s; i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); } return p; };
  c.fillStyle = A.plateRgb || "#c9cbd0"; c.fill(path(A.plate), "evenodd");
  for (const e of A.els) for (const p of e.parts) { if (p.anh) await veAnhLen(c, p.anh, PB[0] - 4, PB[1] - 4, s, 0, path(A.plate)); else { c.fillStyle = R.toHex(p.rgb); c.fill(path(p.g), "evenodd"); } }
  return await cv.convertToBlob({ type: "image/png" });
}
// vẽ ảnh thật lên canvas (đúng vị trí, nền trong suốt), cắt theo khung biển
async function veAnhLen(c, a, ox, oy, s, pad, khung) {
  const r = veAnh(mupdf, cap, a.idx, a.box, s), im = new ImageData(r.W, r.H);
  for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) { const o = y * r.st + x * 4, d = (y * r.W + x) * 4, al = r.px[o + 3];
    if (al) { im.data[d] = (r.px[o] * 255) / al; im.data[d + 1] = (r.px[o + 1] * 255) / al; im.data[d + 2] = (r.px[o + 2] * 255) / al; im.data[d + 3] = al; } }
  const bmp = await createImageBitmap(im);
  c.save(); if (khung) c.clip(khung, "evenodd"); c.drawImage(bmp, (a.box[0] - ox) * s + pad, (a.box[1] - oy) * s + pad); c.restore();
}
// gán nhóm / vật liệu / đệm / tên người dùng đã chỉnh trên giao diện
function applyAssign(assign) {
  if (!assign) return;
  for (const a of assign) { const e = A.els.find((x) => x.id === a.id); if (e) Object.assign(e, { nhom: a.nhom, mat: a.mat, dem: a.dem, loD: a.loD, chinh: a.chinh, doan: a.doan, name: a.name || e.name }); }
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
let loaiNay = "", ghiSale = [], khoTam = [], donCty = false; // ghi chú sale trong file đang mở · tên tấm trong Kho
// gán mặc định theo loại biển rồi áp vật liệu sale ghi trong file
function macDinh(A, m) { loaiNay = m.loai; A.congTy = donCty; if (m.khoTam) khoTam = m.khoTam; R.defaults(A, m.loai, m.kho, m.S); A.vlGhi = ghiSale.length ? apVatLieu(A, m.loai, m.kho, khoTam, ghiSale, m.S) : null; }
const mm = (g) => g.map((p) => p.map((q) => [q.X / G.SC, q.Y / G.SC]));
const deView = () => { const d = R.vienDe(A, loaiNay); const t = R.tamNen(A, loaiNay); return { deRings: mm(d.g), DB: d.b, nen: t && { rings: mm(t.g), b: t.b, a: t.a } }; }; // viền đế ngoài cùng
let cheGop = "auto";
function tachBien(m, che) {
  const res = R.analyzeFull(cap, m.S, (box) => sampleShadeColors(mupdf, cap.page, cap.shapes, box, cap.pages), { gop: che });
  cheGop = che; bien = res.signs; cur = 0; // giữ lại dữ liệu để đổi viền biển / gộp chi tiết
  for (const b of bien) { b.A.plateRgb = b.plateRgb; macDinh(b.A, m); }
  A = bien[0].A; store = { ...res.store, cands: bien[0].cands, plateIdx: 0 };
}
async function sendAnalysis() {
  A.VB = G.bounds(G.union(A.plate, ...A.els.filter((e) => e.kind !== "screw").map((e) => e.g)));
  const png = await renderPreview();
  if (bien[cur]) { bien[cur].A = A; bien[cur].plateIdx = store.plateIdx; }
  const bienV = bien.map((b) => { const k = R.vienDe(b.A, loaiNay).b; return { w: k[2] - k[0], h: k[3] - k[1], tw: b.A.PB[2] - b.A.PB[0], th: b.A.PB[3] - b.A.PB[1], n: b.A.els.length, qty: b.qty, on: b.on }; });
  post("analysis", { gop: { che: cheGop, ghep: (bien[cur] && bien[cur].ghep) || 0, kich: store && store.kich && store.kich.length > 1 ? store.kich : [] }, vlGhi: A.vlGhi || null, plateRings: mm(A.plate), ...deView(), bien: bienV, cur, PB: A.PB, VB: A.VB, els: A.els.map(elView), plateCands: store.cands.map((c) => ({ w: c.b[2] - c.b[0], h: c.b[3] - c.b[1] })), plateIdx: store.plateIdx, nenMat: A.nenMat, png, nImg: cap.images.filter((b) => !b.that).length, nAnh: cap.images.filter((b) => b.that).length, nText: cap.glyphs.length });
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "open") {
      prog("Đang đọc file thiết kế…", 0.05);
      cap = capture(mupdf, new Uint8Array(m.bytes));
      if (m.doan) { // mở file mới: đọc ghi chú sale rồi mới chốt loại biển
        const ghi = (ghiSale = ghiChu(cap)), tu = doanLoaiCT(m.doan.don, { ...m.doan, ghi }), o = m.doan.don || {}; donCty = R.laCongTy([o.spec, o.product, ...(o.items || []).map((x) => x.name), m.doan.tenFile, ...ghi].filter(Boolean).join(" ; ")); if (tu.loai) m.loai = tu.loai;
        post("loai", { loai: m.loai, tu, ghi });
      }
    }
    if (m.type === "open" && m.loai === "qr") {
      A = null; bien = []; vay = null;
      sampleShadeColors(mupdf, cap.page, cap.shapes, cap.pageBox, cap.pages);
      prog("Đang tách mặt QR, chi tiết gương…", 0.4);
      const an = Q.qrPhanTich(cap, m.fileName || "");
      qr = { an, o: m.qr || {} };
      await sendQR();
    } else if (m.type === "qrOpt") {
      qr.o = { ...m.qr }; await sendQR();
    } else if (m.type === "open" && m.loai === "vay") {
      qr = null;
      A = null; bien = [];
      prog("Đang tách hình khỏi nền…", 0.4);
      const opt = { ...V.VAY_SET, ...(m.vay || {}) };
      vay = { opt, pt: V.vayPhanTich(mupdf, cap, opt), dpiGoc: V.dpiGoc(cap), dpiAnh: V.dpiAnh(cap) };
      await sendVay();
    } else if (m.type === "lamNet") { // làm nét mọi ảnh mờ trong phần in (logo + hình vẽ/chibi) rồi gửi file mới về để đọc lại
      prog("Đang mở AI làm nét ảnh (lần đầu tải khoảng 30MB)…", 0.05);
      let ai = null, loiAI = "";
      try { ai = await moAI(); } catch (e) { loiAI = String(e.message || e); }
      const r = await lamNetPdf(mupdf, cap.doc, cap.images, { chiAnhThat: !vay && !qr, ai, onTick: async (p, msg) => { prog(msg, 0.1 + 0.85 * p); await new Promise((z) => setTimeout(z, 0)); } });
      const buf = r.bytes ? r.bytes.buffer : null;
      post("lamNet", { bytes: buf, lam: r.lam, bo: r.bo, ep: ai ? ai.ep : "", loiAI }, buf ? [buf] : []);
    } else if (m.type === "vayOpt") { // đổi viền / màu / nền: chỉ tính lại đường cắt (đổi cách bỏ nền thì tách lại)
      const o = vay.opt, n = { ...o, ...m.vay };
      if (n.boNenTrang !== o.boNenTrang || n.nguong !== o.nguong) { prog("Đang tách lại hình…", 0.4); vay.pt = V.vayPhanTich(mupdf, cap, n); vay.bmp = null; }
      vay.opt = n; await sendVay();
    } else if (m.type === "open") {
      vay = null; qr = null;
      prog("Đang tách chi tiết…", 0.3);
      cap.anhThat = timAnhThat(mupdf, cap); // ảnh thật cần in (khác ảnh hiệu ứng mockup)
      tachBien(m, "auto");
      await sendAnalysis();
    } else if (m.type === "gopBien") { // người bóc tách báo app nhận sai số biển: "mot" = tất cả là 1 biển, "tach" = mỗi tấm 1 biển
      prog(m.che === "mot" ? "Đang gộp thành 1 biển…" : "Đang tách riêng từng tấm…", 0.3);
      tachBien(m, m.che);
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
      A = R.buildElements(store.cands[m.idx].g, store.shapes, store.runs, cap, m.S, store.cands[m.idx].ghep);
      A.plateRgb = R.toHex(store.cands[m.idx].rgb); A.platePhang = store.cands[m.idx].kind === "fill";
      macDinh(A, m);
      await sendAnalysis();
    } else if (m.type === "defaults") {
      for (const b of bien.length ? bien : [{ A }]) { b.A.nenMat = null; macDinh(b.A, m); }
      post("assign", { els: A.els.map((e) => ({ id: e.id, nhom: e.nhom, mat: e.mat, dem: e.dem, loD: e.loD, chinh: !!e.chinh, doan: !!e.doan, vai: e.vai || "", matCu: e.matCu || "" })), nenMat: A.nenMat, vlGhi: A.vlGhi, ...deView() });
    } else if (m.type === "vien") { // đổi nhóm chi tiết nhô ra ngoài → tính lại viền đế
      applyAssign(m.assign); loaiNay = m.loai; post("vien", deView());
    } else if (m.type === "plateEl") { // "Đặt làm viền biển": lấy viền ngoài của chi tiết đang chọn
      applyAssign(m.assign);
      const el = A.els.find((e) => e.id === m.id); if (!el) return;
      prog("Đang tách lại theo viền mới…", 0.3);
      const plate = G.outerOnly(el.g);
      A = R.buildElements(plate, store.shapes, store.runs, cap, m.S);
      A.plateRgb = R.toHex(el.rgb); A.platePhang = el.parts.every((p) => p.kind === "fill"); store.plateIdx = -1;
      macDinh(A, m);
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
    } else if (m.type === "netEl") { // nút "Làm nét ảnh" dưới 1 chi tiết: chỉ làm ảnh của chi tiết đó
      applyAssign(m.assign);
      const e = A.els.find((x) => x.id === m.id), ids = e ? [...new Set(e.parts.filter((p) => p.anh).map((p) => p.anh.idx))] : [];
      let r = { lam: [], bo: [], loiAI: "" };
      try { if (ids.length) r = await lamNetTaiCho(ids, async (p, msg) => { post("netTick", { id: m.id, msg }); await new Promise((z) => setTimeout(z, 0)); }); }
      finally { post("netEl", { id: m.id, loiAI: r.loiAI, els: anhEls(), png: r.lam.length ? await renderPreview() : null }); }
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
    } else if (m.type === "build" && qr) {
      await buildQR(m);
    } else if (m.type === "build" && vay) {
      await buildVay(m);
    } else if (m.type === "build") {
      applyAssign(m.assign);
      const lam = (bien.length ? bien : [{ A, qty: 1, on: true }]).filter((b) => b.on);
      if (!lam.length) throw new Error("Chưa chọn biển nào để làm");
      for (const b of lam) { b.A.nenMat = m.nenMat; b.A.ghiSale = b === lam[0] ? ghiSale : null; }
      if (bien.length) bien.forEach((b, i) => { b.A.nguon = (m.nguon || [])[i] || null; }); // bộ ốp nguồn thợ chọn cho từng biển
      // tự làm nét ảnh mờ ngay trên file đang mở (không đọc lại file → giữ nguyên nhóm/vật liệu/lỗ khoan đã gán)
      if (m.net && !cap.daNet && lam.some((b) => b.A.els.some((e) => e.nhom !== "bo" && e.parts.some((p) => p.anh)))) {
        prog("Đang mở AI làm nét ảnh (lần đầu tải khoảng 30MB)…", 0.01);
        const r = await lamNetTaiCho(null, async (p, msg) => { prog(msg, 0.02 + 0.3 * p); await new Promise((z) => setTimeout(z, 0)); });
        cap.daNet = true;
        post("netAuto", { ...r, els: anhEls() });
      }
      const nhieu = lam.length > 1;
      prog("Đang vẽ ảnh in 300dpi…", 0.03);
      for (const b of lam) for (const e of b.A.els) if (e.nhom !== "bo") for (const p of e.parts) if (p.anh && !p.anh.ras) p.anh.ras = veAnh(mupdf, cap, p.anh.idx, p.anh.box, 300 / 25.4);
      const out = await R.buildNhieu(lam.map((b) => ({ A: b.A, qty: b.qty })), m.loai, m.kho, m.S, m.ma, async (msg, p) => { prog(msg, 0.05 + 0.8 * p); await new Promise((r) => setTimeout(r, 0)); });
      prog("Đang vẽ ảnh mô phỏng…", 0.88);
      const sheetPngs = [];
      for (const sh of out.sheets) {
        const png = await drawSheet(sh); sheetPngs.push({ mat: sh.mat, path: `${R.nhomOf(sh.mat)}/${m.ma}_${sh.mat.replace(/\s+/g, "-").replace(/\+/g, "")}.dxf`, png, w: sh.w, h: sh.h, n: sh.n, du: sh.du, gap: sh.gap, khe: sh.khe, gom: sh.gom, nhom: R.nhomOf(sh.mat) });
      }
      const printPngs = [];
      for (const p of out.prints) {
        const cv = new OffscreenCanvas(p.prev.w, p.prev.h);
        cv.getContext("2d").putImageData(new ImageData(p.prev.rgba, p.prev.w, p.prev.h), 0, 0);
        const vc = new OffscreenCanvas(p.vienPrev.w, p.vienPrev.h);
        vc.getContext("2d").putImageData(new ImageData(p.vienPrev.rgba, p.vienPrev.w, p.vienPrev.h), 0, 0);
        printPngs.push({ ten: p.ten, mat: p.mat, gom: p.gom, W: p.W, H: p.H, png: await cv.convertToBlob({ type: "image/png" }), vienPath: p.vienPath, vienPng: await vc.convertToBlob({ type: "image/png" }) });
      }
      const tp = nhieu ? await ghepNgang(await Promise.all(lam.map((b) => renderThanhPham(m.loai, m.S, b.A))), lam.map((b, i) => `Biển ${i + 1}${b.qty > 1 ? " ×" + b.qty : ""}`)) : await renderThanhPham(m.loai, m.S, lam[0].A);
      prog("Đang vẽ phiếu sản xuất…", 0.91);
      const prs = printPngs.map((p) => Object.assign(p, { path: `04_IN_UV/${m.ma}_${p.ten}_2-MAU_CMYK-SpotTrang_300dpi.tif` }));
      const ranh = m.loai === "led" && m.S.ranhMau ? m.S.ranhMau.ten : null;
      // nhiều biển: mỗi biển 1 trang A4 (chi tiết + lắp ráp riêng, file cắt chung), ghép thành 1 phiếu
      const phieuPages = [];
      for (const [i, b] of out.bien.entries()) {
        const tag = `B${i + 1}-`;
        phieuPages.push(await renderPhieuSX({ A: b.A, loai: m.loai, S: m.S, ma: m.ma, kh: m.kh, out, ranh, nguon: b.nguon, ngay: m.ngay,
          sheets: sheetPngs, prints: nhieu ? prs.filter((p) => p.ten.startsWith(tag) || (p.gom || []).some((n) => n.startsWith(tag))) : prs,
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
      const khoTxt = lam.map((b) => { const k = R.vienDe(b.A, m.loai).b; return `${(k[2] - k[0]).toFixed(0)} × ${(k[3] - k[1]).toFixed(0)} mm${b.qty > 1 ? " ×" + b.qty : ""}`; }).join(" + ");
      post("built", { zip: blob, sheets: sheetPngs, phieu: out.phieu, prints: prs, thanhPham: tp, phieuPng, phieuPages, khoTxt, nBien: lam.reduce((t, b) => t + b.qty, 0), files });
    }
  } catch (err) {
    post("error", { msg: String(err && err.message || err) });
  }
};

const COL = R.mauVL;
// Ảnh ghép thành phẩm: nền theo vật liệu nền, chi tiết nổi tô màu vật liệu (in UV thì giữ màu thiết kế),
// chi tiết in UV lên nền giữ màu thiết kế, có bóng đổ nhẹ cho chi tiết nổi.
async function renderThanhPham(loai, S, A) {
  const s = 4, VD = R.vienDe(A, loai), PB = VD.b, pad = 6, W = Math.ceil((PB[2] - PB[0]) * s) + pad * 2, H = Math.ceil((PB[3] - PB[1]) * s) + pad * 2;
  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  const path = (g) => { const p = new Path2D(); for (const r of g) { r.forEach((q, i) => { const x = (q.X / G.SC - PB[0]) * s + pad, y = (q.Y / G.SC - PB[1]) * s + pad; i ? p.lineTo(x, y) : p.moveTo(x, y); }); p.closePath(); } return p; };
  if (VD.nho.length) { c.fillStyle = COL(R.lopMat(loai, S, "de")); c.fill(path(VD.g), "evenodd"); }
  { const nenC = A.nenMat === R.KO ? ["lot", "danden", "de"].map((k) => R.lopMat(loai, S, k)).find((x) => x && x !== R.KO) || "" : A.nenMat || ""; c.fillStyle = COL(nenC); c.fill(path(A.plate), "evenodd"); }
  const drawEl = (e) => {
    if (e.mat === R.KO && (e.nhom === "noi" || e.nhom === "panel")) return;
    const noi = e.nhom === "noi" || e.nhom === "panel";
    if (noi) { c.save(); c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 6; c.shadowOffsetX = 3; c.shadowOffsetY = 4; }
    const km = noi && R.tachKham(e.mat);
    if (km) { // khảm: màu chính + màu phụ ghép vào lỗ
      c.fillStyle = COL(km[0]); c.fill(path(e.g), "evenodd");
      if (e.khamG) { c.shadowColor = "transparent"; if (/in UV/.test(km[1])) for (const p of R.mauPhu(e).flatMap((x) => x.parts)) { c.fillStyle = R.toHex(p.rgb); c.save(); c.clip(path(e.khamG), "evenodd"); c.fill(path(p.g), "evenodd"); c.restore(); } else { c.fillStyle = COL(km[1]); c.fill(path(e.khamG), "evenodd"); } }
    } else if (noi && !/in UV/.test(e.mat)) { c.fillStyle = COL(e.mat); c.fill(path(e.g), "evenodd"); }
    else for (const p of e.parts) { if (p.anh) anhs.push(p.anh); else { c.fillStyle = R.toHex(p.rgb); c.fill(path(p.g), "evenodd"); } }
    if (noi) c.restore();
  };
  const anhs = [];
  const used = A.els.filter((e) => e.nhom !== "bo");
  for (const e of used.filter((e) => e.nhom === "in")) drawEl(e);
  for (const a of anhs.splice(0)) await veAnhLen(c, a, PB[0], PB[1], s, pad, path(A.plate));
  for (const e of used.filter((e) => e.nhom === "panel")) drawEl(e);
  for (const e of used.filter((e) => e.nhom === "am")) { // âm bản: nhìn xuyên xuống ô màu / lớp dưới, lõi được giữ bằng cầu nối
    const cha = used.find((p) => p.id === e.parent && (p.nhom === "panel" || p.nhom === "noi")); c.fillStyle = COL(e.mat || R.lopMat(loai, S, cha ? "dem3" : loai === "led" ? "danden" : "lot")); c.fill(path(e.g), "evenodd");
    c.strokeStyle = "rgba(0,0,0,.45)"; c.lineWidth = 1.5; c.stroke(path(e.g)); if (e.cauG && e.cauG.length) { c.fillStyle = COL(cha ? cha.mat : A.nenMat || ""); c.fill(path(e.cauG), "evenodd"); }
  }
  for (const e of used.filter((e) => e.nhom === "noi")) drawEl(e);
  for (const { x, y, d: LO } of R.loKhoan(A.els, A.PB, loai, S)) {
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
// ---------- QR để bàn ----------
const GCOL = { vang: ["#f7e08a", "#c9a227", "#8a6d12"], bac: ["#f4f5f7", "#b9bcc4", "#7d818b"] };
async function bmpOf(r, boTrang = false) { // ảnh RGBA (đã nhân alpha) từ renderBox → ImageBitmap; boTrang: nền trắng thành trong suốt
  const im = new ImageData(r.W, r.H);
  for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) { const o = y * r.st + x * r.nc, d = (y * r.W + x) * 4, a = r.nc === 4 ? r.px[o + 3] : 255;
    if (boTrang && a > 250 && r.px[o] >= 245 && r.px[o + 1] >= 245 && r.px[o + 2] >= 245) continue;
    if (a) { im.data[d] = Math.min(255, (r.px[o] * 255) / a); im.data[d + 1] = Math.min(255, (r.px[o + 1] * 255) / a); im.data[d + 2] = Math.min(255, (r.px[o + 2] * 255) / a); im.data[d + 3] = a; } }
  return await createImageBitmap(im);
}
// vẽ 1 mặt QR: vật liệu mặt (cả lưỡi) + thiết kế + gương; dưới là đế (nhìn từ trên). cut = vẽ đường cắt đỏ
async function veQR(f, h, o, { cut = true, s = 4 } = {}) {
  const fb = G.bounds(h.mat), [W0, D0] = h.deKho, pad = 8, gapDe = 18, lap = !cut; // lap: thành phẩm đã lắp (mặt đứng trên đế, nhìn chính diện)
  const Wmm = Math.max(fb[2] - fb[0], W0) + pad * 2, Hmm = fb[3] - fb[1] + (lap ? 0 : gapDe + D0) + pad * 2;
  const W = Math.ceil(Wmm * s), H = Math.ceil(Hmm * s), cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  const ox = fb[0] - pad - (Wmm - pad * 2 - (fb[2] - fb[0])) / 2, oy = fb[1] - pad;
  const P = (g, dx = 0, dy = 0) => vayPath(g, ox - dx, oy - dy, s);
  const mat = Q.QR_MAT[o.mat], cm = P(h.mat);
  c.fillStyle = COL(mat.ten); c.fill(cm, "evenodd");
  const k = mat.lot ? "bmpT" : "bmp"; // mica trong/cháo: nền trắng không in → thấy màu mica
  if (!f[k]) f[k] = await bmpOf(f.r4 || (f.r4 = V.renderBox(mupdf, cap, f.b, 4, true)), mat.lot);
  c.save(); c.clip(P(f.g), "evenodd");
  c.drawImage(f[k], (f.b[0] - ox) * s, (f.b[1] - oy) * s, (f.b[2] - f.b[0]) * s, (f.b[3] - f.b[1]) * s); c.restore();
  const guong = (g, loai, dx = 0, dy = 0) => { const p = P(g, dx, dy), b = G.bounds(g), gr = c.createLinearGradient((b[0] - ox + dx) * s, (b[1] - oy + dy) * s, (b[2] - ox + dx) * s, (b[3] - oy + dy) * s), k = GCOL[loai];
    gr.addColorStop(0, k[0]); gr.addColorStop(0.5, k[1]); gr.addColorStop(1, k[0]); c.fillStyle = gr; c.fill(p, "evenodd"); c.lineWidth = 1; c.strokeStyle = k[2]; c.stroke(p); return p; };
  const cuts = [cm];
  for (const m of f.mir) if (o.guong[m.id] !== "in") cuts.push(guong(m.g, o.guong[m.id]));
  if (lap) { // đế nhìn chính diện: thanh dày 5mm (+2mm gương), lưỡi cắm khuất trong đế
    const x0 = (fb[0] + fb[2]) / 2 - W0 / 2, yb = fb[3], gd = o.guongDe ? 2 : 0;
    const bar = (y0, y1, col) => { const p = P(G.rect(x0, y0, x0 + W0, y1)); c.fillStyle = col; c.fill(p); c.lineWidth = 1; c.strokeStyle = "#7d818b"; c.stroke(p); };
    bar(yb - 5, yb, COL(Q.QR_DE[o.de])); if (gd) bar(yb - 5 - gd, yb - 5, GCOL[o.guongDe][1]);
    return await cv.convertToBlob({ type: "image/png" });
  }
  // đế (nhìn từ trên), đặt giữa dưới mặt
  const dx = (fb[0] + fb[2]) / 2 - W0 / 2, dy = fb[3] + gapDe;
  const pd = P(h.de, dx, dy); c.fillStyle = COL(Q.QR_DE[o.de]); c.fill(pd, "evenodd"); c.lineWidth = 1; c.strokeStyle = "#8a8f96"; c.stroke(pd); cuts.push(pd);
  if (o.guongDe) { c.save(); c.globalAlpha = 0.55; guong(h.de, o.guongDe, dx, dy); c.restore(); }
  c.fillStyle = "#5b6b61"; c.font = `600 ${Math.round(4.5 * s)}px sans-serif`; c.textAlign = "center"; c.textBaseline = "top";
  c.fillText(`Đế ${h.deKho[0].toFixed(0)}×${h.deKho[1].toFixed(0)} · ${Q.QR_DE[o.de]}${o.guongDe ? " + gương " + (o.guongDe === "vang" ? "vàng" : "bạc") : ""}`, (dx + W0 / 2 - ox) * s, (dy + D0 + 1.5 - oy) * s);
  if (cut) { c.lineWidth = 1.6; c.strokeStyle = "#e4141e"; for (const p of cuts) c.stroke(p); }
  return await cv.convertToBlob({ type: "image/png" });
}
async function sendQR() {
  const an = qr.an, o = (qr.opt = Q.qrOpt(an, qr.o));
  const faces = an.faces.map((f) => ({ f, h: Q.qrHinh(f, o) }));
  const pngs = [];
  for (const { f, h } of faces) pngs.push(await veQR(f, h, o));
  const png = pngs.length > 1 ? await ghepNgang(pngs, faces.map((x, i) => `Mặt ${i + 1}`)) : pngs[0];
  const PB = G.bounds(faces[0].h.mat);
  post("analysis", { qr: { opt: o, ghi: an.faces.map((f) => f.ghi).filter(Boolean), matTuGhi: an.matTuGhi, matNguon: an.matNguon, tangFomex: an.tangFomex,
      faces: faces.map(({ f, h }) => { const b = G.bounds(h.mat); return { w: b[2] - b[0], h: b[3] - b[1], luoi: h.luoi, de: h.deKho, fomexRieng: f.fomexFace !== f, qrs: f.qrs.length,
        mir: f.mir.map((m) => ({ id: m.id, ten: m.ten, w: m.b[2] - m.b[0], h: m.b[3] - m.b[1], goc: m.loai })) }; }) },
    PB, VB: PB, els: [], plateCands: [], plateIdx: 0, bien: [], png, nImg: cap.images.length, nText: cap.glyphs.length });
}
async function buildQR(m) {
  const an = qr.an, o = qr.opt, M = Q.QR_MAT[o.mat], nhieu = an.faces.length > 1, zipFiles = [], sheets = [], prints = [], tps = [];
  const slug = (t) => t.replace(/\s+/g, "-");
  const ve = (path, g, H, chung = false) => [path, O.dxfLop([{ ten: "CAT", mau: 1, g }], H, chung)];
  const L = [`PHIẾU BÓC TÁCH — ${m.ma} · QR code để bàn`, `Mặt: ${M.ten}${M.lot ? " · in UV CMYK + lót trắng (nền trắng để trong)" : " · in UV CMYK, không lót trắng"} · lưỡi ${o.luoi}mm cắm đế`,
    `Đế: ${Q.QR_DE[o.de]}${o.guongDe ? ` + lớp ${Q.GUONG[o.guongDe]} khớp đế` : ""} · ${o.deW}×${o.deH}mm bo góc ${o.deR}mm, khe chính giữa`, ""];
  const guongDs = { vang: [], bac: [] }, deDs = [], guongDeDs = [];
  let gx = 0;
  for (const [i, f] of an.faces.entries()) {
    prog(`Đang dựng file mặt ${i + 1}/${an.faces.length}…`, 0.05 + (0.7 * i) / an.faces.length);
    await new Promise((r) => setTimeout(r, 0));
    const h = Q.qrHinh(f, o), tag = nhieu ? `_B${i + 1}` : "", ten = `${nhieu ? `B${i + 1}-` : ""}MAT-QR`;
    const mb = G.bounds(h.mat), mat0 = G.translate(h.mat, -mb[0], -mb[1]);
    const matPath = `01_LASER_MICA/${m.ma}${tag}_MAT-QR_${slug(M.ten)}.dxf`;
    zipFiles.push(ve(matPath, mat0, mb[3] - mb[1]));
    // file in mặt: viền đen định vị + màu, cùng khung = khung mặt (cả lưỡi)
    const vi = O.vienTif(h.mat), mau = Q.qrIn(mupdf, cap, f, h.mat, o);
    const vienPath = `04_IN_UV/${m.ma}_${ten}_1-VIEN-DEN-dinh-vi_300dpi.tif`, mauPath = `04_IN_UV/${m.ma}_${ten}_2-MAU_CMYK${M.lot ? "-SpotTrang" : ""}_300dpi.tif`;
    zipFiles.push([vienPath, vi.bytes], [mauPath, mau.bytes]);
    const pv = O.printPreview(mau), vv = O.vienPreview(vi);
    const cvp = new OffscreenCanvas(pv.w, pv.h); cvp.getContext("2d").putImageData(new ImageData(pv.rgba, pv.w, pv.h), 0, 0);
    const cvv = new OffscreenCanvas(vv.w, vv.h); cvv.getContext("2d").putImageData(new ImageData(vv.rgba, vv.w, vv.h), 0, 0);
    prints.push({ ten, W: mau.W, H: mau.H, path: mauPath, vienPath, lot: M.lot, png: await cvp.convertToBlob({ type: "image/png" }), vienPng: await cvv.convertToBlob({ type: "image/png" }) });
    sheets.push({ mat: `${M.ten} · mặt QR${nhieu ? " " + (i + 1) : ""}`, matTen: M.ten, path: matPath, placed: [mat0], w: mb[2] - mb[0], h: mb[3] - mb[1], n: 1, du: 0, gap: 0, gom: [], nhom: "01_LASER_MICA" });
    // gương: giữ đúng vị trí như trên mặt (dán cho dễ), các mặt đặt cạnh nhau
    const fb = f.b;
    for (const x of f.mir) { const loai = o.guong[x.id]; if (loai === "in") continue; guongDs[loai].push({ g: G.translate(x.g, gx - fb[0], -fb[1]), ten: `${nhieu ? `M${i + 1} ` : ""}${x.ten}` }); }
    gx += fb[2] - fb[0] + 10;
    deDs.push(h.de); if (o.guongDe) guongDeDs.push(h.de);
    L.push(`MẶT ${i + 1}: ${(mb[2] - mb[0]).toFixed(0)} × ${(mb[3] - mb[1]).toFixed(0)} mm (gồm lưỡi ${h.luoi[0].toFixed(0)}×${h.luoi[1]}mm) · ${f.qrs.length} mã QR`,
      `  Cắt: ${matPath}`, `  In: ${vienPath} rồi ${mauPath}`);
    for (const x of f.mir) L.push(`  ${x.ten}: ${(x.b[2] - x.b[0]).toFixed(0)}×${(x.b[3] - x.b[1]).toFixed(0)}mm → ${Q.GUONG[o.guong[x.id]]}`);
    // fomex tặng: in 100% rồi cắt bế khớp khung, đáy phẳng, không đế
    if (o.fomex) {
      const ff = h.fomex, b = G.bounds(ff), khung = G.rect(b[0] - 2, b[1] - 2, b[2] + 2, b[3] + 2), kb = G.bounds(khung);
      const fi = Q.qrIn(mupdf, cap, f, khung, o, true), ftag = `${tag}_FOMEX-TANG`;
      const tif = `04_IN_UV/${m.ma}${ftag}_CMYK_300dpi.tif`, dxf = `05_CAT_FOMEX/${m.ma}${ftag}_Fomex-5mm.dxf`;
      const Hk = kb[3] - kb[1], cutF = G.translate(ff, -kb[0], -kb[1]);
      zipFiles.push([tif, fi.bytes], [dxf, O.dxfLop([{ ten: "KHUNG-FILE-IN", mau: 8, g: G.rect(0, 0, kb[2] - kb[0], Hk) }, { ten: "CAT", mau: 1, g: cutF }], Hk)]);
      const fp = O.printPreview(fi), cvf = new OffscreenCanvas(fp.w, fp.h); cvf.getContext("2d").putImageData(new ImageData(fp.rgba, fp.w, fp.h), 0, 0);
      sheets.push({ mat: `Fomex 5mm tặng${nhieu ? " · mặt " + (i + 1) : ""}`, matTen: "Fomex 5mm", path: dxf, tif, png: await cvf.convertToBlob({ type: "image/png" }), w: b[2] - b[0], h: b[3] - b[1], n: 1, du: 0, gap: 0, gom: [], nhom: "05_CAT_FOMEX", dpi: 300, khung: [kb[2] - kb[0], Hk] });
      L.push(`  Fomex tặng: in ${tif} → cắt ${dxf} (khớp KHUNG-FILE-IN) → dán băng dính 2 mặt phía sau`);
    }
    tps.push(await veQR(f, h, o, { cut: false }));
    L.push("");
  }
  // file cắt gương (theo màu) và đế: xếp phôi tiết kiệm (phôi nhỏ lấp vào lòng khung/viền rỗng)
  const gap = (m.S && +m.S.gapLaser) || 3, khoTam = (m.S && +m.S.sheetW) || 600;
  const kieu = (m.S && m.S.xepKieu) || "cach";
  const xepPhoi = (ds, ten) => xepCat(ds.map((g) => G.translate(g, 0, 0)), { kieu, gap, width: khoTam, res: 0.5, theoKhung: true, onTick: async () => { prog(`Xếp phôi ${ten}…`, 0.8); } });
  for (const loai of ["vang", "bac"]) {
    const ds = guongDs[loai].map((d) => d.g), de = o.guongDe === loai ? guongDeDs : [];
    if (!ds.length && !de.length) continue;
    const matTen = Q.GUONG[loai], { placed, khe, trung } = await xepPhoi([...ds, ...de], matTen);
    const b = G.bounds(G.union(...placed)), path = `01_LASER_MICA/${m.ma}_${slug(matTen)}.dxf`;
    zipFiles.push(ve(path, placed.flat(), b[3], trung));
    sheets.push({ mat: matTen, matTen, path, placed, w: b[2], h: b[3], n: placed.length, du: 0, gap, khe, gom: [], nhom: "01_LASER_MICA" });
    L.push(`${matTen}: ${guongDs[loai].map((d) => d.ten).join(", ")}${de.length ? `${ds.length ? ", " : ""}${de.length} lớp gương đế (khe khớp đế)` : ""} — ${path}`);
  }
  { const matTen = Q.QR_DE[o.de], { placed, khe, trung } = await xepPhoi(deDs, matTen), b = G.bounds(G.union(...placed)), path = `01_LASER_MICA/${m.ma}_DE_${slug(matTen)}.dxf`;
    zipFiles.push(ve(path, placed.flat(), b[3], trung));
    sheets.push({ mat: `${matTen} · đế`, matTen, path, placed, w: b[2], h: b[3], n: placed.length, du: 0, gap, khe, gom: [], nhom: "01_LASER_MICA" });
    L.push(`Đế ${matTen}: ${placed.length} cái — ${path}`); }
  L.push("", "CÁCH LÀM: laser cắt mặt, gương, đế → in viền đen định vị, đặt mặt mica khớp viền, in màu → dán gương đúng vị trí → " +
    (o.guongDe ? "dán lớp gương lên đế (khe trùng) → " : "") + "cắm lưỡi mặt vào khe đế → KCS.");
  zipFiles.push([`${m.ma}_phieu-boc-tach.txt`, L.join("\r\n")]);
  prog("Đang vẽ ảnh mô phỏng…", 0.85);
  for (const s of sheets) if (!s.png) s.png = await drawSheet({ ...s, mat: s.matTen });
  const tp = nhieu ? await ghepNgang(tps, an.faces.map((_, i) => `Mặt ${i + 1}`)) : tps[0];
  prog("Đang vẽ phiếu sản xuất…", 0.9);
  const phieuPng = await renderPhieuQR({ ma: m.ma, kh: m.kh, ngay: m.ngay, o, M, tp, faces: an.faces, sheets, prints, ghi: an.faces.map((f) => f.ghi).filter(Boolean).join(" · ") });
  prog("Đang nén gói .zip…", 0.94);
  const zip = new self.JSZip(), root = zip.folder(m.ma);
  for (const [n, d] of zipFiles) root.file(n, d);
  for (const s of sheets) root.file(`xem-truoc/${s.path.split("/").pop().replace(/\.dxf$/, ".png")}`, s.png);
  for (const p of prints) root.file(`xem-truoc/${m.ma}_IN_${p.ten}.png`, p.png);
  root.file(`xem-truoc/${m.ma}_thanh-pham.png`, tp);
  root.file(`${m.ma}_PHIEU-SAN-XUAT.png`, phieuPng);
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  lastFiles = zipFiles; lastMa = m.ma;
  const files = zipFiles.map(([n, d]) => ({ path: n, size: typeof d === "string" ? d.length : d.byteLength }));
  post("built", { qr: true, zip: blob, sheets: sheets.map(({ placed, ...s }) => s), phieu: L, prints, thanhPham: tp, phieuPng, phieuPages: [phieuPng], files,
    khoTxt: an.faces.map((f) => { const b = G.bounds(Q.qrHinh(f, o).mat); return `${(b[2] - b[0]).toFixed(0)} × ${(b[3] - b[1]).toFixed(0)} mm`; }).join(" + "), nBien: an.faces.length });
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
  if (sh.uon && sh.uon.length) { c.save(); c.strokeStyle = "#e8741c"; c.lineWidth = 2; c.setLineDash([8, 5]); for (const [a, b] of sh.uon) { c.beginPath(); c.moveTo(pad + a[0] * s, pad + a[1] * s); c.lineTo(pad + b[0] * s, pad + b[1] * s); c.stroke(); } c.restore(); } // đường uốn: không cắt
  return await cv.convertToBlob({ type: "image/png" });
}
post("ready", {}); // báo đã nạp xong (worker phân tích trước chờ tín hiệu này rồi mới gửi file)
