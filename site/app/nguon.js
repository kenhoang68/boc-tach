// Bộ ốp nguồn đèn LED: số đo 5 bộ, gợi ý bộ theo khổ biển, tìm chỗ đặt, các chi tiết phải cắt.
// Dùng chung cho trang chính (xem trước, kéo dời) và Web Worker (xuất file) nên chỉ làm việc với mảng toạ độ mm, không cần Clipper.
// Số đo lấy từ bản vẽ OP_DEN_CAC_BIEN_1.ai của xưởng. Gốc toạ độ = góc trên-trái mép NGOÀI hình chữ U, Y hướng xuống.
// Rãnh chữ U rộng 5mm cắt thủng trên đế để cắm 3 thanh ốp mica 5mm (anh Ken chốt 24/12/2026).
export const BO = {
  "24w": { ten: "24w", U: [72, 138], khe: [16, 11.1, 40, 6], lo: [[2.5, 43], [69.5, 43]], op: { x: -14, w: 100, day: 142.8 }, cao: 27, ngang: 72, doc: 133 },
  "60-100w": { ten: "60–100w", U: [140, 120], khe: [30, 8.9, 80, 6], lo: [[2.55, 69.8], [137.4, 69.8]], op: { x: -15, w: 170, day: 143 }, cao: 35, ngang: 140, doc: 115 },
  "200w": { ten: "200w", U: [220, 115], khe: [70, 10, 80, 6], lo: [[2.5, 66.4], [217.4, 66.4]], op: { x: -24.5, w: 270, day: 167.4 }, cao: 35, ngang: 210, doc: 115 },
  "400w": { ten: "400w", U: [260, 115], khe: [89.5, 15.8, 80, 6], lo: [[2.46, 62.7], [257.4, 62.7]], op: { x: -10, w: 280, day: 173.2 }, cao: 35, ngang: 250, doc: 115 },
  // bản vẽ chưa có lỗ Ø2, tấm ốp 280×298,5 vẽ rời: tạm lấy lỗ giữa bản chân U ở nửa chiều cao, tấm ốp căn giữa ngang, mép dưới = 298,5 − 35
  "2nguon": { ten: "400w + 200w", U: [260, 200], khe: [90, 14.5, 80, 6], lo: [[2.5, 100], [257.5, 100]], op: { x: -10, w: 280, day: 263.5 }, cao: 35, ngang: 250, doc: 200, chuaChot: true },
};
export const KEYS = Object.keys(BO);
export const MAT_OP = "Mica trắng sữa 2mm", MAT_THANH = "Mica trắng sữa 5mm", D_LO = 2;
const DAY_OP = 2, HO_VIT = 2; // bề dày mép uốn nằm ngoài thanh ngang; khoảng hở tới mép lỗ vít (mm)

// Gợi ý theo khổ biển (so cạnh dài / cạnh ngắn). ngoai = khổ không nằm trong bảng của xưởng (quá dài mà hẹp…) → thợ tự xem lại.
export function goiY(w, h) {
  const d = Math.max(w, h), n = Math.min(w, h), E = 0.5; // file vẽ lệch nửa mm vẫn tính đúng khổ
  if (d <= 400 + E && n <= 300 + E) return { bo: "24w", vi: "≤ 40×30 cm" };
  if (n >= 400 - E) {
    if (d > 1100 + E) return { bo: "2nguon", vi: "> 110×40 cm" };
    if (d >= 900 - E) return { bo: "400w", vi: "≥ 90×40 cm" };
    if (d >= 700 - E) return { bo: "200w", vi: "≥ 70×40 cm" };
  }
  const ngoai = d >= 700 - E || n > 400 + E;
  return { bo: "60-100w", vi: ngoai ? "khổ này chưa có trong bảng" : "> 40×30 và < 70×40 cm", ngoai };
}
export const caoThanh = (k, cao) => (+cao >= 10 && +cao <= 100 ? +cao : BO[k].cao);

export const RANH = 5; // bề rộng rãnh chữ U = độ dày thanh ốp
export function hinhU(k, x = 0, y = 0) { const [w, h] = BO[k].U, t = RANH; return [[0, 0], [w, 0], [w, h], [w - t, h], [w - t, t], [t, t], [t, h], [0, h]].map(([a, b]) => [a + x, b + y]); }
// Các chi tiết phải cắt của 1 bộ (toạ độ theo gốc chữ U)
export function chiTiet(k, cao) {
  const b = BO[k], c = caoThanh(k, cao), { x, w, day } = b.op;
  return { cao: c, khe: b.khe, u: hinhU(k), U: b.U, // khe luồn dây + rãnh chữ U trên đế
    op: { x0: x, y0: -c, x1: x + w, y1: day, w, h: +(day + c).toFixed(2), lo: b.lo, uon: 0 }, // mép uốn dài đúng bằng chiều cao thanh
    thanh: [{ ten: "NGANG", dai: b.ngang, sl: 1 }, { ten: "DOC", dai: b.doc, sl: 2 }] };
}
// khung chiếm chỗ trên đế sau khi uốn (tấm ốp phủ xuống + bề dày mép uốn)
export function khung(k, x, y) { const o = BO[k].op; return [x + o.x, y - DAY_OP, x + o.x + o.w, y + o.day]; }
export const tamKhe = (k, x, y) => { const e = BO[k].khe; return [x + e[0] + e[2] / 2, y + e[1] + e[3] / 2]; };

// ---- lưới 2mm + bảng cộng dồn: hỏi diện tích trong 1 khung bất kỳ rất nhanh ----
const O = 2;
function luoi(rings, B, W, H, m = new Uint8Array(W * H)) { // tô chẵn-lẻ từng hình rồi gộp
  for (let r = 0; r < H; r++) {
    const y = B[1] + (r + 0.5) * O, xs = [];
    for (const p of rings) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) { const c0 = Math.max(0, Math.ceil((xs[i] - B[0]) / O - 0.5)), c1 = Math.min(W - 1, Math.floor((xs[i + 1] - B[0]) / O - 0.5)); for (let c = c0; c <= c1; c++) m[r * W + c] = 1; }
  }
  return m;
}
function congDon(m, W, H) { const s = new Int32Array((W + 1) * (H + 1)); for (let r = 0; r < H; r++) { let t = 0; for (let c = 0; c < W; c++) { t += m[r * W + c]; s[(r + 1) * (W + 1) + c + 1] = s[r * (W + 1) + c + 1] + t; } } return s; }

// Dựng sẵn dữ liệu của 1 biển. de: vòng viền đế; can: [vòng hình của từng vùng phía trước cần sáng mạnh]; lo: [{x,y,d}]
export function matBang(de, can, lo, PB) {
  const W = Math.max(1, Math.ceil((PB[2] - PB[0]) / O)), H = Math.max(1, Math.ceil((PB[3] - PB[1]) / O));
  const mc = new Uint8Array(W * H); for (const r of can) luoi(r, PB, W, H, mc);
  return { PB, W, H, lo: lo || [], sDe: congDon(luoi(de, PB, W, H), W, H), sCan: congDon(mc, W, H) };
}
function tong(M, s, k) { // số ô lưới nằm trong khung k (kẹp trong biển)
  const cl = (v, n) => Math.max(0, Math.min(n, Math.round(v))), W1 = M.W + 1;
  const x0 = cl((k[0] - M.PB[0]) / O, M.W), x1 = cl((k[2] - M.PB[0]) / O, M.W), y0 = cl((k[1] - M.PB[1]) / O, M.H), y1 = cl((k[3] - M.PB[1]) / O, M.H);
  return x1 <= x0 || y1 <= y0 ? 0 : s[y1 * W1 + x1] - s[y0 * W1 + x1] - s[y1 * W1 + x0] + s[y0 * W1 + x0];
}
// xét 1 vị trí: ngoai = mm² bộ ốp thò khỏi đế, vit = đè lỗ vít, che = mm² chồng vùng cần sáng
export function xet(M, k, x, y) {
  const f = khung(k, x, y), P = M.PB, dt = (f[2] - f[0]) * (f[3] - f[1]);
  const oDu = (Math.round((f[2] - P[0]) / O) - Math.round((f[0] - P[0]) / O)) * (Math.round((f[3] - P[1]) / O) - Math.round((f[1] - P[1]) / O));
  const thoat = f[0] < P[0] - 0.01 || f[1] < P[1] - 0.01 || f[2] > P[2] + 0.01 || f[3] > P[3] + 0.01;
  let ngoai = Math.max(0, oDu - tong(M, M.sDe, f)) * O * O; if (thoat && !ngoai) ngoai = O * O;
  const vit = M.lo.some((l) => Math.hypot(l.x - Math.max(f[0], Math.min(f[2], l.x)), l.y - Math.max(f[1], Math.min(f[3], l.y))) < l.d / 2 + HO_VIT);
  return { ngoai, vit, che: tong(M, M.sCan, f) * O * O, dt, ok: ngoai === 0 && !vit };
}
// mọi vị trí thử, bước 2mm, tính theo khung; quanh = [x,y]: tìm gần điểm này thay vì gần chính giữa phía trên
function* viTriThu(M, k, chiNuaTren) {
  const o = BO[k].op, P = M.PB, h = o.day + DAY_OP, giua = (P[1] + P[3]) / 2;
  const cot = [], cx = (P[0] + P[2]) / 2; for (let t = 0; t <= (P[2] - P[0]) / 2; t += O) cot.push(...(t ? [cx - t, cx + t] : [cx]));
  for (let y0 = P[1]; y0 <= P[3] - Math.min(h, P[3] - P[1]) + 0.01; y0 += O) {
    if (chiNuaTren && y0 + h / 2 > giua + 0.01) break; // nửa trên: tâm bộ ốp không xuống quá giữa biển
    for (const c of cot) yield [c - o.w / 2 - o.x, y0 + DAY_OP];
  }
}
// Vị trí tự động: trong các chỗ hợp lệ ở nửa trên, lấy chỗ che vùng cần sáng ít nhất (chênh ≤ 2% khung coi như bằng), ưu tiên gần chính giữa phía trên.
export function tuDat(M, k) {
  const P = M.PB, o = BO[k].op, cx = (P[0] + P[2]) / 2;
  for (const tren of [true, false]) {
    const ds = []; let it = Infinity, dt = 1;
    for (const [x, y] of viTriThu(M, k, tren)) { const r = xet(M, k, x, y); if (!r.ok) continue; dt = r.dt; it = Math.min(it, r.che); ds.push([x, y, r.che]); }
    if (!ds.length) continue;
    const xa = ([x, y]) => Math.hypot(x + o.x + o.w / 2 - cx, y - P[1]);
    const [x, y] = ds.filter((d) => d[2] <= it + 0.02 * dt).sort((a, b) => xa(a) - xa(b))[0];
    return { x, y, vua: true };
  }
  // không chỗ nào vừa: đặt chính giữa ngang, sát mép trên, báo thợ
  return { x: cx - o.w / 2 - o.x, y: Math.max(P[1] + DAY_OP, (P[1] + P[3] - (o.day + DAY_OP)) / 2 + DAY_OP), vua: false };
}
// thợ kéo tới (x, y): chỗ đó không hợp lệ thì đưa về chỗ hợp lệ gần nhất
export function hutVe(M, k, x, y) {
  if (xet(M, k, x, y).ok) return { x, y, vua: true };
  let g = null;
  for (const [a, b] of viTriThu(M, k, false)) { const d = Math.hypot(a - x, b - y); if ((!g || d < g.d) && xet(M, k, a, b).ok) g = { x: a, y: b, d }; }
  return g ? { x: g.x, y: g.y, vua: true } : { ...tuDat(M, k) };
}
// Chốt bộ nguồn của 1 biển. chon = { bo, cao, x, y } thợ chọn (thiếu gì thì app tự lấy)
export function chot(M, chon) {
  const c = chon || {}, gy = goiY(M.PB[2] - M.PB[0], M.PB[3] - M.PB[1]), k = BO[c.bo] ? c.bo : gy.bo;
  const vt = c.x != null && c.y != null ? { x: +c.x, y: +c.y } : tuDat(M, k), r = xet(M, k, vt.x, vt.y), canh = [];
  if (r.ngoai) canh.push(`Bộ ốp ${BO[k].ten} không nằm gọn trong đế, chọn bộ nhỏ hơn hoặc dời lại`);
  if (r.vit) canh.push("Bộ ốp đè lên lỗ vít");
  if (BO[k].chuaChot) canh.push("Bộ 2 nguồn: vị trí lỗ Ø2 và tấm ốp là tạm tính, cần anh Ken xác nhận");
  return { k, cao: caoThanh(k, c.cao), x: vt.x, y: vt.y, tuDong: c.x == null, goiY: gy, xet: r, canh };
}
