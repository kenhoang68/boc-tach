// Ghi chú của sale trong file thiết kế: chữ gõ NGOÀI tấm biển (chữ trên biển là nội dung của khách, không tính).
const khung = (rings) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const r of rings) for (const [x, y] of r) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };
const chiKichThuoc = (t) => /^[\d\s.,x×*øØ]*(cm|mm|m|c)?$/i.test(t);

export function ghiChu(cap) {
  // gom chữ thành dòng
  const dong = []; let c = null;
  for (const g of cap.glyphs) {
    const [x, y] = g.base;
    if (!(c && Math.abs(g.size - c.size) < c.size * 0.03 && Math.abs(y - c.y) < c.size * 0.3 && x - c.lx < c.size * 1.5 && x >= c.lx - c.size * 0.2)) { c = { t: "", size: g.size, y, x, lx: x, b: null }; dong.push(c); }
    c.t += g.ch; c.lx = x;
    if (g.rings.length) { const k = khung(g.rings), o = c.b; c.b = o ? [Math.min(o[0], k[0]), Math.min(o[1], k[1]), Math.max(o[2], k[2]), Math.max(o[3], k[3])] : k; }
  }
  const co = dong.filter((r) => r.b), [X0, Y0, X1, Y1] = cap.pageBox;
  const trong = (r, B) => { const x = (r.b[0] + r.b[2]) / 2, y = (r.b[1] + r.b[3]) / 2; return x > B[0] && x < B[2] && y > B[1] && y < B[3]; };
  const kt = co.filter((r) => /\d\s*(cm|mm)\s*$/i.test(r.t.trim()));
  // tấm biển = hình tô đủ lớn, không phải nền cả trang, không chứa chữ ghi kích thước
  const tam = cap.shapes.filter((s) => s.kind !== "stroke" && !(s.alpha < 0.15)).map((s) => khung(s.rings))
    .filter((B) => { const w = B[2] - B[0], h = B[3] - B[1]; return w * h > 5000 && Math.min(w, h) > 40 && !(w > 0.9 * (X1 - X0) && h > 0.9 * (Y1 - Y0)) && !kt.some((r) => trong(r, B)); });
  const ra = [];
  for (const r of co) {
    const t = r.t.replace(/\uFFFD/g, "").replace(/\s+/g, " ").trim();
    if (t.length < 3 || chiKichThuoc(t) || t.length < r.t.trim().length * 0.7 || tam.some((B) => trong(r, B))) continue;
    if (!ra.some((x) => x.t === t)) ra.push({ t, y: r.y, x: r.x });
  }
  return ra.sort((a, b) => a.y - b.y || a.x - b.x).map((r) => r.t);
}
