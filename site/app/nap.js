// Nắp thăm trần: số đo ô của khách → cỡ khung, nắp, phôi tấm mặt, ke bắt vít, danh sách cắt, DXF. Không đụng giao diện (test được trên Node).
// Đơn vị mm. Cỡ khung = phủ bì khung dưới. Cạnh ô: 0 = trên, 1 = phải, 2 = dưới, 3 = trái (nhìn từ trên xuống; trên/dưới là cạnh DÀI).

export const CO_DINH = { cao: 25, cuon: 15, mep: 10, T: 1, hop: 20, hoKe: 0.5, dayKe: 1.5, lo: 8 }; // đã chốt
export const CAI_DAT = {           // sửa được trong phần Cài đặt
  truChan: 1.8, nhanThu: false,    // số trừ mỗi đường chấn (số tính, chưa đo trên máy xưởng); nhanThu = ghi nhãn BẢN THỬ lên trang và file
  khe: 1, lui: 5,                  // khe nắp – khung; lùi vào để đi keo
  mepBetong: 30, mepTacke: 50,     // tâm vít tới mép xi măng, theo loại vít
  thanhMin: 50, caoMin: 70,        // bắt ngang vào thành: thành dày / cao tối thiểu
  ra: 10,                          // nền phẳng: khung lùi ra ngoài mép lỗ
  ngan: 42,                        // thanh giữa ngắn hơn cỡ khung
};
export const TAM = { truChan: "chưa đo trên máy xưởng", khe: "chờ chốt", mepBetong: "số tạm", mepTacke: "theo bảng tắc kê nhựa 8×40", thanhMin: "số tạm", caoMin: "theo cỡ ke", ra: "chờ chốt", ngan: "suy ra từ cấu tạo" };
export const TEN_CANH = ["trên", "phải", "dưới", "trái"];
export const TEN_KIEU = { 0: "Không kiểu ke nào bắt được vít", 1: "Ke trong khung, 2 lỗ", 2: "Ke nhỏ trong khung, 1 lỗ", 3: "Ke hàn ngoài khung, bắt ngang vào thành", 4: "Ke hàn ngoài khung, bắt xuống sàn" };
export const KE_NGOAI = { rong: 80, cao: 85, han: 18, loCach: 50, loMep: 17 }; // ke dùng chung kiểu 3 và 4

const s1 = (v) => (Math.round(v * 10) / 10).toString().replace(".", ",");
export const so = s1;
export const docSo = (s) => { const t = String(s ?? "").trim().replace(/\s/g, "").replace(",", "."); return /^\d+(\.\d+)?$/.test(t) ? +t : null; }; // chỉ nhận số dương, "12,5" hoặc "12.5"
const co = (a) => a.every((v) => v !== null && v !== undefined);
const min = (a) => Math.min(...a), max = (a) => Math.max(...a);

// ---------- phôi tấm mặt ----------
export function phoi(A, B, cd = CAI_DAT) {
  const { cao: H, cuon: W, mep, T } = CO_DINH, BD = cd.truChan, C = 0.1;
  const LA = A + 2 * (cd.khe + W), LB = B + 2 * (cd.khe + W);
  const a1 = mep - BD / 2, a2 = a1 + W - BD, a3 = a2 + H - BD;
  const PA = 2 * a3 + LA - BD, PB = 2 * a3 + LB - BD;
  const v0 = T - BD / 2 + C, v1 = W - BD / 2 + C, u = H - BD;
  const side = [[v0, -v0], [v0, u + v0], [v1, u + v1], [v1, a3]];
  const goc = (cx, cy, sx, sy, dao) => {
    const p = side.map(([v, o]) => [cx + sx * v, cy - sy * o]), q = side.slice(1).map(([v, o]) => [cx - sx * o, cy + sy * v]);
    return dao ? [...p.reverse(), ...q] : [...q.reverse(), ...p];
  };
  const pts = [...goc(a3, a3, 1, 1, false), ...goc(PA - a3, a3, -1, 1, true), ...goc(PA - a3, PB - a3, -1, -1, false), ...goc(a3, PB - a3, 1, -1, true)];
  const chan = []; // [số thứ tự chấn, x1, y1, x2, y2]
  [[1, a1, v1], [2, a2, v0], [3, a3, v0]].forEach(([n, a, v]) => { const e = a3 + v; chan.push([n, e, a, PA - e, a], [n, e, PB - a, PA - e, PB - a], [n, a, e, a, PB - e], [n, PA - a, e, PA - a, PB - e]); });
  return { LA, LB, PA, PB, a: [a1, a2, a3], pts, chan };
}

// ---------- ke bắt vít ----------
export const nguong = (cd, mep) => { const n = cd.lui + CO_DINH.hop + CO_DINH.hoKe + 20; return [Math.ceil(n + mep), Math.ceil(n + mep / Math.SQRT2)]; }; // [đủ 2 lỗ, đủ 1 lỗ]
export function keTrong2(T, cd, mep) {
  const { hoKe: HO, lo: DL } = CO_DINH, m = T - cd.lui - CO_DINH.hop, VAT = 15, VG = 5;
  const p = Math.min(m / 2, 40, m - HO - mep); if (p < 20) return null;
  const pk = Math.floor(p * 2) / 2, a = Math.min(5 * Math.floor((2 * m - 2 * HO - 5 - VAT) / 5), 140), s = a + VAT;
  const q = 5 * Math.floor((s - pk - Math.SQRT2 * (DL / 2 + 8)) / 5); if (q < pk || a < 60) return null;
  return { a, b: a, pts: [[VG, 0], [a, 0], [a, VAT], [VAT, a], [0, a], [0, VG]], lo: [[q, pk], [pk, q]], cachMep: m - HO - pk };
}
export function keTrong1(T, cd) {
  const a = 45, VAT = 15, VG = 5;
  return { a, b: a, pts: [[VG, 0], [a, 0], [a, VAT], [VAT, a], [0, a], [0, VG]], lo: [[20, 20]], cachMep: Math.SQRT2 * (T - cd.lui - CO_DINH.hop - CO_DINH.hoKe - 20) };
}
export function keNgoai(kieu) {
  const { rong: a, cao: b, han, loCach, loMep } = KE_NGOAI, x = (a - loCach) / 2;
  const k = { a, b, pts: [[0, 0], [a, 0], [a, b], [0, b]], lo: [[x, loMep], [a - x, loMep]], ngoai: true, cachMep: b - han - loMep };
  if (kieu === 4) { k.chanTu = han - 0.9 * CO_DINH.dayKe; k.cachMep = b - han - loMep + 1.8; }
  return k;
}

// ---------- tính cả bộ ----------
// i = { coThanh, D:[3], R:[3], T:[4], H, L:[2], LD:[3], LR:[3], tuong:[4], mo:0..3, vit:"betong"|"tacke", bo, xacNhan }
// ra: thieu (ô chưa nhập), loi (số vô lý → khoá), canhBao, hoi (cần thợ xác nhận), khoa, kieu, A, B, p, ke, dsCat, bao (có phải báo quản lý)
export function tinh(i, cd0 = CAI_DAT) {
  const cd = { ...CAI_DAT, ...cd0 }, r = { thieu: [], loi: [], canhBao: [], hoi: [], khoa: true, kieu: null, bao: false, cd };
  const mep = i.vit === "tacke" ? cd.mepTacke : cd.mepBetong, bo = i.bo === undefined ? 1 : i.bo;
  const can = (ten, a) => { if (!co(a)) r.thieu.push(ten); };
  const lon = (ten, a) => a.forEach((v) => {
    if (v === null || v === undefined) return;
    if (v >= 20 && v <= 199) r.loi.push(`${ten} ${s1(v)}: có thể nhập nhầm cm. Ý là ${s1(v * 10)} mm?`);
    else if (v < 20 || v > 2500) r.loi.push(`${ten} ${s1(v)} mm không hợp lý, đo lại giúp.`);
  });
  if (i.coThanh) {
    can("phủ bì dài D1–D3", i.D); can("phủ bì rộng R1–R3", i.R); can("mặt thành T1–T4", i.T); can("lọt lòng", i.L);
    lon("Phủ bì dài", i.D); lon("Phủ bì rộng", i.R); lon("Lọt lòng", i.L);
    i.T.forEach((v, k) => { if (v === null || v === undefined) return; if (v < 20) r.loi.push(`T${k + 1} = ${s1(v)}: có thể nhập nhầm cm. Ý là ${s1(v * 10)} mm?`); else if (v > 500) r.loi.push(`T${k + 1} = ${s1(v)} mm không hợp lý, đo lại giúp.`); });
    if (i.H !== null && i.H !== undefined && i.H < 20) r.loi.push(`Cao thành ${s1(i.H)}: có thể nhập nhầm cm. Ý là ${s1(i.H * 10)} mm? Nếu ô gần như phẳng thì chọn “Nền phẳng”.`);
  } else {
    can("lọt lòng dài 3 chỗ", i.LD); can("lọt lòng rộng 3 chỗ", i.LR); lon("Lọt lòng dài", i.LD); lon("Lọt lòng rộng", i.LR);
  }
  if (![0, 1, 2, 3].includes(i.mo)) r.thieu.push("nắp lật về cạnh nào");
  if (bo === null) r.thieu.push("số bộ nắp");
  (i.tuong || []).forEach((v, k) => { if (v !== null && v !== undefined && v > 5000) r.loi.push(`Khoảng trống cạnh ${TEN_CANH[k]} ${s1(v)} mm không hợp lý.`); });
  if (bo !== null && (!Number.isInteger(bo) || bo < 1 || bo > 200)) r.loi.push("Số bộ nắp phải là số nguyên từ 1 đến 200.");
  if (r.thieu.length || r.loi.length) return r;

  const meo = (ten, a) => { const d = max(a) - min(a); if (d > 15) r.hoi.push(`Ô bị méo: ${ten} lệch nhau ${s1(d)} mm.`); };
  if (i.coThanh) {
    const t = min(i.T), k = i.T.indexOf(t) + 1; r.t = t; r.tCanh = k; [r.n1, r.n2] = nguong(cd, mep);
    meo("ba số phủ bì dài", i.D); meo("ba số phủ bì rộng", i.R);
    const tb = (a) => (a[0] + a[1] + a[2]) / 3, dl = tb(i.D) - i.T[1] - i.T[3] - i.L[0], dr = tb(i.R) - i.T[0] - i.T[2] - i.L[1];
    if (Math.abs(dl) > 20) r.hoi.push(`Chiều dài không khớp: phủ bì trừ hai mặt thành lệch với lọt lòng ${s1(Math.abs(dl))} mm.`);
    if (Math.abs(dr) > 20) r.hoi.push(`Chiều rộng không khớp: phủ bì trừ hai mặt thành lệch với lọt lòng ${s1(Math.abs(dr))} mm.`);
    if (t >= r.n1 && (r.ke = keTrong2(t, cd, mep))) r.kieu = 1;
    else if (t >= r.n2) { r.kieu = 2; r.ke = keTrong1(t, cd); r.canhBao.push(`Mặt thành T${k} chỉ ${s1(t)} mm, 2 lỗ cần từ ${r.n1}: đổi sang ke nhỏ 1 lỗ.`); }
    else if (t < cd.thanhMin) r.kieu = 0;
    else if (i.H === null || i.H === undefined) { r.thieu.push("cao thành H (thành mỏng nên cần số này)"); return r; }
    else if (i.H < cd.caoMin) r.kieu = 0;
    else { r.kieu = 3; r.ke = keNgoai(3); r.canhBao.push(`Mặt thành T${k} chỉ ${s1(t)} mm: ke hàn ngoài khung, bắt ngang vào thành.`); }
    if (r.kieu === 0) {
      r.lyDo = t < cd.thanhMin ? `Mặt thành T${k} chỉ ${s1(t)} mm, mỏng hơn ${s1(cd.thanhMin)} mm nên không bắt được vít.` : `Thành mỏng ${s1(t)} mm phải bắt ngang, nhưng chỉ cao ${s1(i.H)} mm, cần từ ${s1(cd.caoMin)} mm.`;
      r.bao = true; return r;
    }
    if (r.kieu === 3) { r.A = max(i.D) + 2; r.B = max(i.R) + 2; } else { r.A = min(i.D) - 2 * cd.lui; r.B = min(i.R) - 2 * cd.lui; }
  } else {
    r.kieu = 4; r.ke = keNgoai(4); meo("ba số lọt lòng dài", i.LD); meo("ba số lọt lòng rộng", i.LR);
    r.A = max(i.LD) + 2 * (cd.ra + CO_DINH.hop); r.B = max(i.LR) + 2 * (cd.ra + CO_DINH.hop);
    r.canhBao.push("Nền phẳng: ke hàn ngoài khung, bắt xuống sàn.");
  }
  // chỗ trống quanh ô: tính từ mép ngoài thành (hoặc mép lỗ khi nền phẳng) ra tới tường
  const mepKhung = r.kieu === 3 ? 1 : r.kieu === 4 ? cd.ra + CO_DINH.hop : -cd.lui, tho = CO_DINH.cuon + cd.khe;
  (i.tuong || []).forEach((v, k) => {
    if (v === null || v === undefined) return;
    const can = r.kieu === 4 ? mepKhung + 69 : mepKhung + (k === i.mo ? 30 : tho);
    if (v < can) r.canhBao.push(`Cạnh ${TEN_CANH[k]} cách tường ${s1(v)} mm, cần từ ${s1(can)} mm để ${r.kieu === 4 ? "đặt khung và ke" : k === i.mo ? "nắp lật đứng lên được" : "nắp không cấn tường"}.`);
    else if (r.kieu === 3 && v < 200) r.canhBao.push(`Cạnh ${TEN_CANH[k]} cách tường ${s1(v)} mm: xem lại có đưa máy khoan ngang vào được không.`);
  });
  const p = (r.p = phoi(r.A, r.B, cd));
  if (Math.min(r.A, r.B) - 2 * CO_DINH.hop < 2 * 140 && r.kieu === 1) r.hoi.push("Ô nhỏ, hai ke cùng cạnh có thể chạm nhau. Xem lại bản vẽ ke.");
  if (min([p.PA, p.PB]) > 1000) r.canhBao.push(`Phôi rộng ${s1(min([p.PA, p.PB]))} mm, tấm khổ 1 mét không đủ.`);
  const doc = i.mo === 0 || i.mo === 2;             // bản lề ở cạnh nắp lật về; thanh giữa chạy từ bản lề sang khoá
  r.thanhGiua = (doc ? r.B : r.A) - cd.ngan;
  const h4 = "Hộp 20×40×1,5", h2 = "Hộp 20×20×1,5", v45 = "2 đầu 45°, đo mép dài", K = r.ke;
  r.dsCat = [
    ["Khung dưới, cạnh dài", h4, r.A, null, 2, v45 + ", cạnh 40 đứng"], ["Khung dưới, cạnh rộng", h4, r.B, null, 2, v45 + ", cạnh 40 đứng"],
    ["Khung trong, cạnh dài", h2, r.A + 2 * cd.khe, null, 2, v45], ["Khung trong, cạnh rộng", h2, r.B + 2 * cd.khe, null, 2, v45],
    ["Thanh giữa", h4, r.thanhGiua, null, 1, "2 đầu vuông, chạy từ bản lề sang khoá"],
    ["Tấm mặt", "Tấm 1,0", p.PA, p.PB, 1, "cắt laser rồi chấn 3 đường mỗi cạnh"],
    ["Ke bắt vít", "Tấm 1,5", K.a, K.b, 4, `cắt laser, ${K.lo.length} lỗ Ø8 mỗi miếng` + (r.kieu === 4 ? `, chấn vuông cách mép trên ${s1(K.chanTu)}` : "")],
  ].map(([ten, vt, dai, rong, sl, ghi]) => ({ ten, vt, dai, rong, sl, tong: sl * bo, ghi }));
  r.bao = r.kieu !== 1 || r.hoi.length > 0 || r.canhBao.length > 0;
  r.khoa = r.hoi.length > 0 && !i.xacNhan;
  return r;
}

// ---------- DXF R12 (CypCut / AutoCAD), cùng dạng với trang Cầu dắt xe ----------
function dxf(ents) {
  const o = [], w = (c, v) => o.push(String(c), String(v)), n = (v) => (Math.round(v * 1e4) / 1e4).toString();
  w(0, "SECTION"); w(2, "HEADER"); w(9, "$ACADVER"); w(1, "AC1009"); w(0, "ENDSEC");
  w(0, "SECTION"); w(2, "TABLES"); w(0, "TABLE"); w(2, "LTYPE"); w(70, 1); w(0, "LTYPE"); w(2, "CONTINUOUS"); w(70, 64); w(3, "Solid line"); w(72, 65); w(73, 0); w(40, "0.0"); w(0, "ENDTAB");
  const lop = [["0", 7], ["CUT", 7], ["BEND", 1]]; w(0, "TABLE"); w(2, "LAYER"); w(70, lop.length); for (const [t, c] of lop) { w(0, "LAYER"); w(2, t); w(70, 0); w(62, c); w(6, "CONTINUOUS"); } w(0, "ENDTAB"); w(0, "ENDSEC");
  w(0, "SECTION"); w(2, "ENTITIES");
  for (const e of ents) {
    if (e.pts) { w(0, "POLYLINE"); w(8, "CUT"); w(66, 1); w(70, 1); w(10, 0); w(20, 0); w(30, 0); for (const [x, y] of e.pts) { w(0, "VERTEX"); w(8, "CUT"); w(10, n(x)); w(20, n(y)); w(30, 0); } w(0, "SEQEND"); w(8, "CUT"); }
    else if (e.c) { w(0, "CIRCLE"); w(8, "CUT"); w(10, n(e.c[0])); w(20, n(e.c[1])); w(30, 0); w(40, n(e.r)); }
    else { w(0, "LINE"); w(8, "BEND"); w(10, n(e.l[0])); w(20, n(e.l[1])); w(30, 0); w(11, n(e.l[2])); w(21, n(e.l[3])); w(31, 0); }
  }
  w(0, "ENDSEC"); w(0, "EOF"); return o.join("\r\n") + "\r\n";
}
const veKe = (K, chan) => { const e = []; for (let k = 0; k < 4; k++) { const dx = (k % 2) * (K.a + 10), dy = (k >> 1) * (K.b + 10); e.push({ pts: K.pts.map(([x, y]) => [x + dx, y + dy]) }); for (const [x, y] of K.lo) e.push({ c: [x + dx, y + dy], r: CO_DINH.lo / 2 }); if (chan && K.chanTu) e.push({ l: [dx, K.b - K.chanTu + dy, K.a + dx, K.b - K.chanTu + dy] }); } return e; };
const khongDau = (s) => String(s || "").replace(/đ/g, "d").replace(/Đ/g, "D").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

// file cắt chỉ có đường cắt (không lẫn đường chấn, tránh máy laser cắt nhầm); đường chấn nằm ở file riêng thư mục "chan"
export function goiFile(i, r, { khach = "", tho = "", luc = new Date() } = {}) {
  const thu = !!r.cd.nhanThu, z = (v) => String(v).padStart(2, "0"), n0 = (v) => String(Math.round(v * 10) / 10).replace(".", "_");
  const ma = `nap_${n0(r.A)}x${n0(r.B)}`, dau = thu ? "BAN-THU_" : "";
  const goc = `${dau}${khongDau(khach) ? khongDau(khach) + "_" : ""}${ma}_${z(luc.getHours())}-${z(luc.getMinutes())}-${z(luc.getSeconds())}_${z(luc.getDate())}-${z(luc.getMonth() + 1)}-${luc.getFullYear()}`;
  const mat = { pts: r.p.pts }, f = [
    { name: `${dau}${ma}_tam-mat_1ly_CAT.dxf`, data: dxf([mat]) },
    { name: `${dau}${ma}_ke-kieu${r.kieu}_x4_1ly5_CAT.dxf`, data: dxf(veKe(r.ke, false)) },
    { name: `chan/${dau}${ma}_tam-mat_duong-chan.dxf`, data: dxf([mat, ...r.p.chan.map(([, ...l]) => ({ l }))]) },
  ];
  if (r.kieu === 4) f.push({ name: `chan/${dau}${ma}_ke_duong-chan.dxf`, data: dxf(veKe(r.ke, true)) });
  f.push({ name: `${dau}${ma}_danh-sach-cat.txt`, data: "\ufeff" + chuCat(i, r, { khach, tho, luc }) });
  return { thuMuc: goc, files: f.map((x) => ({ ...x, name: goc + "/" + x.name })) };
}
export function chuCat(i, r, { khach = "", tho = "", luc = new Date() } = {}) {
  const L = [], p = r.p, ds = (a) => a.map((v) => (v === null || v === undefined ? "-" : s1(v))).join(" / ");
  if (r.cd.nhanThu) L.push("*** BẢN THỬ: chấn thử miếng nhỏ trước khi làm hàng khách. ***", "");
  L.push(`Số trừ mỗi đường chấn đã dùng: ${so(r.cd.truChan)} mm. Chấn xong lệch số thì báo quản lý sửa trong Cài đặt.`, "");
  L.push("NẮP THĂM TRẦN: DANH SÁCH CẮT", `Khách: ${khach || "-"}   Thợ: ${tho || "-"}   Lúc: ${luc.toLocaleString("vi-VN")}`, `Số bộ: ${i.bo || 1}`, "");
  L.push(`Khung dưới (phủ bì): ${s1(r.A)} x ${s1(r.B)} mm`, `Nắp (phủ bì):        ${s1(p.LA)} x ${s1(p.LB)} mm`, `Phôi tấm mặt:        ${s1(p.PA)} x ${s1(p.PB)} mm`, `Đường chấn, đo từ mép phôi: ${p.a.map(s1).join(" / ")} mm, chấn theo thứ tự 1, 2, 3, cùng một chiều`, `Ke bắt vít: kiểu ${r.kieu}, ${TEN_KIEU[r.kieu]}`, `Nắp lật về cạnh: ${TEN_CANH[i.mo]} (bản lề ở cạnh này)`, "");
  for (const d of r.dsCat) L.push(`- ${d.ten}: ${d.vt}, ${s1(d.dai)}${d.rong === null ? "" : " x " + s1(d.rong)} mm, ${d.tong} miếng. ${d.ghi}`);
  L.push("", "SỐ ĐO Ô CỦA KHÁCH (mm)");
  if (i.coThanh) L.push(`Phủ bì dài: ${ds(i.D)}   rộng: ${ds(i.R)}`, `Mặt thành T1-T4: ${ds(i.T)}   cao H: ${ds([i.H])}`, `Lọt lòng: ${ds(i.L)}`); else L.push("Nền phẳng, không thành", `Lọt lòng dài: ${ds(i.LD)}   rộng: ${ds(i.LR)}`);
  L.push(`Cách tường (trên / phải / dưới / trái): ${ds(i.tuong || [])}`);
  const cb = [...r.canhBao, ...r.hoi]; if (cb.length) L.push("", "LƯU Ý", ...cb.map((x) => "- " + x));
  return L.join("\r\n") + "\r\n";
}

// ---------- tin báo quản lý: lưu ở nhánh riêng antam/nap/xuat/{mã}, không sửa dữ liệu khác ----------
export function tinBao(i, r, { khach = "", tho = "", luc = new Date(), anh = [] } = {}) {
  const bo = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v === undefined ? null : v)));
  return bo({ at: luc.toISOString(), by: tho, khach, khoa: r.kieu === 0, bao: r.bao, kieu: r.kieu, tieuDe: r.kieu === 0 ? "Không bắt được vít, đã khoá xuất file" : TEN_KIEU[r.kieu], ghi: [r.lyDo, ...r.canhBao, ...r.hoi].filter(Boolean), so: { coThanh: i.coThanh, D: i.D, R: i.R, T: i.T, H: i.H, L: i.L, LD: i.LD, LR: i.LR, tuong: i.tuong, mo: i.mo, vit: i.vit, bo: i.bo }, khung: r.A ? [r.A, r.B] : null, thu: !!r.cd.nhanThu, anh });
}

// ---------- zip không nén ----------
const BANG = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (u) => { let c = 0xffffffff; for (const b of u) c = BANG[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(files, d = new Date()) { // [{name, data: chuỗi | Uint8Array}] → Uint8Array
  const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  const le = (n, b) => { const a = new Uint8Array(b); for (let k = 0; k < b; k++) a[k] = (n >>> (8 * k)) & 255; return a; };
  const gio = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ngay = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const nm = enc.encode(f.name), dt = typeof f.data === "string" ? enc.encode(f.data) : f.data, c = crc(dt), chung = [le(20, 2), le(0x800, 2), le(0, 2), le(gio, 2), le(ngay, 2), le(c, 4), le(dt.length, 4), le(dt.length, 4), le(nm.length, 2), le(0, 2)];
    cd.push(le(0x02014b50, 4), le(20, 2), ...chung, le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(off, 4), nm);
    for (const x of [le(0x04034b50, 4), ...chung, nm, dt]) { parts.push(x); off += x.length; }
  }
  const dai = cd.reduce((s, x) => s + x.length, 0); parts.push(...cd, le(0x06054b50, 4), le(0, 2), le(0, 2), le(files.length, 2), le(files.length, 2), le(dai, 4), le(off, 4), le(0, 2));
  const out = new Uint8Array(parts.reduce((s, x) => s + x.length, 0)); let q = 0; for (const x of parts) { out.set(x, q); q += x.length; } return out;
}
