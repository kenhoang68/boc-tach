// Làm nét logo mờ (logo phẳng vài màu đặc): tìm bảng màu thật, phóng to từng lớp màu rồi
// vẽ lại mép sắc. Không dùng cho ảnh chụp / ảnh chuyển màu (sẽ bị bệt màu) — kiểm tra bằng laLogo().

const sq = (x) => x * x;

function median3(px, w, h) { // lọc trung vị 3×3 từng kênh màu → bớt nhiễu JPEG
  const o = new Float32Array(w * h * 3), v = new Float32Array(9);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = Math.min(h - 1, Math.max(0, y + dy)), xx = Math.min(w - 1, Math.max(0, x + dx));
      v[n++] = px[(yy * w + xx) * 4 + c];
    }
    v.sort(); o[(y * w + x) * 3 + c] = v[4];
  }
  return o;
}

// bảng màu: chỉ lấy điểm "lõi" (không nằm ở mép mờ); khởi tạo xa nhất để màu ít điểm (tim nhỏ) vẫn có cụm riêng
export function bangMau(m, w, h, alpha, { maxK = 8, nguong = 45 } = {}) {
  const core = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x; if (alpha && alpha[i] < 250) continue;
    let g = 0;
    for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const j = (y + dy) * w + x + dx;
      g = Math.max(g, Math.abs(m[i * 3] - m[j * 3]) + Math.abs(m[i * 3 + 1] - m[j * 3 + 1]) + Math.abs(m[i * 3 + 2] - m[j * 3 + 2]));
    }
    if (g < 12) core.push(i);
  }
  const step = Math.max(1, Math.floor(core.length / 60000)), a = [];
  for (let k = 0; k < core.length; k += step) { const i = core[k]; a.push([m[i * 3], m[i * 3 + 1], m[i * 3 + 2]]); }
  if (!a.length) return [];
  const d2 = (p, q) => sq(p[0] - q[0]) + sq(p[1] - q[1]) + sq(p[2] - q[2]);
  const med = (arr) => [0, 1, 2].map((c) => { const s = arr.map((p) => p[c]).sort((x, y) => x - y); return s[s.length >> 1]; });
  let c = [med(a)];
  const dmin = a.map((p) => d2(p, c[0]));
  while (c.length < maxK) {
    let bi = 0; for (let i = 1; i < a.length; i++) if (dmin[i] > dmin[bi]) bi = i;
    if (dmin[bi] < nguong * nguong) break; // không còn màu nào khác hẳn
    c.push(a[bi]); for (let i = 0; i < a.length; i++) dmin[i] = Math.min(dmin[i], d2(a[i], a[bi]));
  }
  for (let it = 0; it < 20; it++) {
    const g = c.map(() => []);
    for (const p of a) { let b = 0, bd = Infinity; c.forEach((q, k) => { const d = d2(p, q); if (d < bd) { bd = d; b = k; } }); g[b].push(p); }
    const n = c.map((q, k) => (g[k].length ? med(g[k]) : q));
    if (n.every((q, k) => d2(q, c[k]) < 0.5)) { c = n; break; } c = n;
  }
  // trắng gần trắng → trắng tinh, đen gần đen → đen đặc
  return c.map((q) => (q.every((v) => v > 238) ? [255, 255, 255] : q.every((v) => v < 22) ? [0, 0, 0] : q.map(Math.round)));
}

// ảnh có phải logo phẳng không: phần lớn điểm nằm gần 1 màu trong bảng
export function laLogo(rgba, w, h) {
  const m = median3(rgba, w, h), al = alphaOf(rgba, w, h), c = bangMau(m, w, h, al);
  if (!c.length) return { ok: false, pal: c, khop: 0 };
  let n = 0, ok = 0;
  for (let i = 0; i < w * h; i += 3) {
    if (al && al[i] < 250) continue; n++;
    let bd = Infinity; for (const q of c) bd = Math.min(bd, sq(m[i * 3] - q[0]) + sq(m[i * 3 + 1] - q[1]) + sq(m[i * 3 + 2] - q[2]));
    if (bd < 30 * 30) ok++;
  }
  const khop = n ? ok / n : 0;
  return { ok: c.length <= 8 && khop > 0.8, pal: c, khop };
}
function alphaOf(rgba, w, h) {
  let co = false; for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) { co = true; break; }
  if (!co) return null;
  const a = new Uint8ClampedArray(w * h); for (let i = 0; i < w * h; i++) a[i] = rgba[i * 4 + 3]; return a;
}

function blur(f, w, h, sg) { // làm mờ Gauss tách 2 chiều, độ lệch sg (điểm ảnh)
  const r = Math.ceil(sg * 3), ker = []; let z = 0;
  for (let d = -r; d <= r; d++) { const v = Math.exp(-(d * d) / (2 * sg * sg)); ker.push(v); z += v; }
  for (let i = 0; i < ker.length; i++) ker[i] /= z;
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let d = -r; d <= r; d++) s += ker[d + r] * f[y * w + Math.min(w - 1, Math.max(0, x + d))]; t[y * w + x] = s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let d = -r; d <= r; d++) s += ker[d + r] * t[Math.min(h - 1, Math.max(0, y + d)) * w + x]; o[y * w + x] = s; }
  return o;
}
const cub = (t) => { t = Math.abs(t); return t < 1 ? 1.5 * t ** 3 - 2.5 * t * t + 1 : t < 2 ? -0.5 * t ** 3 + 2.5 * t * t - 4 * t + 2 : 0; };

// phóng to S lần (S nguyên 2..4). Trả { rgba, w, h, pal }
export function lamNet(rgba, w, h, { S = 4, pal, mem: Tm = 70, muot = 1.2, sac = 2, r = 3 } = {}) {
  const m = median3(rgba, w, h), al = alphaOf(rgba, w, h);
  pal = pal || bangMau(m, w, h, al);
  const K = pal.length;
  if (K < 2) throw new Error("Ảnh chỉ có 1 màu, không cần làm nét");
  // độ thuộc mỗi màu tại từng điểm ảnh gốc (mềm, theo khoảng cách màu)
  const mem = pal.map(() => new Float32Array(w * h)), T = 2 * Tm * Tm;
  for (let i = 0; i < w * h; i++) {
    let s = 0; const e = new Float32Array(K), base = [m[i * 3], m[i * 3 + 1], m[i * 3 + 2]];
    let dmin = Infinity; const dd = pal.map((q) => { const d = sq(base[0] - q[0]) + sq(base[1] - q[1]) + sq(base[2] - q[2]); dmin = Math.min(dmin, d); return d; });
    for (let k = 0; k < K; k++) { e[k] = Math.exp(-(dd[k] - dmin) / T); s += e[k]; }
    for (let k = 0; k < K; k++) mem[k][i] = e[k] / s;
  }
  // làm mượt nhẹ (bớt mép gợn do nhiễu JPEG) rồi làm sắc vùng rộng hơn (bù độ nhòe của ảnh gốc)
  // → mép trơn mà vẫn giữ chi tiết nhỏ như khe trái tim
  for (let k = 0; k < K; k++) { const a = blur(mem[k], w, h, muot), b = blur(mem[k], w, h, r); for (let i = 0; i < w * h; i++) mem[k][i] = a[i] + sac * (a[i] - b[i]); }
  // phóng to bicubic từng lớp ở 2S rồi chọn lớp lớn nhất; gộp 2×2 → mép mịn khử răng cưa
  const F = 2 * S, W2 = w * F, H2 = h * F, W = w * S, H = h * S;
  const acc = new Float32Array(W * H * 3), aOut = new Uint8ClampedArray(W * H);
  const wx = new Float32Array(W2 * 4), ix = new Int32Array(W2 * 4);
  for (let X = 0; X < W2; X++) { const sx = (X + 0.5) / F - 0.5, x0 = Math.floor(sx); for (let j = 0; j < 4; j++) { ix[X * 4 + j] = Math.min(w - 1, Math.max(0, x0 - 1 + j)); wx[X * 4 + j] = cub(sx - (x0 - 1 + j)); } }
  const v = new Float32Array(K);
  for (let Y = 0; Y < H2; Y++) {
    const sy = (Y + 0.5) / F - 0.5, y0 = Math.floor(sy), iy = [], wy = [];
    for (let j = 0; j < 4; j++) { iy.push(Math.min(h - 1, Math.max(0, y0 - 1 + j))); wy.push(cub(sy - (y0 - 1 + j))); }
    for (let X = 0; X < W2; X++) {
      v.fill(0);
      for (let a = 0; a < 4; a++) { const r = iy[a] * w, ya = wy[a]; if (!ya) continue;
        for (let b = 0; b < 4; b++) { const wt = ya * wx[X * 4 + b]; if (!wt) continue; const i = r + ix[X * 4 + b]; for (let k = 0; k < K; k++) v[k] += wt * mem[k][i]; } }
      let bk = 0; for (let k = 1; k < K; k++) if (v[k] > v[bk]) bk = k;
      const o = ((Y >> 1) * W + (X >> 1)) * 3, q = pal[bk];
      acc[o] += q[0]; acc[o + 1] += q[1]; acc[o + 2] += q[2];
    }
  }
  const out = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { out[i * 4] = acc[i * 3] / 4; out[i * 4 + 1] = acc[i * 3 + 1] / 4; out[i * 4 + 2] = acc[i * 3 + 2] / 4; out[i * 4 + 3] = 255; }
  if (al) phongAlpha(al, w, h, S, out);
  return { rgba: out, w: W, h: H, pal };
}

// ---------- AI phóng ảnh (Real-ESRGAN anime ×4) ----------
// chay(inp, w, h): inp Float32 [3·h·w] RGB 0..1 → Float32 [3·4h·4w]. Chạy theo ô 192px chồng mép 12px cho đỡ tốn bộ nhớ.
export async function aiPhongTo(rgba, w, h, chay, onTick) {
  const T = 192, P = 12, W4 = w * 4, H4 = h * 4, out = new Uint8ClampedArray(W4 * H4 * 4), o = [];
  for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) o.push([x, y]);
  for (const [i, [x0, y0]] of o.entries()) {
    const ax = Math.max(0, x0 - P), ay = Math.max(0, y0 - P), tw = Math.min(w, x0 + T + P) - ax, th = Math.min(h, y0 + T + P) - ay, N = tw * th;
    const inp = new Float32Array(3 * N);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const s = ((ay + y) * w + ax + x) * 4, d = y * tw + x; inp[d] = rgba[s] / 255; inp[N + d] = rgba[s + 1] / 255; inp[2 * N + d] = rgba[s + 2] / 255; }
    const r = await chay(inp, tw, th), ow = tw * 4, n = ow * th * 4;
    const x1 = Math.min(w, x0 + T) * 4, y1 = Math.min(h, y0 + T) * 4;
    for (let Y = y0 * 4; Y < y1; Y++) for (let X = x0 * 4; X < x1; X++) {
      const s = (Y - ay * 4) * ow + X - ax * 4, d = (Y * W4 + X) * 4;
      out[d] = r[s] * 255 + 0.5; out[d + 1] = r[n + s] * 255 + 0.5; out[d + 2] = r[2 * n + s] * 255 + 0.5; out[d + 3] = 255;
    }
    if (onTick) await onTick((i + 1) / o.length);
  }
  const al = alphaOf(rgba, w, h);
  if (al) phongAlpha(al, w, h, 4, out);
  return { rgba: out, w: W4, h: H4 };
}
function phongAlpha(al, w, h, S, out) { // kênh trong suốt: phóng song tuyến, mép theo ngưỡng 50%
  const W = w * S, H = h * S;
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const sx = Math.min(w - 1, Math.max(0, (X + 0.5) / S - 0.5)), sy = Math.min(h - 1, Math.max(0, (Y + 0.5) / S - 0.5));
    const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
    const a = (al[y0 * w + x0] * (1 - fx) + al[y0 * w + x1] * fx) * (1 - fy) + (al[y1 * w + x0] * (1 - fx) + al[y1 * w + x1] * fx) * fy;
    out[(Y * W + X) * 4 + 3] = Math.max(0, Math.min(255, (a - 128) * 3 + 128));
  }
}
// thu từ ×4 về ×S (S = 2, 3) bằng trung bình vùng
export function thuNho(r, w, h, S) {
  const W = w * S, H = h * S, k = 4 / S, out = new Uint8ClampedArray(W * H * 4);
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const xa = Math.floor(X * k), xb = Math.max(xa + 1, Math.floor((X + 1) * k)), ya = Math.floor(Y * k), yb = Math.max(ya + 1, Math.floor((Y + 1) * k));
    const t = [0, 0, 0, 0]; let n = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) { const s = (y * r.w + x) * 4; t[0] += r.rgba[s]; t[1] += r.rgba[s + 1]; t[2] += r.rgba[s + 2]; t[3] += r.rgba[s + 3]; n++; }
    const d = (Y * W + X) * 4; out[d] = t[0] / n; out[d + 1] = t[1] / n; out[d + 2] = t[2] / n; out[d + 3] = t[3] / n;
  }
  return { rgba: out, w: W, h: H };
}
// logo phẳng sau AI: điểm nào gần 1 màu trong bảng thì về đúng màu đó (màu đặc, in UV đều); điểm ở mép giữ nguyên (mép mịn)
export function donMau(r, pal, nguong = 45) {
  // điểm ở mép: kéo về đúng đoạn pha giữa 2 màu gần nhất (bỏ viền xám/sậm AI tạo quanh chữ)
  const p = r.rgba, n2 = nguong * nguong, K = pal.length;
  for (let i = 0; i < p.length; i += 4) {
    let a = -1, b = -1, da = Infinity, db = Infinity;
    for (let k = 0; k < K; k++) { const q = pal[k], d = sq(p[i] - q[0]) + sq(p[i + 1] - q[1]) + sq(p[i + 2] - q[2]);
      if (d < da) { db = da; b = a; da = d; a = k; } else if (d < db) { db = d; b = k; } }
    const A = pal[a];
    if (da < n2 || b < 0) { p[i] = A[0]; p[i + 1] = A[1]; p[i + 2] = A[2]; continue; }
    const B = pal[b], v = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    const t = L ? Math.max(0, Math.min(1, ((p[i] - A[0]) * v[0] + (p[i + 1] - A[1]) * v[1] + (p[i + 2] - A[2]) * v[2]) / L)) : 0;
    p[i] = A[0] + t * v[0]; p[i + 1] = A[1] + t * v[1]; p[i + 2] = A[2] + t * v[2];
  }
  return r;
}
const laQR = (t, w, h) => Math.abs(w - h) <= 2 && t.pal.length <= 2 && t.pal.every((q) => q.every((v) => v < 60) || q.every((v) => v > 200));

// Làm nét mọi ảnh mờ trong phần in của file PDF/AI: thay ảnh gốc bằng ảnh đã phóng to (giữ nguyên vị trí, khung, mặt nạ).
// images: cap.images (khung mm + số điểm ảnh) để tính dpi thật.
// ai: { chay } (AI phóng ảnh) — không có thì chỉ làm được logo phẳng. onTick(tỉ lệ, chữ) báo tiến độ.
// Trả { bytes, lam: [{w,h,S,dpi,cach}], bo: [{w,h,ly}] }
// dấu nhận dạng 1 ảnh trong PDF (cỡ + điểm ảnh lấy mẫu): để biết ảnh trên biển là đối tượng ảnh nào trong file
export function dauAnh(img) {
  const w = img.getWidth(), h = img.getHeight(); let x = 2166136261;
  try { const px = img.toPixmap().getPixels(), n = px.length, b = Math.max(1, Math.floor(n / 40009)); for (let i = 0; i < n; i += b) x = Math.imul(x ^ px[i], 16777619) >>> 0; } catch (e) {}
  return `${w}x${h}:${x}`;
}
// chi(dấu): chỉ làm các ảnh được chọn · sau(dấu, { dpi } | { ly }): báo kết quả từng ảnh
export async function lamNetPdf(mupdf, doc, images, { dpiMax = 200, pxMax = 4000, ai = null, onTick = null, chiAnhThat = false, chi = null, sau = null } = {}) {
  const pdf = doc.asPDF ? doc.asPDF() : doc;
  if (!pdf || !pdf.findPage) throw new Error("File không phải PDF/AI, không làm nét được");
  const dpiOf = (w, h) => { let d = Infinity; for (const b of images) if (b.px && b.px[0] === w && b.px[1] === h) d = Math.min(d, (w / (b[2] - b[0])) * 25.4); return d; };
  // gom danh sách ảnh (theo số đối tượng, ảnh dùng nhiều chỗ chỉ làm 1 lần)
  const viTri = new Map(); // id → { ref, cho: [[dict XObject, tên]] }
  const duyet = (res, sau) => {
    if (!res || res.isNull() || sau > 10) return;
    const xo = res.get("XObject"); if (!xo || !xo.isDictionary()) return;
    const ds = []; xo.forEach((v, k) => ds.push([k, v]));
    for (const [k, ref] of ds) {
      const o = ref.resolve(), sub = o.get("Subtype"), loai = sub && sub.isName() ? sub.asName() : "";
      if (loai === "Form") { duyet(o.get("Resources"), sau + 1); continue; }
      if (loai !== "Image" || !ref.isIndirect()) continue;
      const id = ref.asIndirect(); if (!viTri.has(id)) viTri.set(id, { ref, cho: [] }); viTri.get(id).cho.push([xo, k]);
    }
  };
  for (let i = 0, n = pdf.countPages(); i < n; i++) { const pg = pdf.findPage(i); duyet(pg.getInheritable ? pg.getInheritable("Resources") : pg.get("Resources"), 0); }
  const that = (w, h) => images.some((b) => b.that && b.px && b.px[0] === w && b.px[1] === h);
  const lam = [], bo = [], ds = [...viTri.values()];
  for (const [i, { ref, cho }] of ds.entries()) {
    const img = pdf.loadImage(ref); if (img.getImageMask()) continue;
    const w = img.getWidth(), h = img.getHeight(), dpi = dpiOf(w, h), S = Math.min(4, Math.floor(pxMax / Math.max(w, h)));
    if (chiAnhThat && !that(w, h)) continue; // biển số: ảnh hiệu ứng mockup không in → không cần làm nét
    const dau = chi || sau ? dauAnh(img) : ""; if (chi && !chi(dau)) continue;
    const thoi = (ly) => { bo.push({ w, h, ly }); if (sau) sau(dau, { ly }); };
    if (dpi >= dpiMax) { thoi("đã đủ nét"); continue; }
    if (S < 2) { thoi("ảnh quá lớn"); continue; }
    let pm = img.toPixmap();
    if (pm.getColorSpace() && pm.getColorSpace().getNumberOfComponents() !== 3) pm = pm.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, false);
    const n = pm.getNumberOfComponents(), st = pm.getStride(), src = pm.getPixels(), rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * st + x * n, d = (y * w + x) * 4;
      rgba[d] = src[o]; rgba[d + 1] = src[o + 1]; rgba[d + 2] = src[o + 2]; rgba[d + 3] = n === 4 ? src[o + 3] : 255; }
    try { // mặt nạ trong suốt (SMask) cùng cỡ: chỉ xét phần nhìn thấy khi nhận logo
      const mk = img.getMask();
      if (mk && mk.getWidth() === w && mk.getHeight() === h) { const mp = mk.toPixmap(), mn = mp.getNumberOfComponents(), ms = mp.getStride(), mx = mp.getPixels();
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba[(y * w + x) * 4 + 3] = mx[y * ms + x * mn]; }
    } catch (e) {}
    const t = laLogo(rgba, w, h);
    if (t.ok && laQR(t, w, h)) { thoi("mã QR giữ nguyên"); continue; }
    let r, cach;
    const tick = onTick ? (p) => onTick((i + p) / ds.length, `Đang làm nét ảnh ${i + 1}/${ds.length} (${w}×${h}px)…`) : null;
    if (ai) {
      r = await aiPhongTo(rgba, w, h, ai.chay, tick);
      if (S < 4) r = thuNho(r, w, h, S);
      if (t.ok) donMau(r, t.pal);
      cach = t.ok ? "logo" : "ai";
    } else if (t.ok) { r = lamNet(rgba, w, h, { S, pal: t.pal }); cach = "logo"; }
    else { thoi("hình nhiều màu cần AI"); continue; }
    const np = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, r.w, r.h], false), dst = np.getPixels(), ns = np.getStride();
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const o = y * ns + x * 3, s = (y * r.w + x) * 4; dst[o] = r.rgba[s]; dst[o + 1] = r.rgba[s + 1]; dst[o + 2] = r.rgba[s + 2]; }
    const nref = pdf.addImage(new mupdf.Image(np)), old = ref.resolve(), nd = nref.resolve();
    for (const k of ["SMask", "Mask"]) { const v = old.get(k); if (v && !v.isNull()) nd.put(k, v); } // mặt nạ trong suốt giữ nguyên (PDF tự co giãn)
    for (const [xo, k] of cho) xo.put(k, nref);
    lam.push({ w, h, S, dpi: Math.round(dpi * S), cach }); if (sau) sau(dau, { S });
  }
  const bytes = lam.length && !chi && !sau ? pdf.saveToBuffer("compress").asUint8Array().slice() : null;
  return { bytes, lam, bo };
}
