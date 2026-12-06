// Xếp phôi theo hình thật: thử 4 góc xoay, dò mọi vị trí trên lưới (FFT tương quan),
// ưu tiên chỗ không làm phình khổ đang dùng (lấp lòng khung, khe chữ), rồi thấp nhất, trái nhất.
import * as G from "./geom.js";
import { canh, sauXep } from "./trung.js";

const RECT = (x0, y0, x1, y1) => G.rect(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1));
// dải ngoài (ngoai = true) / trong các cạnh thẳng ngang-dọc ≥ 3mm của phôi, rộng w mm
function daiCanh(g, w, ngoai) {
  const e = canh(g, 3), r = [];
  for (const a of e.x) { const c = a.c / G.SC, d = (ngoai ? -a.s : a.s) * w; r.push(RECT(c, a.lo / G.SC, c + d, a.hi / G.SC)); }
  for (const a of e.y) { const c = a.c / G.SC, d = (ngoai ? -a.s : a.s) * w; r.push(RECT(a.lo / G.SC, c, a.hi / G.SC, c + d)); }
  return r.length ? G.union(...r) : [];
}

// trung > 0 (mm): xếp ưu tiên trùng cạnh — trong các chỗ không làm phình khổ quá tolTrung, chọn chỗ có nhiều
// cạnh thẳng đối diện với phôi đã đặt nhất (dải rộng trung mm ngoài cạnh thẳng phôi mới ∩ dải trong cạnh thẳng phôi cũ).
export async function xep(units, { gap = 1, width = 600, res = 0.8, onTick, theoKhung = false, trung = 0, tolTrung = 0.03 } = {}) {
  const n = units.length;
  if (!n) return [];
  const half = gap / 2 + res * 0.75;
  const Wsheet = Math.ceil(width / res);
  // theoKhung: phôi có khổ ngoài to (khung/viền rỗng) đặt trước để phôi khác lấp vào lòng
  const khung = (u) => { const b = G.bounds(u); return (b[2] - b[0]) * (b[3] - b[1]); };
  const order = units.map((u, i) => i).sort(theoKhung ? (a, b) => khung(units[b]) - khung(units[a]) : (a, b) => G.area(units[b]) - G.area(units[a]));
  const placed = new Array(n);
  let occ = new Uint8Array(0), occE = new Uint8Array(0), occH = 0, usedW = 0, usedH = 0;
  const grow = (h) => { if (h <= occH) return; const nh = Math.max(h, occH * 2, 256); const o = new Uint8Array(nh * Wsheet); o.set(occ); occ = o; if (trung) { const e = new Uint8Array(nh * Wsheet); e.set(occE); occE = e; } occH = nh; };
  const eo = trung ? Math.ceil(trung / res) + 1 : 0; // lề ô lưới quanh mặt nạ dải cạnh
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
        const c = { ang, g, b, mw, mh, m };
        if (trung) { const so = daiCanh(g, trung, true); c.sm = so.length ? G.rasterize(so, b[0] - eo * res, b[1] - eo * res, res, mw + 2 * eo, mh + 2 * eo) : null; c.si = daiCanh(g, trung, false); }
        cands.push(c);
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
      const H = G.pow2(usedH + maxMh + 2 + 2 * eo), W = G.pow2(Math.min(Wsheet, usedW + maxMw + 2) + 2 * eo), Wl = Math.min(W, Wsheet);
      grow(H);
      const N = W * H;
      const ore = new Float64Array(N), oim = new Float64Array(N);
      for (let y = 0; y < Math.min(H, occH); y++) { const so = y * Wsheet, d = y * W; for (let x = 0; x < Wl; x++) ore[d + x] = occ[so + x]; for (let x = Wl; x < W; x++) ore[d + x] = 1; }
      G.fft2(ore, oim, W, H, false);
      let ere = null, eim = null; // phổ dải trong cạnh thẳng các phôi đã đặt
      if (trung) { ere = new Float64Array(N); eim = new Float64Array(N); for (let y = 0; y < Math.min(H, occH); y++) { const so = y * Wsheet, d = y * W; for (let x = 0; x < Wl; x++) ere[d + x] = occE[so + x]; } G.fft2(ere, eim, W, H, false); }
      const L0 = usedW * usedH, thr = L0 * (1 + tolTrung);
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
        const [pr, pi] = tuongQuan(ore, oim, zr, zi, W, H);
        G.fft2(pr, pi, W, H, true);
        let cr = null, ci = null; // số ô dải cạnh đối diện ở mỗi vị trí
        if (trung && (A.sm || (Bc && Bc.sm))) {
          const sk2 = "s" + sk; let sr, si;
          if (specCache.has(sk2)) [sr, si] = specCache.get(sk2);
          else {
            sr = new Float64Array(N); si = new Float64Array(N); const w2 = A.mw + 2 * eo;
            if (A.sm) for (let y = 0; y < A.mh + 2 * eo; y++) for (let x = 0; x < w2; x++) sr[y * W + x] = A.sm[y * w2 + x];
            if (Bc && Bc.sm) { const wb = Bc.mw + 2 * eo; for (let y = 0; y < Bc.mh + 2 * eo; y++) for (let x = 0; x < wb; x++) si[y * W + x] = Bc.sm[y * wb + x]; }
            G.fft2(sr, si, W, H, false); specCache.set(sk2, [sr, si]);
          }
          [cr, ci] = tuongQuan(ere, eim, sr, si, W, H); G.fft2(cr, ci, W, H, true);
        }
        for (const [c, arr, carr] of [[A, pr, cr], [Bc, pi, ci]]) {
          if (!c) continue;
          for (let r0 = 0; r0 + c.mh <= H; r0++) {
            for (let c0 = 0; c0 + c.mw <= Wl; c0++) {
              if (arr[r0 * W + c0] >= 0.5) continue;
              const nw = Math.max(usedW, c0 + c.mw), nh = Math.max(usedH, r0 + c.mh);
              const s1 = nw * nh, s2 = r0 + c.mh;
              if (trung) { // ưu tiên trùng cạnh trong ngưỡng phình khổ
                const tg = carr && s1 <= thr ? Math.round(carr[((r0 - eo + H) % H) * W + ((c0 - eo + W) % W)]) : 0, ok = tg > 0;
                const k1 = ok ? 0 : 1, k2 = ok ? -tg : 0;
                if (!best || k1 < best.k1 || (k1 === best.k1 && (k2 < best.k2 || (k2 === best.k2 && (s1 < best.s1 || (s1 === best.s1 && (s2 < best.s2 || (s2 === best.s2 && c0 < best.c0)))))))) best = { c, r0, c0, s1, s2, k1, k2 };
              } else if (!best || s1 < best.s1 || (s1 === best.s1 && (s2 < best.s2 || (s2 === best.s2 && c0 < best.c0)))) best = { c, r0, c0, s1, s2, k1: 1, k2: 0 };
            }
          }
        }
      }
    }
    const { c, r0, c0 } = best;
    placed[i] = G.translate(c.g, c0 * res - c.b[0], r0 * res - c.b[1]);
    grow(r0 + c.mh);
    for (let y = 0; y < c.mh; y++) { const so = (r0 + y) * Wsheet + c0, mo = y * c.mw; for (let x = 0; x < c.mw; x++) if (c.m[mo + x]) occ[so + x] = 1; }
    if (trung && c.si.length) { // dải trong cạnh thẳng của phôi vừa đặt, toạ độ tấm
      const si = G.translate(c.si, c0 * res - c.b[0], r0 * res - c.b[1]), sb = G.bounds(si), y0 = Math.max(0, Math.floor(sb[1] / res)), x0 = Math.max(0, Math.floor(sb[0] / res));
      const w2 = Math.min(Wsheet - x0, Math.ceil(sb[2] / res) - x0 + 1), h2 = Math.ceil(sb[3] / res) - y0 + 1;
      if (w2 > 0) { grow(y0 + h2); const mk = G.rasterize(si, x0 * res, y0 * res, res, w2, h2); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) if (mk[y * w2 + x]) occE[(y0 + y) * Wsheet + x0 + x] = 1; }
    }
    usedH = Math.max(usedH, r0 + c.mh); usedW = Math.max(usedW, c0 + c.mw);
    if (onTick) await onTick(t + 1, n);
  }
  const all = G.bounds([].concat(...placed));
  return placed.map((p) => G.translate(p, -all[0], -all[1]));
}

// tương quan O với 2 mặt nạ thực đóng gói Z = M1 + i·M2 (phổ): trả về phổ O·conj(M1) + i·O·conj(M2)
function tuongQuan(ore, oim, zr, zi, W, H) {
  const N = W * H, pr = new Float64Array(N), pi = new Float64Array(N);
  for (let y = 0; y < H; y++) {
    const ny = (H - y) % H;
    for (let x = 0; x < W; x++) {
      const idx = y * W + x, nidx = ny * W + ((W - x) % W);
      const ar = zr[idx], ai = zi[idx], br = zr[nidx], bi = -zi[nidx];
      const m1r = (ar + br) / 2, m1i = (ai + bi) / 2;
      const m2r = (ai - bi) / 2, m2i = -(ar - br) / 2;
      const or_ = ore[idx], oi = oim[idx];
      const p1r = or_ * m1r + oi * m1i, p1i = oi * m1r - or_ * m1i;
      const p2r = or_ * m2r + oi * m2i, p2i = oi * m2r - or_ * m2i;
      pr[idx] = p1r - p2i; pi[idx] = p1i + p2r;
    }
  }
  return [pr, pi];
}

// Xếp kiểu trùng cạnh tối ưu: thử (1) xếp thường rồi ép, (2) xếp ưu tiên cạnh đối diện rồi ép;
// lấy cách cắt ít đường hơn, miễn khổ tấm không to hơn quá 3%. kieu != "trung" thì như xếp thường.
export async function xepCat(units, { kieu = "cach", gap = 1, width = 600, res = 0.8, onTick, theoKhung = false } = {}) {
  const a = sauXep(await xep(units, { gap, width, res, onTick, theoKhung }), { kieu, gap, res });
  if (kieu !== "trung" || units.length < 2) return a;
  const b = sauXep(await xep(units, { gap, width, res, onTick, theoKhung, trung: gap + res * 3 + 1 }), { kieu, gap, res });
  const dt = (r) => { const q = G.bounds([].concat(...r.placed)); return (q[2] - q[0]) * (q[3] - q[1]); };
  return b.cat < a.cat - 1 && dt(b) <= dt(a) * 1.03 ? b : a;
}
