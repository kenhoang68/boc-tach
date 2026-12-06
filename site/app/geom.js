// Hình học: đa giác (Clipper, số nguyên µm), raster, FFT. Đơn vị ngoài: mm.
export const SC = 1000;
let C = null;
export function setClipper(lib) { C = lib; }

const pft = (eo) => (eo ? C.PolyFillType.pftEvenOdd : C.PolyFillType.pftNonZero);

// ring (mảng [x,y] mm) -> path clipper
export function toPath(ring) { return ring.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) })); }
export function ringOf(path) { return path.map((p) => [p.X / SC, p.Y / SC]); }

function exec(type, subj, clip, fill = C.PolyFillType.pftNonZero) {
  const c = new C.Clipper();
  if (subj.length) c.AddPaths(subj, C.PolyType.ptSubject, true);
  if (clip && clip.length) c.AddPaths(clip, C.PolyType.ptClip, true);
  const out = [];
  c.Execute(type, out, fill, fill);
  return out;
}
// Hình = mảng path đã chuẩn hoá (outer dương, lỗ âm)
export function fromRings(rings, evenOdd = false) {
  const paths = rings.filter((r) => r.length >= 3).map(toPath);
  if (!paths.length) return [];
  return exec(C.ClipType.ctUnion, paths, null, pft(evenOdd));
}
export const union = (...gs) => exec(C.ClipType.ctUnion, [].concat(...gs.filter(Boolean)), null);
export const diff = (a, b) => (b && b.length ? exec(C.ClipType.ctDifference, a, b) : a);
export const inter = (a, b) => (a.length && b.length ? exec(C.ClipType.ctIntersection, a, b) : []);
export function offset(g, dmm, join = "miter") {
  if (!g.length || !dmm) return g;
  const co = new C.ClipperOffset(4, 20);
  co.AddPaths(g, join === "round" ? C.JoinType.jtRound : C.JoinType.jtMiter, C.EndType.etClosedPolygon);
  const out = [];
  co.Execute(out, dmm * SC);
  return out;
}
export function strokeToPoly(rings, closedFlags, widthMM) {
  const co = new C.ClipperOffset(4, 20);
  rings.forEach((r, i) => co.AddPath(toPath(r), C.JoinType.jtMiter, closedFlags[i] ? C.EndType.etClosedLine : C.EndType.etOpenButt));
  const out = [];
  co.Execute(out, (widthMM / 2) * SC);
  return out;
}
export function area(g) { let a = 0; for (const p of g) a += C.Clipper.Area(p); return a / (SC * SC); }
export function bounds(g) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of g) for (const q of p) { if (q.X < x0) x0 = q.X; if (q.Y < y0) y0 = q.Y; if (q.X > x1) x1 = q.X; if (q.Y > y1) y1 = q.Y; }
  return x0 === Infinity ? [0, 0, 0, 0] : [x0 / SC, y0 / SC, x1 / SC, y1 / SC];
}
export function translate(g, dx, dy) { const X = Math.round(dx * SC), Y = Math.round(dy * SC); return g.map((p) => p.map((q) => ({ X: q.X + X, Y: q.Y + Y }))); }
export function rotate(g, deg, cx, cy) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), CX = cx * SC, CY = cy * SC;
  return g.map((p) => p.map((q) => ({ X: Math.round(CX + (q.X - CX) * c - (q.Y - CY) * s), Y: Math.round(CY + (q.X - CX) * s + (q.Y - CY) * c) })));
}
export function centroid(g) { const b = bounds(g); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }
// Tách thành các đa giác rời: [{outer, holes, g}]
export function polys(g) {
  if (!g.length) return [];
  const c = new C.Clipper(); c.AddPaths(g, C.PolyType.ptSubject, true);
  const tree = new C.PolyTree(); c.Execute(C.ClipType.ctUnion, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const res = [];
  const walk = (node) => {
    for (const ch of node.Childs()) {
      if (!ch.IsHole()) {
        const holes = ch.Childs().map((h) => h.Contour());
        res.push({ outer: ch.Contour(), holes, g: [ch.Contour(), ...holes] });
        for (const h of ch.Childs()) walk(h);
      }
    }
  };
  walk(tree);
  return res;
}
export function pointIn(g, x, y) { // even-odd trên toàn bộ path
  const pt = { X: Math.round(x * SC), Y: Math.round(y * SC) }; let n = 0;
  for (const p of g) if (C.Clipper.PointInPolygon(pt, p) !== 0) n++;
  return n % 2 === 1;
}
export function clean(g, tolmm = 0.05) { return C.Clipper.CleanPolygons(g, tolmm * SC).filter((p) => p.length >= 3); }
export function outerOnly(g) { return union(polys(g).map((p) => p.outer)); }
export const isEmpty = (g) => !g || !g.length || area(g) < 1e-6;
export function circle(cx, cy, r, n = 64) { const ring = []; for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n; ring.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return fromRings([ring]); }
export function rect(x0, y0, x1, y1) { return fromRings([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]); }

// ---------- raster (quét dòng, even-odd) ----------
// trả về Uint8Array w*h, 1 = phủ. ox,oy: gốc mm; res: mm/px
export function rasterize(g, ox, oy, res, w, h, out) {
  const buf = out || new Uint8Array(w * h);
  const edges = [];
  for (const p of g) {
    const n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      const ax = (a.X / SC - ox) / res, ay = (a.Y / SC - oy) / res, bx = (b.X / SC - ox) / res, by = (b.Y / SC - oy) / res;
      if (ay === by) continue;
      const [x0, y0, x1, y1] = ay < by ? [ax, ay, bx, by] : [bx, by, ax, ay];
      edges.push([y0, y1, x0, (x1 - x0) / (y1 - y0)]);
    }
  }
  if (!edges.length) return buf;
  edges.sort((e, f) => e[0] - f[0]);
  let ei = 0; const active = [];
  const ymin = Math.max(0, Math.floor(edges[0][0])), ymax = Math.min(h - 1, Math.ceil(Math.max(...edges.map((e) => e[1]))));
  const xs = [];
  for (let row = ymin; row <= ymax; row++) {
    const yc = row + 0.5;
    while (ei < edges.length && edges[ei][0] <= yc) active.push(edges[ei++]);
    xs.length = 0;
    for (let k = active.length - 1; k >= 0; k--) {
      const e = active[k];
      if (e[1] <= yc) { active.splice(k, 1); continue; }
      if (e[0] <= yc) xs.push(e[2] + (yc - e[0]) * e[3]);
    }
    xs.sort((a, b) => a - b);
    const base = row * w;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      let xa = Math.max(0, Math.ceil(xs[k] - 0.5)), xb = Math.min(w - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = xa; x <= xb; x++) buf[base + x] ^= 1;
    }
  }
  return buf;
}

// ---------- FFT 2D (radix-2, Float64) ----------
function fft1(re, im, n, inv) {
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inv ? 2 : -2) * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}
export function fft2(re, im, W, H, inv) {
  const rr = new Float64Array(W), ri = new Float64Array(W);
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) { rr[x] = re[o + x]; ri[x] = im[o + x]; } fft1(rr, ri, W, inv); for (let x = 0; x < W; x++) { re[o + x] = rr[x]; im[o + x] = ri[x]; } }
  const cr = new Float64Array(H), ci = new Float64Array(H);
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) { cr[y] = re[y * W + x]; ci[y] = im[y * W + x]; } fft1(cr, ci, H, inv); for (let y = 0; y < H; y++) { re[y * W + x] = cr[y]; im[y * W + x] = ci[y]; } }
  if (inv) { const s = 1 / (W * H); for (let i = 0; i < W * H; i++) { re[i] *= s; im[i] *= s; } }
}
export const pow2 = (n) => { let p = 1; while (p < n) p <<= 1; return p; };
