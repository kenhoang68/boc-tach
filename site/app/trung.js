// Xếp trùng cạnh (cắt chung đường): sau khi xếp phôi có khe, ép các phôi có cạnh thẳng
// song song về sát nhau (cạnh trùng), rồi khi xuất DXF chỉ giữ 1 đường cho đoạn trùng
// để laser không chạy lại 2 lần. Cạnh cong/chữ không trùng được thì giữ nguyên khe.
import * as G from "./geom.js";

const TOL = 30; // 0,03mm: sai số coi 2 cạnh là cùng 1 đường (đơn vị Clipper)

// Cạnh thẳng đứng/ngang dài ≥ minLen của 1 phôi. s = +1: vật liệu ở phía dương (x+ / y+)
export function canh(g, minLen) {
  const out = { x: [], y: [] }, m = minLen * G.SC, d = 0.05;
  for (const p of g) for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    for (const [k, o] of [["x", "y"], ["y", "x"]]) {
      const ka = k === "x" ? "X" : "Y", oa = o === "x" ? "X" : "Y";
      if (Math.abs(a[ka] - b[ka]) > TOL || Math.abs(a[oa] - b[oa]) < m) continue;
      const c = (a[ka] + b[ka]) / 2, lo = Math.min(a[oa], b[oa]), hi = Math.max(a[oa], b[oa]), mid = (lo + hi) / 2 / G.SC;
      const pt = (v) => (k === "x" ? G.pointIn(g, v, mid) : G.pointIn(g, mid, v));
      const s = pt(c / G.SC + d) ? 1 : pt(c / G.SC - d) ? -1 : 0;
      if (s) out[k].push({ c, lo, hi, s });
    }
  }
  return out;
}
const dichCanh = (e, dx, dy) => ({ x: e.x.map((s) => ({ ...s, c: s.c + dx, lo: s.lo + dy, hi: s.hi + dy })), y: e.y.map((s) => ({ ...s, c: s.c + dy, lo: s.lo + dx, hi: s.hi + dx })) });

// tổng chiều dài đoạn trùng giữa 2 bộ cạnh (đơn vị mm)
function dTrung(e1, e2) {
  let L = 0;
  for (const k of ["x", "y"]) for (const a of e1[k]) for (const b of e2[k]) if (a.s === -b.s && Math.abs(a.c - b.c) <= TOL) L += Math.max(0, Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo));
  return L / G.SC;
}

// Ép phôi trùng cạnh. placed: mảng phôi (paths) đã xếp có khe. Trả về mảng mới cùng thứ tự.
export function epSat(placed, { maxSnap = 3, minLen = 3, hoTro = 0.3 } = {}) {
  const P = placed.map((g) => ({ g, b: G.bounds(g), e: canh(g, minLen), mv: { x: 0, y: 0 } })); // mv: phôi đã dời bao nhiêu (để phôi sau dời theo)
  const M = maxSnap * G.SC;
  const ok = (i, g2, b2, e2) => {
    for (let j = 0; j < P.length; j++) {
      if (j === i) continue; const q = P[j], qb = q.b;
      if (qb[0] > b2[2] + hoTro || qb[2] < b2[0] - hoTro || qb[1] > b2[3] + hoTro || qb[3] < b2[1] - hoTro) continue;
      if (G.area(G.inter(g2, q.g)) > 0.05) return false; // chồng lên nhau
      // khe hở chỗ không trùng cạnh (chỗ cong) phải ≥ hoTro: vùng giao với phôi kia nở hoTro chỉ được là dải dọc cạnh trùng
      const du = G.area(G.inter(g2, G.offset(q.g, hoTro, "miter"))), L = dTrung(e2, q.e);
      if (du > L * hoTro + 4 * hoTro + 0.05) return false; // + phần góc bo 2 đầu cạnh
    }
    return true;
  };
  for (let vong = 0; vong < 3; vong++) {
    let doi = false;
    for (const k of ["x", "y"]) {
      const ki = k === "x" ? 0 : 1, oi = 1 - ki;
      const order = P.map((p, i) => i).sort((a, b) => P[a].b[ki] - P[b].b[ki]);
      for (const i of order) {
        const p = P[i], ds = new Set();
        for (const a of p.e[k]) if (a.s === 1) for (let j = 0; j < P.length; j++) {
          if (j === i) continue; const q = P[j];
          if (q.b[oi] * G.SC > a.hi || q.b[oi + 2] * G.SC < a.lo) continue;
          for (const b of q.e[k]) {
            if (b.s !== -1) continue;
            const d = a.c - b.c;
            if (d > TOL && d <= M + q.mv[k] && Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo) >= minLen * G.SC) ds.add(d);
          }
        }
        for (const d of [...ds].sort((x, y) => x - y).slice(0, 4)) {
          const dx = k === "x" ? -d : 0, dy = k === "y" ? -d : 0;
          const g2 = G.translate(p.g, dx / G.SC, dy / G.SC), b2 = G.bounds(g2), e2 = dichCanh(p.e, dx, dy);
          if (ok(i, g2, b2, e2)) { P[i] = { g: g2, b: b2, e: e2, mv: { ...p.mv, [k]: p.mv[k] + d } }; doi = true; break; }
        }
      }
    }
    if (!doi) break;
  }
  const all = G.bounds([].concat(...P.map((p) => p.g)));
  return P.map((p) => G.translate(p.g, -all[0], -all[1]));
}

// Tách đường cắt: đoạn thẳng trùng giữa các vòng khác nhau chỉ giữ 1 lần.
// rings: [{p (path), lop}] → { kin: [{p, lop}] vòng kín giữ nguyên, mo: [{pts, lop}] đường hở, chung: số đoạn chung, bot: mm đường cắt bớt }
export function catChung(rings, { minLen = 0.5 } = {}) {
  const segs = { x: [], y: [] };
  rings.forEach((r, ri) => {
    const p = r.p; r.cut = p.map(() => []);
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      if (Math.abs(a.X - b.X) <= TOL && a.Y !== b.Y) segs.x.push({ ri, i, c: (a.X + b.X) / 2, lo: Math.min(a.Y, b.Y), hi: Math.max(a.Y, b.Y) });
      else if (Math.abs(a.Y - b.Y) <= TOL && a.X !== b.X) segs.y.push({ ri, i, c: (a.Y + b.Y) / 2, lo: Math.min(a.X, b.X), hi: Math.max(a.X, b.X) });
    }
  });
  const lines = []; let bot = 0;
  for (const k of ["x", "y"]) {
    const ss = segs[k].sort((a, b) => a.c - b.c);
    for (let s = 0; s < ss.length;) {
      let e = s + 1; while (e < ss.length && ss[e].c - ss[s].c <= TOL) e++;
      const cum = ss.slice(s, e); s = e;
      if (new Set(cum.map((q) => q.ri)).size < 2) continue;
      // đoạn có ≥ 2 vòng khác nhau cùng phủ
      const xs = [...new Set(cum.flatMap((q) => [q.lo, q.hi]))].sort((a, b) => a - b), shared = [];
      for (let t = 0; t + 1 < xs.length; t++) {
        const u = xs[t], v = xs[t + 1], own = new Set(cum.filter((q) => q.lo <= u && q.hi >= v).map((q) => q.ri));
        if (own.size < 2) continue;
        const last = shared[shared.length - 1];
        if (last && last[1] === u) last[1] = v; else shared.push([u, v]);
      }
      const c0 = cum[0].c;
      for (const [u, v] of shared) {
        if (v - u < minLen * G.SC) continue;
        const own = cum.filter((q) => q.lo < v && q.hi > u);
        for (const q of own) { rings[q.ri].cut[q.i].push([Math.max(u, q.lo), Math.min(v, q.hi)]); bot += (Math.min(v, q.hi) - Math.max(u, q.lo)) / G.SC; }
        bot -= (v - u) / G.SC;
        lines.push({ pts: k === "x" ? [{ X: c0, Y: u }, { X: c0, Y: v }] : [{ X: u, Y: c0 }, { X: v, Y: c0 }], lop: rings[own[0].ri].lop });
      }
    }
  }
  const kin = [], mo = [...lines];
  for (const r of rings) {
    const p = r.p, n = p.length;
    if (r.cut.every((c) => !c.length)) { kin.push({ p, lop: r.lop }); continue; }
    const chains = []; let cur = null;
    const add = (a, b) => {
      if (cur && cur[cur.length - 1].X === a.X && cur[cur.length - 1].Y === a.Y) cur.push(b);
      else { if (cur) chains.push(cur); cur = [a, b]; }
    };
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n], cuts = r.cut[i];
      if (!cuts.length) { add(a, b); continue; }
      // tham số dọc đoạn a→b theo trục chính
      const vert = Math.abs(a.X - b.X) <= TOL, A = vert ? a.Y : a.X, B = vert ? b.Y : b.X;
      const at = (v) => { const t = (v - A) / (B - A); return { X: Math.round(a.X + (b.X - a.X) * t), Y: Math.round(a.Y + (b.Y - a.Y) * t) }; };
      const ts = cuts.map(([u, v]) => [(u - A) / (B - A), (v - A) / (B - A)].sort((x, y) => x - y)).sort((x, y) => x[0] - y[0]);
      let t0 = 0;
      for (const [u, v] of ts) { if (u > t0 + 1e-9) add(t0 === 0 ? a : at(A + (B - A) * t0), at(A + (B - A) * u)); t0 = Math.max(t0, v); }
      if (t0 < 1 - 1e-9) add(at(A + (B - A) * t0), b);
    }
    if (cur) chains.push(cur);
    if (chains.length > 1) { const f = chains[0], l = chains[chains.length - 1]; if (l[l.length - 1].X === f[0].X && l[l.length - 1].Y === f[0].Y) { chains[0] = l.concat(f.slice(1)); chains.pop(); } }
    for (const c of chains) if (c.length >= 2) mo.push({ pts: c, lop: r.lop });
  }
  for (const r of rings) delete r.cut;
  return { kin, mo, chung: lines.length, bot };
}

// Sau khi xếp: kieu "trung" thì ép trùng cạnh. Trả về { placed, khe (chữ ghi trên phiếu/tấm) }
export function sauXep(placed, { kieu, gap, res }) {
  if (kieu !== "trung" || placed.length < 2) return { placed, khe: `cách ${gap}mm`, trung: false };
  const ep = epSat(placed, { maxSnap: gap + res * 4 + 1.5 }); // khe thật sau xếp lưới = khe + 1,5–4 ô lưới
  const r = catChung([].concat(...ep).map((p) => ({ p, lop: "" })));
  return { placed: ep, trung: true, khe: r.chung ? `trùng cạnh: ${r.chung} đoạn cắt chung, bớt ${r.bot >= 1000 ? (r.bot / 1000).toFixed(2).replace(".", ",") + "m" : Math.round(r.bot) + "mm"} đường cắt` : `trùng cạnh: không có cạnh thẳng nào ghép được, giữ khe ${gap}mm` };
}
