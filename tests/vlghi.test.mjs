// Vật liệu sale ghi trong file → app tự chọn; câu mơ hồ thì không đoán.
import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../site/app/rules.js";
import { apVatLieu } from "../site/app/vlghi.js";
import "./run.mjs";
const KT = ["Alu vàng gương EV2032", "Alu trắng sữa EV2003", "Alu đỏ EV2010", "Mica đỏ"];
const chay = (loai, ghi, khoTam = KT) => {
  const A = { nenMat: "GOC", els: [{ id: 1, kind: "text", isNumber: true, nhom: "noi", mat: "x", dem: "5" }, { id: 2, kind: "text", nhom: loai === "re" ? "in" : "noi", mat: "x", dem: "" }, { id: 3, kind: "art", nhom: "noi", mat: "x" }] };
  const v = apVatLieu(A, loai, R.DEFAULT_KHO, khoTam, ghi); return { nen: A.nenMat, so: A.els[0].mat, chu: A.els[1].mat, chuNhom: A.els[1].nhom, hinh: A.els[2].mat, ...v };
};
test("đơn Tuệ An: nền theo ghi chú, câu mơ hồ chỉ nhắc", () => {
  const k = chay("trung_alu", ["VIỀN VÂN GỖ CÁN DECAL - MÀU NÂU SỐ VÀ CHỮ IN MÀU", "LÀM NỔI NHỮNG CHỖ ĐỔ BÓNG, CÒN LẠI IN", "NỀN ALU TRẮNG SỮA MÃ EV2003"]);
  assert.equal(k.nen, "Alu trắng sữa 3mm"); assert.deepEqual(k.ap, ["Nền → Alu trắng sữa 3mm (mã EV2003)"]);
  assert.equal(k.so, "x"); assert.equal(k.chu, "x"); assert.equal(k.hinh, "x"); assert.ok(k.chua.length >= 3 && !k.chua.some((x) => /NỀN/.test(x)));
});
test("nền: đảo chữ, chỉ có mã, chỉ có màu, chưa rõ, trái loại, 2 nền, phủ định", () => {
  const nen = (l, g, kt) => chay(l, g, kt).nen;
  assert.equal(nen("trung_inox", ["nền inox vàng gương"]), "INOX304 gương vàng 1mm");
  assert.equal(nen("led", ["Biển đèn led, nền inox xước đen"]), "INOX304 xước đen 1mm");
  assert.equal(nen("trung_alu", ["nền mã EV2010"]), "Alu đỏ 3mm");
  assert.equal(nen("trung_alu", ["nền trắng sữa"]), "Alu trắng sữa 3mm");
  assert.equal(nen("trung_alu", ["alu xước bạc làm nền"]), "Alu xước bạc 3mm");
  assert.equal(nen("trung_inox", ["biển số nhà inox gương đồng"]), "INOX304 gương đồng 1mm");
  for (const [l, g] of [["trung_inox", "nền inox vàng"], ["trung_inox", "nền alu trắng sữa"], ["trung_alu", "nền alu tím than"], ["trung_alu", "nền không dùng alu trắng sữa"], ["trung_alu", "Hà Nội 2026"]]) assert.equal(nen(l, [g]), "GOC", g);
  const h = chay("trung_inox", ["mẫu 1 nền inox vàng gương", "mẫu 2 nền inox xước bạc"]); assert.equal(h.nen, "GOC"); assert.equal(h.chua.length, 2);
  assert.equal(chay("trung_inox", ["nền inox vàng"]).chua.length, 1);
});
test("số, chữ: đúng phần, đúng độ dày; không đụng hình", () => {
  let k = chay("trung_alu", ["số mica đỏ, chữ mica đen"]); assert.deepEqual([k.so, k.chu, k.hinh, k.nen, k.chua.length], ["Mica đỏ 3mm", "Mica đen 3mm", "x", "GOC", 0]);
  k = chay("led", ["Số nhà mica đỏ 3mm"]); assert.equal(k.so, "Mica đỏ 3mm"); assert.equal(k.chu, "x");
  k = chay("led", ["số và chữ mica đen"]); assert.deepEqual([k.so, k.chu, k.ap[0]], ["Mica đen 2mm", "Mica đen 2mm", "Số và chữ → Mica đen 2mm"]);
  k = chay("re", ["nền alu trắng sữa chữ mica đen"]); assert.deepEqual([k.nen, k.chu, k.chuNhom, k.so], ["Alu trắng sữa 3mm", "Mica đen 2mm", "noi", "x"]);
  k = chay("trung_alu", ["chữ inox vàng gương"]); assert.equal(k.chu, "INOX304 gương vàng 1mm");
  k = chay("trung_alu", ["số mica trắng in UV"]); assert.equal(k.so, "Mica trắng 3mm + in UV");
  for (const g of ["số và chữ in màu", "chữ mica", "viền mica đen", "chibi in UV"]) { const z = chay("trung_alu", [g]); assert.deepEqual([z.so, z.chu, z.nen, z.ap.length, z.chua.length], ["x", "x", "GOC", 0, 1], g); }
  assert.deepEqual(chay("trung_alu", ["biển 37x25cm"]).chua, []);
});
