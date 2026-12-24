// Đọc file AI (PDF compatible) / PDF bằng MuPDF: lấy mọi hình vector, hình tô gradient (clip + shade),
// chữ đổi thành nét (từ font nhúng), vị trí ảnh. Toạ độ ra: mm, gốc trên-trái trang.
import { docSo } from "./nhansi.js";
import * as G from "./geom.js";
import { laAnhThat } from "./anh.js";
const K = 25.4 / 72;

function mul(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
function bez(p0, p1, p2, p3, out, n = 16) {
  for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t;
    out.push([u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0], u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1]]); }
}
function pathRings(path, ctm) {
  const rings = [], closed = []; let cur = null, start = null;
  const flush = (c) => { if (cur && cur.length >= 2) { rings.push(cur); closed.push(c); } cur = null; };
  path.walk({
    moveTo(x, y) { flush(false); const p = mul(ctm, x, y); cur = [p]; start = p; },
    lineTo(x, y) { if (!cur) cur = [start || [0, 0]]; cur.push(mul(ctm, x, y)); },
    curveTo(x1, y1, x2, y2, x3, y3) { if (!cur) cur = [start || [0, 0]]; bez(cur[cur.length - 1], mul(ctm, x1, y1), mul(ctm, x2, y2), mul(ctm, x3, y3), cur); },
    closePath() { if (cur) { flush(true); } },
  });
  flush(false);
  return { rings: rings.map((r) => r.map(([x, y]) => [x * K, y * K])), closed };
}
function toRGB(cs, color) {
  if (!color || !color.length) return [0, 0, 0];
  const n = color.length;
  if (n === 1) return [color[0], color[0], color[0]];
  if (n === 4) { const [c, m, y, k] = color; return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)]; }
  return [color[0], color[1], color[2]];
}

// ---------- SVG chữ -> nét ----------
function parseD(d) {
  const toks = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) || [];
  const rings = []; let cur = null, x = 0, y = 0, sx = 0, sy = 0, cmd = "", i = 0, lc = null;
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i])) cmd = toks[i++];
    const rel = cmd === cmd.toLowerCase(), C2 = cmd.toUpperCase();
    if (C2 === "Z") { if (cur) { rings.push(cur); cur = null; } x = sx; y = sy; lc = null; continue; }
    if (C2 === "M") { if (cur) rings.push(cur); x = num() + (rel ? x : 0); y = num() + (rel ? y : 0); sx = x; sy = y; cur = [[x, y]]; cmd = rel ? "l" : "L"; lc = null; continue; }
    if (!cur) cur = [[x, y]];
    if (C2 === "L") { x = num() + (rel ? x : 0); y = num() + (rel ? y : 0); cur.push([x, y]); lc = null; }
    else if (C2 === "H") { x = num() + (rel ? x : 0); cur.push([x, y]); lc = null; }
    else if (C2 === "V") { y = num() + (rel ? y : 0); cur.push([x, y]); lc = null; }
    else if (C2 === "C" || C2 === "S") {
      let x1, y1;
      if (C2 === "C") { x1 = num() + (rel ? x : 0); y1 = num() + (rel ? y : 0); } else { x1 = lc ? 2 * x - lc[0] : x; y1 = lc ? 2 * y - lc[1] : y; }
      const x2 = num() + (rel ? x : 0), y2 = num() + (rel ? y : 0), x3 = num() + (rel ? x : 0), y3 = num() + (rel ? y : 0);
      bez([x, y], [x1, y1], [x2, y2], [x3, y3], cur); lc = [x2, y2]; x = x3; y = y3;
    } else if (C2 === "Q" || C2 === "T") {
      let qx, qy;
      if (C2 === "Q") { qx = num() + (rel ? x : 0); qy = num() + (rel ? y : 0); } else { qx = lc ? 2 * x - lc[0] : x; qy = lc ? 2 * y - lc[1] : y; }
      const ex = num() + (rel ? x : 0), ey = num() + (rel ? y : 0);
      bez([x, y], [x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y)], [ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey)], [ex, ey], cur, 10);
      lc = [qx, qy]; x = ex; y = ey;
    } else { i++; }
  }
  if (cur) rings.push(cur);
  return rings;
}
function parseTextSvg(svg) {
  const defs = {};
  for (const m of svg.matchAll(/<path id="([^"]+)" d="([^"]*)"/g)) defs[m[1]] = parseD(m[2]);
  const glyphs = [];
  for (const m of svg.matchAll(/<use ([^>]*)\/>/g)) {
    const a = m[1];
    const href = (a.match(/xlink:href="#([^"]+)"/) || [])[1];
    if (!href || !defs[href]) continue;
    const tm = (a.match(/transform="matrix\(([^)]*)\)"/) || [])[1];
    const mt = tm ? tm.split(/[ ,]+/).map(Number) : [1, 0, 0, 1, 0, 0];
    const fill = (a.match(/fill="(#[0-9a-fA-F]{6})"/) || [])[1] || "#000000";
    const txt = ((a.match(/data-text="([^"]*)"/) || [])[1] || "").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
    const rings = defs[href].map((r) => r.map(([x, y]) => { const p = mul(mt, x, y); return [p[0] * K, p[1] * K]; }));
    const rgb = [1, 3, 5].map((k) => parseInt(fill.slice(k, k + 2), 16) / 255);
    glyphs.push({ rings, rgb, ch: txt, size: Math.hypot(mt[2], mt[3]) * K, base: [mt[4] * K, mt[5] * K], dir: [mt[0], mt[1]] });
  }
  return glyphs;
}

// Mọi artboard (trang PDF) đều được đọc: trang sau đặt bên phải trang trước, cách 50mm, để chung 1 hệ toạ độ.
export function capture(mupdf, bytes) {
  const doc = mupdf.Document.openDocument(bytes, "application/pdf");
  const shapes = [], images = [], glyphs = [], pages = [];
  let nText = 0, offX = 0, box = null;
  for (let pi = 0, n = doc.countPages(); pi < n; pi++) {
    const page = doc.loadPage(pi), pb = page.getBounds(), off = offX - pb[0], M = [1, 0, 0, 1, off, -pb[1]];
    const clipStack = [];
    const nhom = [1]; // độ mờ cộng dồn của các nhóm trong suốt (hiệu ứng mockup hay để cả nhóm mờ 5–10%)
    const matNa = []; // đang vẽ nội dung mặt nạ (opacity mask): gom hình làm khung, không phải chi tiết
    const khung = () => clipStack.filter((c) => c && c.rings.length); // các khung cắt (clip) đang bao hình: phần nhìn thấy = giao với tất cả
    const mo = (a) => (a == null ? 1 : a) * nhom[nhom.length - 1];
    const out = new mupdf.Buffer();
    const writer = new mupdf.DocumentWriter(out, "svg", "text=path");
    const svgDev = writer.beginPage(pb);
    const dev = new mupdf.Device({
      fillPath(path, eo, ctm, cs, color, alpha) {
        const { rings } = pathRings(path, ctm);
        if (matNa.length) { matNa[matNa.length - 1].push(...rings); return; }
        if (rings.length) shapes.push({ kind: "fill", rings, eo, rgb: toRGB(cs, color), alpha: mo(alpha), clips: khung() });
      },
      strokePath(path, stroke, ctm, cs, color, alpha) {
        const { rings, closed } = pathRings(path, ctm);
        if (matNa.length) return;
        const sc = Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]));
        const w = stroke.getLineWidth() * sc * K;
        if (rings.length && w > 0) shapes.push({ kind: "stroke", rings, closed, width: w, rgb: toRGB(cs, color), alpha: mo(alpha), clips: khung() });
      },
      clipPath(path, eo, ctm) { const { rings } = pathRings(path, ctm); clipStack.push({ rings, eo }); },
      clipText() { clipStack.push(null); }, clipStrokeText() { clipStack.push(null); }, clipImageMask() { clipStack.push(null); }, clipStrokePath(p, st) { clipStack.push(null); try { st.destroy(); } catch (e) {} },
      popClip() { clipStack.pop(); },
      beginMask(area) { matNa.push([]); matNa[matNa.length - 1].vung = area; },
      endMask() { const r = matNa.pop() || [], a = r.vung; // mặt nạ = khung nhìn thấy; đóng lại ở popClip tương ứng
        const rings = r.length ? r : a && isFinite(a[0]) && a[2] - a[0] < 1e6 ? [[[a[0] * K, a[1] * K], [a[2] * K, a[1] * K], [a[2] * K, a[3] * K], [a[0] * K, a[3] * K]]] : [];
        clipStack.push(rings.length ? { rings, eo: false } : null); },
      beginGroup(area, cs, iso, ko, bm, a) { nhom.push(mo(a)); }, endGroup() { if (nhom.length > 1) nhom.pop(); },
      fillShade(shade, ctm, alpha) { try { shade.constructor._finalizer.unregister(shade); } catch (e) {} // MuPDF.js không keep shade -> tránh giải phóng 2 lần
        if (matNa.length) { const c = khung().pop(); if (c) matNa[matNa.length - 1].push(...c.rings); return; }
        for (let k = clipStack.length - 1; k >= 0; k--) { const c = clipStack[k]; if (c && c.rings.length) { shapes.push({ kind: "shade", rings: c.rings, eo: c.eo, rgb: null, alpha: mo(alpha), clips: khung(), shadeRef: { ctm }, page: pi }); break; } }
      },
      fillImage(img, ctm) { const p = [mul(ctm, 0, 0), mul(ctm, 1, 0), mul(ctm, 0, 1), mul(ctm, 1, 1)]; const xs = p.map((q) => q[0] * K), ys = p.map((q) => q[1] * K); const bx = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; if (matNa.length) { matNa[matNa.length - 1].push([[bx[0], bx[1]], [bx[2], bx[1]], [bx[2], bx[3]], [bx[0], bx[3]]]); return; } try { bx.px = [img.getWidth(), img.getHeight()]; } catch (e) {} bx.that = laAnhThat(mupdf, img); images.push(bx); },
      fillText(text, ctm, cs, color, alpha) { nText++; svgDev.fillText(text, ctm, cs, color, alpha); },
    });
    page.run(dev, M); // toạ độ trang này: dời sang phải offX
    dev.close(); writer.endPage(); writer.close();
    glyphs.push(...parseTextSvg(out.asString()));
    const w = pb[2] - pb[0], h = pb[3] - pb[1];
    pages.push({ page, M, box: [offX * K, 0, (offX + w) * K, h * K] });
    box = box ? [0, 0, (offX + w) * K, Math.max(box[3], h * K)] : [0, 0, w * K, h * K];
    offX += w + 50 / K;
  }
  // font thiếu bảng tra chữ → MuPDF trả "�": đọc lại con số theo hình dáng
  for (const g of glyphs) if (g.rings.length && (!g.ch || /[\uFFFD\uE000-\uF8FF\u0000-\u001F]/.test(g.ch))) { g.ch = docSo(mupdf, g.rings) || "\uFFFD"; g.doan = true; }
  // màu đại diện cho hình tô gradient: vẽ lại trang ở độ phân giải thấp rồi lấy trung vị trong hình
  return { page: pages[0].page, pages, doc, pageBox: box, shapes, glyphs, images, nText, nPages: pages.length };
}

// Lấy màu trung vị bên trong các hình gradient từ ảnh render trang (1 px/mm)
export function sampleShadeColors(mupdf, page, shapes, box, pages = null) {
  const shades = shapes.filter((s) => s.kind === "shade" && s.rings.some((r) => r.some(([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3])));
  if (!shades.length) return;
  const res = 3; // px/mm
  const s = res * K; // px trên mỗi pt
  const x0 = Math.floor(box[0] / K), y0 = Math.floor(box[1] / K);
  const W = Math.ceil((box[2] - box[0]) * res), H = Math.ceil((box[3] - box[1]) * res);
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, W, H], false);
  pix.clear(255);
  const dev = new mupdf.DrawDevice(mupdf.Matrix.concat(mupdf.Matrix.translate(-x0, -y0), mupdf.Matrix.scale(s, s)), pix);
  for (const pg of pages || [{ page, M: mupdf.Matrix.identity, box }]) {
    if (pg.box[0] > box[2] || pg.box[2] < box[0]) continue;
    pg.page.run(dev, pg.M);
  }
  dev.close();
  const px = pix.getPixels(), st = pix.getStride(), nc = pix.getNumberOfComponents() + pix.getAlpha();
  const ox = x0 * K, oy = y0 * K;
  for (const sh of shades) {
    const g = G.fromRings(sh.rings, sh.eo);
    const m = G.rasterize(g, ox, oy, 1 / res, W, H);
    const rs = [], gs = [], bs = [];
    for (let i = 0; i < W * H; i++) if (m[i]) { const y = Math.floor(i / W), x = i % W, o = y * st + x * nc; rs.push(px[o]); gs.push(px[o + 1]); bs.push(px[o + 2]); }
    const med = (a) => { if (!a.length) return 200; a.sort((p, q) => p - q); return a[a.length >> 1]; };
    sh.rgb = [med(rs) / 255, med(gs) / 255, med(bs) / 255];
  }
  try { dev.destroy(); } catch (e) {}
  try { pix.destroy(); } catch (e) {}
}
