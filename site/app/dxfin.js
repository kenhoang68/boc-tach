// Đọc file DXF (mẫu rãnh dây nguồn LED…): LWPOLYLINE, POLYLINE, CIRCLE, ARC, LINE, SPLINE, INSERT (khối).
// Ra các vòng khép kín, đơn vị mm, trục Y hướng xuống (cùng hệ toạ độ với bộ máy).

const UNIT = { 0: 1, 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 };

function pairsOf(text) {
  const L = text.split(/\r?\n/), out = [];
  for (let i = 0; i + 1 < L.length; i += 2) out.push([parseInt(L[i].trim(), 10), L[i + 1].trim()]);
  return out;
}
// tách thành danh sách thực thể {type, codes:[[c,v]...]} cho 1 đoạn
function entitiesOf(P, from, to) {
  const out = []; let cur = null;
  for (let i = from; i < to; i++) {
    const [c, v] = P[i];
    if (c === 0) { cur = { type: v, codes: [] }; out.push(cur); } else if (cur) cur.codes.push([c, v]);
  }
  return out;
}
const num = (e, c, d = 0) => { const x = e.codes.find((q) => q[0] === c); return x ? parseFloat(x[1]) : d; };
const all = (e, c) => e.codes.filter((q) => q[0] === c).map((q) => parseFloat(q[1]));

function arcPts(cx, cy, r, a0, a1, out) { // độ, ngược chiều kim đồng hồ
  while (a1 <= a0) a1 += 360;
  const n = Math.max(8, Math.ceil(((a1 - a0) / 360) * 96));
  for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
}
function bulgeSeg(p, q, b, out) { // cung giữa 2 đỉnh polyline theo bulge
  if (!b) { out.push(q); return; }
  const th = 4 * Math.atan(b), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy);
  if (d < 1e-9) return;
  const r = d / (2 * Math.sin(th / 2)), h = r * Math.cos(th / 2);
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
  const cx = mx - (h * dy) / d, cy = my + (h * dx) / d;
  const a0 = Math.atan2(p[1] - cy, p[0] - cx), n = Math.max(4, Math.ceil((Math.abs(th) / (2 * Math.PI)) * 96));
  for (let i = 1; i <= n; i++) { const a = a0 + (th * i) / n; out.push([cx + Math.abs(r) * Math.cos(a), cy + Math.abs(r) * Math.sin(a)]); }
}
function polyPts(vs, closed) { // vs: [[x,y,bulge]]
  const out = [[vs[0][0], vs[0][1]]];
  const n = vs.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) bulgeSeg([vs[i][0], vs[i][1]], [vs[(i + 1) % n][0], vs[(i + 1) % n][1]], vs[i][2] || 0, out);
  if (closed) out.pop();
  return out;
}
function splinePts(e) {
  const deg = num(e, 71, 3), K = all(e, 40), xs = all(e, 10), ys = all(e, 20), W = all(e, 41);
  if (xs.length < 2) { const fx = all(e, 11), fy = all(e, 21); return fx.map((x, i) => [x, fy[i]]); }
  const C = xs.map((x, i) => [x, ys[i], W[i] || 1]), n = C.length;
  const knots = K.length === n + deg + 1 ? K : Array.from({ length: n + deg + 1 }, (_, i) => Math.min(Math.max(i - deg, 0), n - deg));
  const t0 = knots[deg], t1 = knots[n], steps = Math.max(32, (n - deg) * 16), out = [];
  for (let s = 0; s <= steps; s++) {
    let t = t0 + ((t1 - t0) * s) / steps; if (s === steps) t = t1 - 1e-9;
    let k = deg; while (k < n - 1 && t >= knots[k + 1]) k++;
    const d = []; for (let j = 0; j <= deg; j++) { const c = C[k - deg + j]; d.push([c[0] * c[2], c[1] * c[2], c[2]]); }
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
      const i = k - deg + j, den = knots[i + deg - r + 1] - knots[i], a = den ? (t - knots[i]) / den : 0;
      d[j] = [0, 1, 2].map((m) => (1 - a) * d[j - 1][m] + a * d[j][m]);
    }
    out.push([d[deg][0] / d[deg][2], d[deg][1] / d[deg][2]]);
  }
  return out;
}

// chuỗi các nét hở (LINE/ARC/polyline hở) thành vòng khép kín
function chain(opens, tol = 0.05) {
  const rings = [], used = new Array(opens.length).fill(false), eq = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol;
  for (let i = 0; i < opens.length; i++) {
    if (used[i]) continue; used[i] = true; let ring = opens[i].slice(), grew = true;
    while (grew && !eq(ring[0], ring[ring.length - 1])) {
      grew = false;
      for (let j = 0; j < opens.length; j++) {
        if (used[j]) continue; const s = opens[j];
        if (eq(ring[ring.length - 1], s[0])) ring = ring.concat(s.slice(1));
        else if (eq(ring[ring.length - 1], s[s.length - 1])) ring = ring.concat(s.slice(0, -1).reverse());
        else continue;
        used[j] = true; grew = true; break;
      }
    }
    if (eq(ring[0], ring[ring.length - 1]) && ring.length > 3) { ring.pop(); rings.push({ kind: "chain", pts: ring }); }
  }
  return rings;
}

export function readDxf(text) {
  const P = pairsOf(text);
  let unit = 1; const iu = P.findIndex(([c, v]) => c === 9 && v === "$INSUNITS"); if (iu >= 0) unit = UNIT[parseInt(P[iu + 1][1], 10)] ?? 1;
  const secs = {};
  for (let i = 0; i < P.length; i++) if (P[i][0] === 0 && P[i][1] === "SECTION") {
    const name = P[i + 1][1]; let j = i + 2; while (j < P.length && !(P[j][0] === 0 && P[j][1] === "ENDSEC")) j++; secs[name] = [i + 2, j]; i = j;
  }
  const blocks = {};
  if (secs.BLOCKS) {
    const es = entitiesOf(P, ...secs.BLOCKS); let cur = null;
    for (const e of es) {
      if (e.type === "BLOCK") { const nm = e.codes.find((q) => q[0] === 2); cur = { base: [num(e, 10), num(e, 20)], ents: [] }; blocks[nm ? nm[1] : "?"] = cur; }
      else if (e.type === "ENDBLK") cur = null; else if (cur) cur.ents.push(e);
    }
  }
  const closed = [], opens = [];
  const walk = (ents, tf, depth) => {
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      const T = (pts) => pts.map(tf);
      if (e.type === "LWPOLYLINE") {
        const vs = []; let v = null;
        for (const [c, val] of e.codes) { if (c === 10) { v = [parseFloat(val), 0, 0]; vs.push(v); } else if (c === 20 && v) v[1] = parseFloat(val); else if (c === 42 && v) v[2] = parseFloat(val); }
        if (vs.length < 2) continue;
        const cl = (num(e, 70) & 1) === 1 || Math.hypot(vs[0][0] - vs[vs.length - 1][0], vs[0][1] - vs[vs.length - 1][1]) < 1e-6;
        (cl ? closed : opens).push(cl ? { kind: "poly", pts: T(polyPts(vs, true)) } : T(polyPts(vs, false)));
      } else if (e.type === "POLYLINE") {
        const vs = []; let j = i + 1;
        for (; j < ents.length && ents[j].type !== "SEQEND"; j++) if (ents[j].type === "VERTEX") vs.push([num(ents[j], 10), num(ents[j], 20), num(ents[j], 42)]);
        i = j; if (vs.length < 2) continue;
        const cl = (num(e, 70) & 1) === 1;
        (cl ? closed : opens).push(cl ? { kind: "poly", pts: T(polyPts(vs, true)) } : T(polyPts(vs, false)));
      } else if (e.type === "CIRCLE") {
        const pts = []; arcPts(num(e, 10), num(e, 20), num(e, 40), 0, 360, pts); pts.pop(); closed.push({ kind: "circle", pts: T(pts), r: num(e, 40) });
      } else if (e.type === "ARC") {
        const pts = []; arcPts(num(e, 10), num(e, 20), num(e, 40), num(e, 50), num(e, 51), pts); opens.push(T(pts));
      } else if (e.type === "LINE") opens.push(T([[num(e, 10), num(e, 20)], [num(e, 11), num(e, 21)]]));
      else if (e.type === "SPLINE") {
        const pts = splinePts(e); if (pts.length < 2) continue;
        const cl = (num(e, 70) & 1) === 1 || Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-4;
        if (cl) { pts.pop(); closed.push({ kind: "spline", pts: T(pts) }); } else opens.push(T(pts));
      } else if (e.type === "INSERT" && depth < 8) {
        const nm = e.codes.find((q) => q[0] === 2), b = nm && blocks[nm[1]]; if (!b) continue;
        const ix = num(e, 10), iy = num(e, 20), sx = num(e, 41, 1), sy = num(e, 42, 1), rot = (num(e, 50) * Math.PI) / 180, c = Math.cos(rot), s = Math.sin(rot);
        walk(b.ents, ([x, y]) => { const X = (x - b.base[0]) * sx, Y = (y - b.base[1]) * sy; return tf([ix + X * c - Y * s, iy + X * s + Y * c]); }, depth + 1);
      }
    }
  };
  if (secs.ENTITIES) walk(entitiesOf(P, ...secs.ENTITIES), (p) => p, 0);
  const rings = closed.concat(chain(opens)).map((r) => ({ kind: r.kind, r: r.r, pts: r.pts.map(([x, y]) => [x * unit, -y * unit]) }));
  return rings;
}

const areaOf = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return Math.abs(a / 2); };
const boxOf = (p) => { let b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of p) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };

// Mẫu rãnh: hình lớn nhất = tấm đế mẫu; các hình nằm trong đế (trừ lỗ tròn = lỗ vít) = rãnh.
// Toạ độ rãnh lưu theo tâm tấm đế mẫu, để đặt vào giữa đế biển thật.
export function ranhFromDxf(text, ten = "Mẫu rãnh") {
  const rings = readDxf(text);
  if (!rings.length) throw new Error("File DXF không có hình khép kín nào");
  const plate = rings.reduce((a, r) => (areaOf(r.pts) > areaOf(a.pts) ? r : a));
  const PB = boxOf(plate.pts), cx = (PB[0] + PB[2]) / 2, cy = (PB[1] + PB[3]) / 2;
  const inside = (b) => b[0] >= PB[0] - 0.01 && b[1] >= PB[1] - 0.01 && b[2] <= PB[2] + 0.01 && b[3] <= PB[3] + 0.01;
  const ranh = rings.filter((r) => r !== plate && r.kind !== "circle" && inside(boxOf(r.pts)));
  if (!ranh.length) throw new Error("Không thấy hình rãnh nào nằm trong tấm đế mẫu");
  const out = ranh.map((r) => r.pts.map(([x, y]) => [+(x - cx).toFixed(3), +(y - cy).toFixed(3)]));
  const B = boxOf(out.flat());
  return { ten, rings: out, w: +(B[2] - B[0]).toFixed(1), h: +(B[3] - B[1]).toFixed(1), mauW: +(PB[2] - PB[0]).toFixed(1), mauH: +(PB[3] - PB[1]).toFixed(1) };
}
