// Tiến độ đơn biển: lấy đơn thật từ app Quản lý (Firebase antam/db/orders, kéo từ Pancake POS)
// và ghi tiến độ 6 bước vào nhánh RIÊNG antam/boctach/tiendo/{khoá đơn} — không sửa dữ liệu đơn của app Quản lý.
// tiendo/{k} = { ma, s2:{at,by}, s3:{…}, … s6:{…} } · bước hiện tại = bước lớn nhất đã có (bước 1 = đơn đã xác nhận trên POS).
export const BUOC = ["Chờ bóc tách", "Đang bóc tách", "Đã bóc tách/thiết kế", "Chờ xưởng tiếp nhận", "Xưởng đang cắt", "Xong – đã KCS"];
export const TRE_BT = 24;   // giờ từ lúc tạo đơn trên POS phải xong bóc tách (mô tả công việc NV Thiết kế)
export const TRE_DUNG = 48; // giờ đứng yên ở cùng 1 bước (③–⑤) thì cảnh báo
export const BO_DO = 3;     // giờ xưởng đang cắt mà không tích thêm file nào → “bỏ dở”

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
// "Đã xác nhận" trên POS (đơn "Mới" chỉ có SĐT thì chưa lấy)
export const xacNhan = (o) => { const n = norm(o.statusName); return n ? /xac nhan/.test(n) : +o.pcStatus === 1; };
const huy = (o) => o.status === "huy" || o.status === "hoan" || /(da huy|huy don|don huy|cancel|dang hoan|da hoan|hoan hang|tra hang|khong thanh cong)/.test(norm(o.statusName)); // giống app Quản lý
const giaoXong = (o) => o.status === "done" || o.status === "dathutien" || o.status === "dang";
export const laBien = (o) => !!o && (o.team ? o.team === "bsn" : o.cat !== "tiered") && o.cat !== "phukien" && !o.install;
export const keyOf = (o) => String(o.id || o.pancakeId || "").replace(/[.#$[\]/]/g, "_");
export const buocOf = (t) => { let b = 1; for (let i = 2; i <= 6; i++) if (t && t["s" + i]) b = i; return b; };
export const maOf = (o) => String(o.pancakeId || o.id || "DON").replace(/[\\/:*?"<>|\s]+/g, "-");

// gộp đơn + tiến độ → danh sách hiển thị, trễ lên đầu
export function dsDon(orders, td, now = Date.now()) {
  const out = [];
  for (const o of orders) {
    if (!laBien(o)) continue;
    const k = keyOf(o); if (!k) continue;
    const t = td[k] || {}, b = buocOf(t);
    if (huy(o)) continue;
    const coFile = !!t.file && b <= 2;              // sale đã gán file thiết kế → hiện luôn, không chờ POS xác nhận
    if (b === 1 && !xacNhan(o) && !coFile) continue; // chưa xác nhận / đã qua bước sản xuất mà chưa từng bóc tách
    const tao = Date.parse(o.createdAt || o.date) || now;
    const moc = b > 1 ? Date.parse(t["s" + b].at) || now : tao;
    if (b === 6 && now - moc > 3 * 864e5) continue;  // xong quá 3 ngày thì thôi hiện
    if (b < 6 && giaoXong(o) && !coFile) continue;              // POS đã gửi/giao hàng: coi như xong, không theo dõi nữa
    const gioTao = (now - tao) / 36e5, gioDung = (now - moc) / 36e5;
    const tre = b < 3 && gioTao > TRE_BT ? "bt" : b >= 3 && b < 6 && gioDung > TRE_DUNG ? "dung" : "";
    out.push({ o, k, t, b, tao, moc, gioTao, gioDung, tre, bd: boDo(t, now), ma: t.ma || maOf(o) });
  }
  return out.sort((a, b) => (!!b.bd - !!a.bd) || (!!b.tre - !!a.tre) || (a.b === 6) - (b.b === 6) || a.b - b.b || a.tao - b.tao);
}

// ---------- file cắt gửi xưởng: tiendo/{k}.cat = {folder,at,by,files:[{p,may,sub}]} · tiendo/{k}.catOk = {khoá file:{at,by}} ----------
export const khoaFile = (p) => String(p).replace(/[.#$[\]/]/g, "_");
// danh sách file xưởng phải xử lý (bỏ phiếu ở thư mục gốc), kèm đã tích chưa + % xong
export function catOf(t) {
  const fs = ((t && t.cat && t.cat.files) || []).filter((f) => f && f.p && f.p.includes("/")), ok = (t && t.catOk) || {};
  const files = fs.map((f) => ({ ...f, k: khoaFile(f.p), ok: ok[khoaFile(f.p)] || null })), xong = files.filter((f) => f.ok).length;
  const cuoi = Math.max(0, ...files.map((f) => (f.ok && Date.parse(f.ok.at)) || 0), (t && t.s5 && Date.parse(t.s5.at)) || 0);
  return { files, n: files.length, xong, pct: files.length ? Math.round((xong * 100) / files.length) : 0, cuoi };
}
// xưởng đã tiếp nhận/cắt dở mà quá BO_DO giờ không tích thêm → cảnh báo
export function boDo(t, now = Date.now()) {
  if (buocOf(t) !== 5) return null;
  const c = catOf(t); if (!c.n || c.xong >= c.n || !c.cuoi) return null;
  const gio = (now - c.cuoi) / 36e5; return gio > BO_DO ? { con: c.n - c.xong, gio } : null;
}
// danh sách file từ gói đã xuất (m.files = [{path,size}]) → lưu gọn lên tiến độ
export const catTuFiles = (files) => files.filter((f) => f.path.includes("/")).map((f) => ({ p: f.path, may: f.path.split("/")[0] }));

// ---------- Firebase (qua auth.js) ----------
export async function taiDon(AU) {
  const tu = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  let v;
  try { v = await AU.fbGet("antam/db/orders", `orderBy=%22date%22&startAt=%22${tu}%22`); } // cần .indexOn date
  catch { v = await AU.fbGet("antam/db/orders", "orderBy=%22$key%22&limitToLast=800"); }
  return (Array.isArray(v) ? v : Object.values(v || {})).filter(laBien);
}
export const taiTienDo = async (AU) => (await AU.fbGet("antam/boctach/tiendo")) || {};
export async function danhDau(AU, k, i, extra = {}) {
  const wk = AU.worker(), v = { at: new Date().toISOString(), by: wk ? wk.name : "" };
  await AU.fbPatch("antam/boctach/tiendo/" + k, { ["s" + i]: v, ...extra });
  return v;
}
export const lui = (AU, k, i) => AU.fbDel(`antam/boctach/tiendo/${k}/s${i}`);

// đoán loại biển (người bóc tách vẫn đổi được). Ưu tiên:
// ① ghi chú sale trong file, khi nói rõ loại (là yêu cầu thật của khách) ② loại gán trong app Quản lý (o.spec → nhóm cha trong antam/db/prodTree)
// ③ tên file thiết kế ④ ghi chú nói chưa rõ ⑤ tên sản phẩm trên POS
const boPhuDinh = (s) => String(s || "").normalize("NFC").toLowerCase().replace(/[_\-.]+/g, " ").replace(/(^|\s)(không|khong|ko)\s+(có\s+|co\s+|cần\s+|can\s+|làm\s+|lam\s+|dùng\s+|dung\s+)?(đèn led|den led|\S+)/g, " ");
// "đèn" (LED) khác "đen" (màu mica): chữ có dấu thì xét đúng dấu, không dấu thì chỉ nhận cụm rõ nghĩa
const coDen = (goc, n) => /đèn/.test(goc) || /\bled\b/.test(n) || (/den led|bien den|hop den|co den/.test(n) && !/đen/.test(goc));
export function loaiTuChu(s) {
  const goc = boPhuDinh(s), n = norm(goc);
  if (!n) return "";
  if (/bien vay|vay cam tay|cam tay/.test(n)) return "vay";
  if (/\bqr\b|ma qr|qrcode|de ban/.test(n)) return "qr";
  if (coDen(goc, n)) return "led";
  if (/inox/.test(n)) return "trung_inox";
  if (/trung alu/.test(n)) return "trung_alu";
  if (/gia re|bsn re|alu in|\buv\b/.test(n)) return "re";
  if (/alu|mica/.test(n)) return "trung_alu";
  return "";
}
// ghi chú hay nhắc vật liệu của từng chi tiết ("chữ inox", "chibi in UV") nên chỉ tin cụm nói về cả tấm biển / nền biển
export function loaiTuGhi(ds) {
  const goc = boPhuDinh((ds || []).join(" ; ")), n = norm(goc), ra = (loai, chac = true) => ({ loai, chac });
  if (!n) return ra("", false);
  if (/bien vay|cam tay/.test(n)) return ra("vay");
  if (/\bqr( code)?( de ban)? (mica|alu|fomex)|qr( code)? de ban|(mica|alu) qr/.test(n)) return ra("qr");
  if (coDen(goc, n)) return ra("led");
  const ix = /(trung|bien|nen|mat)( \S+)? inox|inox (lam )?nen/.test(n), al = /(trung|bien|nen|mat)( \S+)? alu|alu (lam )?nen/.test(n);
  if (ix && al) return ra("", false); // nhắc cả 2 loại nền: không đoán
  if (ix) return ra("trung_inox");
  if (/trung alu/.test(n)) return ra("trung_alu");
  if (/gia re|bsn re/.test(n)) return ra("re");
  if (al) return /\bnoi\b/.test(n) ? ra("trung_alu") : /\bin\b|\buv\b/.test(n) ? ra("re") : ra("trung_alu", false);
  if (/tang (kem )?fomex|fomex tang/.test(n)) return ra("qr", false); // xưởng chỉ tặng fomex kèm QR để bàn
  return ra("", false);
}
// → { loai, tu: "ghi" | "don" | "file" | "sp" | "", chu: chữ đã dựa vào, lech: [{tu, loai}] các nguồn nói khác }
export function doanLoaiCT(o, { tenFile = "", cay = null, ghi = null } = {}) {
  const ten = String(tenFile).replace(/\.(ai|pdf)$/i, ""), g = loaiTuGhi(ghi), chuGhi = (ghi || []).join(" · ");
  const sp = o ? [o.product, ...(Array.isArray(o.items) ? o.items.map((x) => x.name || "") : [])].filter(Boolean).join(" ") : "";
  let don = "";
  if (o && o.spec) { const ch = cay && cay.children && cay.children[o.spec], cha = ch ? ch.parent : cay && cay.parents && cay.parents[o.spec] ? o.spec : ""; don = loaiTuChu(cha) || loaiTuChu(o.spec); }
  const ds = [{ tu: "ghi", loai: g.chac ? g.loai : "", chu: chuGhi }, { tu: "don", loai: don, chu: o ? o.spec : "" }, { tu: "file", loai: loaiTuChu(ten), chu: ten }];
  const c = [...ds, { tu: "ghi", loai: g.loai, chu: chuGhi }, { tu: "sp", loai: loaiTuChu(sp), chu: (o && o.product) || sp }].find((x) => x.loai);
  return c ? { ...c, lech: ds.filter((x) => x.loai && x.loai !== c.loai).map(({ tu, loai }) => ({ tu, loai })) } : { loai: "", tu: "", chu: "", lech: [] };
}
export const doanLoai = (o, opt) => doanLoaiCT(o, opt).loai;
// cây sản phẩm của app Quản lý (nhóm cha → loại con) để biết loại gán thuộc nhóm nào
export const taiCay = async (AU) => { try { return (await AU.fbGet("antam/db/prodTree")) || null; } catch { return null; } };
// file thiết kế đã xong 30 ngày (hoặc gán quá 90 ngày) thì xoá khỏi kho cho nhẹ
export function canXoaFile(t, now = Date.now()) {
  if (!t || !t.file || !t.file.path) return false;
  const xong = t.s6 && Date.parse(t.s6.at), gan = Date.parse(t.file.at);
  return (xong && now - xong > 30 * 864e5) || (gan && now - gan > 90 * 864e5);
}
// nén gzip trước khi tải lên (file .ai thường giảm 30–60%), tải về thì giải nén
export const nen = async (blob) => new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
export const giaiNen = async (blob) => new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
