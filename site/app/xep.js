// Xếp phôi theo hình thật: thử 4 góc xoay, dò mọi vị trí trên lưới (FFT tương quan),
// ưu tiên chỗ không làm phình khổ đang dùng (lấp lòng khung, khe chữ), rồi thấp nhất, trái nhất.
import * as G from "./geom.js";

export async function xep(units, { gap = 1, width = 600, res = 0.8, onTick, theoKhung = false } = {}) {
  const n = units.length;
  if (!n) return [];
  const half = gap / 2 + res * 0.75;
  const Wsheet = Math.ceil(width / res);
  // theoKhung: phôi có khổ ngoài to (khung/viền rỗng) đặt trước để phôi khác lấp vào lòng
  const khung = (u) => { const b = G.bounds(u); return (b[2] - b[0]) * (b[3] - b[1]); };
  const order = units.map((u, i) => i).sort(theoKhung ? (a, b) => khung(units[b]) - khung(units[a]) : (a, b) => G.area(units[b]) - G.area(units[a]));
  const placed = new Array(n);
  let occ = new Uint8Array(0), occH = 0, usedW = 0, usedH = 0;
  const grow = (h) => { if (h <= occH) return; const nh = Math.max(h, occH * 2, 256); const o = new Uint8Array(nh * Wsheet); o.set(occ); occ = o; occH = nh; };
  // Phôi giống hệt nhau (phôi dư x3, chữ lặp lại): dùng chung mặt nạ 4 góc xoay và phổ FFT của mặt nạ.
  // Kết quả không đổi so với tính lại, chỉ bỏ phần tính trùng.
  const keyOf = (u) => { const b = G.bounds(u), x0 = Math.round(b[0] * G.SC), y0 = Math.round(b[1] * G.SC); return u.map((r) => r.map((q) => (q.X - x0) + "," + (q.Y - y0)).join(" ")).join("|"); };
  let prevKey = null, prevCands = null, specCache = null; // specCache: {W,H,k -> [zr,zi]}

  for (let t = 0; t < n; t++) {
    const i = order[t];
    const u = units[i];
    const key = keyOf(u);
    let cands;
    if (key === prevKey) cands = prevCands;
    else {
      const [cx, cy] = G.centroid(u);
      cands = [];
      for (const ang of [0, 90, 180, 270]) {
        const g = ang ? G.rotate(u, ang, cx, cy) : u;
        const gb = G.offset(g, half, "miter");
        const b = G.bounds(gb);
        const mw = Math.ceil((b[2] - b[0]) / res) + 1, mh = Math.ceil((b[3] - b[1]) / res) + 1;
        if (mw > Wsheet) continue;
        const m = G.rasterize(gb, b[0], b[1], res, mw, mh);
        cands.push({ ang, g, b, mw, mh, m });
      }
      prevKey = key; prevCands = cands; specCache = new Map();
    }
    if (!cands.length) throw new Error("Phôi rộng hơn khổ tấm");
    let best = null;
    if (usedH === 0) {
      const c = cands.reduce((a, c2) => (c2.mw * c2.mh < a.mw * a.mh ? c2 : a));
      best = { c, r0: 0, c0: 0 };
    } else {
      const maxMh = Math.max(...cands.map((c) => c.mh)), maxMw = Math.max(...cands.map((c) => c.mw));
      const H = G.pow2(usedH + maxMh + 2), W = G.pow2(Math.min(Wsheet, usedW + maxMw + 2)), Wl = Math.min(W, Wsheet);
      grow(H);
      const N = W * H;
      const ore = new Float64Array(N), oim = new Float64Array(N);
      for (let y = 0; y < Math.min(H, occH); y++) { const so = y * Wsheet, d = y * W; for (let x = 0; x < Wl; x++) ore[d + x] = occ[so + x]; for (let x = Wl; x < W; x++) ore[d + x] = 1; }
      G.fft2(ore, oim, W, H, false);
      for (let k = 0; k < cands.length; k += 2) {
        const A = cands[k], Bc = cands[k + 1];
        const sk = W + "x" + H + ":" + k;
        let zr, zi;
        if (specCache.has(sk)) [zr, zi] = specCache.get(sk);
        else {
          zr = new Float64Array(N); zi = new Float64Array(N);
          for (let y = 0; y < A.mh; y++) for (let x = 0; x < A.mw; x++) zr[y * W + x] = A.m[y * A.mw + x];
          if (Bc) for (let y = 0; y < Bc.mh; y++) for (let x = 0; x < Bc.mw; x++) zi[y * W + x] = Bc.m[y * Bc.mw + x];
          G.fft2(zr, zi, W, H, false);
          specCache.set(sk, [zr, zi]); // phổ chỉ đọc ở dưới, giữ lại cho phôi giống hệt kế tiếp
        }
        // tách phổ 2 mặt nạ thực, nhân O * conj(M)
        const pr = new Float64Array(N), pi = new Float64Array(N);
        for (let y = 0; y < H; y++) {
          const ny = (H - y) % H;
          for (let x = 0; x < W; x++) {
            const idx = y * W + x, nidx = ny * W + ((W - x) % W);
            const ar = zr[idx], ai = zi[idx], br = zr[nidx], bi = -zi[nidx];
            const m1r = (ar + br) / 2, m1i = (ai + bi) / 2;          // M1
            const m2r = (ai - bi) / 2, m2i = -(ar - br) / 2;         // M2
            const or_ = ore[idx], oi = oim[idx];
            const p1r = or_ * m1r + oi * m1i, p1i = oi * m1r - or_ * m1i; // O*conj(M1)
            const p2r = or_ * m2r + oi * m2i, p2i = oi * m2r - or_ * m2i; // O*conj(M2)
            pr[idx] = p1r - p2i; pi[idx] = p1i + p2r;                  // P1 + i*P2
          }
        }
        G.fft2(pr, pi, W, H, true);
        for (const [c, arr] of [[A, pr], [Bc, pi]]) {
          if (!c) continue;
          for (let r0 = 0; r0 + c.mh <= H; r0++) {
            for (let c0 = 0; c0 + c.mw <= Wl; c0++) {
              if (arr[r0 * W + c0] >= 0.5) continue;
              const nw = Math.max(usedW, c0 + c.mw), nh = Math.max(usedH, r0 + c.mh);
              const s1 = nw * nh, s2 = r0 + c.mh;
              if (!best || s1 < best.s1 || (s1 === best.s1 && (s2 < best.s2 || (s2 === best.s2 && c0 < best.c0)))) best = { c, r0, c0, s1, s2 };
            }
          }
        }
      }
    }
    const { c, r0, c0 } = best;
    placed[i] = G.translate(c.g, c0 * res - c.b[0], r0 * res - c.b[1]);
    grow(r0 + c.mh);
    for (let y = 0; y < c.mh; y++) { const so = (r0 + y) * Wsheet + c0, mo = y * c.mw; for (let x = 0; x < c.mw; x++) if (c.m[mo + x]) occ[so + x] = 1; }
    usedH = Math.max(usedH, r0 + c.mh); usedW = Math.max(usedW, c0 + c.mw);
    if (onTick) await onTick(t + 1, n);
  }
  const all = G.bounds([].concat(...placed));
  return placed.map((p) => G.translate(p, -all[0], -all[1]));
}
