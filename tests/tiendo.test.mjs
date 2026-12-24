import { test } from "node:test";
import assert from "node:assert/strict";
import * as TD from "../site/app/tiendo.js";

const H = 36e5, now = Date.parse("2026-12-05T10:00:00Z");
const don = (id, x = {}) => ({ id, pancakeId: id.slice(1), team: "bsn", cat: "bsn", statusName: "Đã xác nhận", status: "cho", createdAt: new Date(now - 2 * H).toISOString(), customer: "K" + id, ...x });
const at = (h) => ({ at: new Date(now - h * H).toISOString(), by: "Thợ A" });

test("đơn biển đã xác nhận vào Chờ bóc tách; đơn Mới, huỷ, cầu xe, phụ kiện thì không", () => {
  const ds = TD.dsDon([don("o1"), don("o2", { statusName: "Mới" }), don("o3", { statusName: "Đã huỷ", status: "huy" }), don("o4", { team: "cauxe", cat: "tiered" }), don("o5", { cat: "phukien" })], {}, now);
  assert.deepEqual(ds.map((r) => r.k), ["o1"]);
  assert.equal(ds[0].b, 1); assert.equal(ds[0].ma, "1");
});

test("bước hiện tại = bước lớn nhất đã ghi; đơn đã bóc tách vẫn hiện khi POS chưa gửi hàng", () => {
  const ds = TD.dsDon([don("o1"), don("o2", { statusName: "Chờ chuyển hàng" })], { o1: { s2: at(1), s3: at(0.5) }, o2: { s2: at(3), s3: at(2), s4: at(1) } }, now);
  assert.equal(ds.find((r) => r.k === "o1").b, 3);
  assert.equal(ds.find((r) => r.k === "o2").b, 4);
  const gui = TD.dsDon([don("o2", { statusName: "Đã gửi hàng", status: "dang" })], { o2: { s4: at(1) } }, now);
  assert.equal(gui.length, 0, "POS đã gửi hàng thì thôi theo dõi");
});

test("cảnh báo: quá 24h chưa bóc tách xong = trễ đỏ; đứng 1 bước quá 48h = vàng; trễ lên đầu", () => {
  const ds = TD.dsDon([don("o1"), don("o2", { createdAt: new Date(now - 30 * H).toISOString() }), don("o3")], { o3: { s3: at(50) }, o1: { s2: at(1) } }, now);
  assert.deepEqual(ds.map((r) => [r.k, r.tre]), [["o2", "bt"], ["o3", "dung"], ["o1", ""]]);
});

test("xong quá 3 ngày thì ẩn", () => {
  assert.equal(TD.dsDon([don("o1")], { o1: { s6: at(80) } }, now).length, 0);
  assert.equal(TD.dsDon([don("o1")], { o1: { s6: at(10) } }, now)[0].b, 6);
});

test("ghi tiến độ: PATCH vào antam/boctach/tiendo, không đụng antam/db", async () => {
  const calls = [];
  const AU = { worker: () => ({ name: "Thợ A" }), fbPatch: async (p, d) => calls.push([p, d]) };
  await TD.danhDau(AU, "o1", 3, { ma: "1" });
  assert.equal(calls[0][0], "antam/boctach/tiendo/o1");
  assert.equal(calls[0][1].s3.by, "Thợ A"); assert.equal(calls[0][1].ma, "1");
});

test("đoán loại biển từ tên sản phẩm POS", () => {
  assert.equal(TD.doanLoai({ product: "Biển số nhà INOX ăn mòn" }), "trung_inox");
  assert.equal(TD.doanLoai({ product: "Biển đèn LED 50x35" }), "led");
  assert.equal(TD.doanLoai({ product: "Biển alu giá rẻ" }), "re");
  assert.equal(TD.doanLoai({ product: "Biển mica nổi" }), "trung_alu");
  assert.equal(TD.doanLoai({ product: "Biển số nhà" }), "");
});

test("file thiết kế: xoá khi đơn xong 30 ngày hoặc gán quá 90 ngày", () => {
  const f = (h) => ({ path: "p", at: new Date(now - h * H).toISOString() });
  assert.equal(TD.canXoaFile({ file: f(10), s6: at(29 * 24) }, now), false);
  assert.equal(TD.canXoaFile({ file: f(10), s6: at(31 * 24) }, now), true);
  assert.equal(TD.canXoaFile({ file: f(91 * 24) }, now), true);
  assert.equal(TD.canXoaFile({ file: f(10) }, now), false);
});

test("nén gzip rồi giải nén ra đúng file gốc", async () => {
  const goc = new Blob(["%PDF-1.5 " + "0 0 m 10 10 l S ".repeat(5000)]);
  const z = await TD.nen(goc);
  assert.ok(z.size < goc.size / 5);
  assert.equal(await (await TD.giaiNen(z)).text(), await goc.text());
});

test("đơn sale đã gán file thiết kế: hiện ngay dù POS chưa xác nhận / đang giao", () => {
  const fi = { file: { path: "x", name: "a.ai" } };
  const ds = TD.dsDon([don("o1", { statusName: "Mới" }), don("o2", { statusName: "Đã gửi hàng", status: "dang" }), don("o3", { statusName: "Mới" })], { o1: fi, o2: fi }, Date.now());
  assert.deepEqual(ds.map((r) => r.k).sort(), ["o1", "o2"]);
});

test("đoán loại từ tên file tải lên máy: đèn khác đen, UV, dấu gạch; báo rõ dựa vào đâu", () => {
  const f = (n) => TD.doanLoaiCT(null, { tenFile: n });
  for (const [n, l] of [["Nguyễn Quyên - biển đèn.ai", "led"], ["Nguyễn Quyên - biển đèn.ai".normalize("NFD"), "led"], ["Loan Nguyễn - BIỂN INOX.ai", "trung_inox"], ["Tuệ An - BIỂN TRUNG ALU.ai", "trung_alu"], ["Hà - biển UV.pdf", "re"], ["Hà - biển đen trung alu.ai", "trung_alu"], ["Hà - biển đen.ai", ""], ["Hà - inox không đèn.ai", "trung_inox"], ["don_QR_123.ai", "qr"], ["ha-trung-alu.ai", "trung_alu"], ["Hiền - 2 BIỂN VẪY.ai", "vay"], ["Untitled-1.ai", ""]]) assert.equal(f(n).loai, l, n);
  assert.equal(f("Hà - biển UV.ai").tu, "file"); assert.equal(f("Untitled-1.ai").tu, "");
  const o = { product: "Biển số nhà", spec: "Biển số nhà INOX" };
  assert.deepEqual(TD.doanLoaiCT(o, { tenFile: "Hà - biển đèn.ai" }), { loai: "trung_inox", tu: "don", chu: "Biển số nhà INOX", lech: [{ tu: "file", loai: "led" }] });
  assert.equal(TD.doanLoaiCT({ product: "Biển LED 50x35" }, { tenFile: "Hà.ai" }).tu, "sp");
});

test("đoán loại từ ghi chú sale: chỉ tin cụm nói về cả tấm biển; thắng đơn và tên file", () => {
  for (const [g, l, c] of [[["VIỀN VÂN GỖ CÁN DECAL", "LÀM NỔI NHỮNG CHỖ ĐỔ BÓNG, CÒN LẠI IN", "NỀN ALU TRẮNG SỮA MÃ EV2003"], "trung_alu", true], [["QR MICA NHÁM", "FOMEX TẶNG"], "qr", true], [["Biển có đèn led, nền inox"], "led", true],
    [["nền inox vàng gương, chữ mica nổi"], "trung_inox", true], [["biển inox không đèn"], "trung_inox", true], [["nền alu in uv"], "re", true], [["nền alu vàng"], "trung_alu", false], [["chữ inox", "chibi in UV", "số mica đen"], "", false],
    [["biển 37x25cm"], "", false], [["mẫu 1 nền inox", "mẫu 2 nền alu"], "", false], [["thêm mã QR góc phải"], "", false], [["CÓ TẶNG FOMEX NHA", "MICA TRẮNG SỮA"], "qr", false], [[], "", false]]) assert.deepEqual(TD.loaiTuGhi(g), { loai: l, chac: c }, g.join("|"));
  const o = { spec: "Trung INOX" };
  assert.deepEqual(TD.doanLoaiCT(o, { tenFile: "Hà.ai", ghi: ["Làm biển đèn"] }), { tu: "ghi", loai: "led", chu: "Làm biển đèn", lech: [{ tu: "don", loai: "trung_inox" }] });
  assert.equal(TD.doanLoaiCT(null, { tenFile: "Hà - biển UV.ai", ghi: ["nền alu vàng"] }).loai, "re"); // ghi chú chưa rõ thì nhường tên file
  assert.equal(TD.doanLoaiCT(null, { tenFile: "Hà.ai", ghi: ["nền alu vàng"] }).tu, "ghi");
});

test("đoán loại: ưu tiên loại gán ở app Quản lý → tên file → tên sản phẩm POS", () => {
  const cay = { parents: { "Trung ALU": {}, "Biển giá rẻ": {}, "Biển LED": {} }, children: { "Biển số nhà ALU": { parent: "Trung ALU" }, "Biển alu in UV": { parent: "Biển giá rẻ" } } };
  // loại gán thắng tên file và tên POS
  assert.equal(TD.doanLoai({ product: "Biển LED 50x35", spec: "Biển số nhà ALU" }, { tenFile: "khach - gia re.ai", cay }), "trung_alu");
  assert.equal(TD.doanLoai({ product: "Biển số nhà", spec: "Biển alu in UV" }, { cay }), "re");
  assert.equal(TD.doanLoai({ product: "Biển số nhà", spec: "Biển LED" }, { cay }), "led"); // gán thẳng nhóm cha
  // chưa gán loại → tên file
  assert.equal(TD.doanLoai({ product: "Biển số nhà" }, { tenFile: "anh Dũng - trung alu.ai", cay }), "trung_alu");
  assert.equal(TD.doanLoai({ product: "Biển số nhà" }, { tenFile: "Lê Thị Thùy Dương - 2 biển alu in.ai" }), "re");
  // tên file không nói gì → tên POS
  assert.equal(TD.doanLoai({ product: "Biển số nhà INOX" }, { tenFile: "anh Dũng.ai", cay }), "trung_inox");
  // không có cây sản phẩm: vẫn đọc chữ trong tên loại gán
  assert.equal(TD.doanLoai({ product: "Biển số nhà", spec: "Biển số nhà ALU" }), "trung_alu");
});

test("file cắt gửi xưởng: % tích xong, bỏ dở khi quá 3 giờ không tích thêm", () => {
  const cat = { files: TD.catTuFiles([{ path: "01_LASER_MICA/Mica trắng 3mm.dxf" }, { path: "02_CNC_ALU/Alu ghi.dxf" }, { path: "1_PHIEU.txt" }]) };
  assert.equal(cat.files.length, 2); // phiếu ở thư mục gốc không tính
  const k1 = TD.khoaFile("01_LASER_MICA/Mica trắng 3mm.dxf");
  assert.ok(!/[./]/.test(k1));
  let t = { s2: at(9), s3: at(8), s4: at(7), s5: at(6), cat, catOk: { [k1]: at(5) } };
  const c = TD.catOf(t); assert.equal(c.n, 2); assert.equal(c.xong, 1); assert.equal(c.pct, 50);
  assert.deepEqual(TD.boDo(t, now), { con: 1, gio: 5 });
  t = { ...t, catOk: { ...t.catOk, x: at(1) }, s5: at(1) }; assert.equal(TD.boDo(t, now), null); // vừa tiếp nhận 1 giờ
  t = { ...t, catOk: { [k1]: at(5), [TD.khoaFile("02_CNC_ALU/Alu ghi.dxf")]: at(4) } }; assert.equal(TD.catOf(t).pct, 100); assert.equal(TD.boDo(t, now), null);
  assert.equal(TD.boDo({ s4: at(9), cat }, now), null); // chưa tiếp nhận thì chưa tính bỏ dở
  const ds = TD.dsDon([don("o1"), don("o2")], { o2: { s2: at(9), s3: at(8), s4: at(7), s5: at(6), cat, catOk: { [k1]: at(5) } } }, now);
  assert.equal(ds[0].k, "o2"); assert.ok(ds[0].bd); // bỏ dở lên đầu
});
