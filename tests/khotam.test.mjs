// Danh sách vật liệu: lấy đủ các tấm mica/alu/inox đã nhập trong Kho của app Quản lý.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../site/app/rules.js";

test("tên tấm trong kho → tên trong app: bỏ mã hàng, thêm độ dày, bỏ bộ đệm ghép và hàng không phải tấm", () => {
  assert.equal(R.tenTam("Alu vàng gương EV2032"), "Alu vàng gương 3mm");
  assert.equal(R.tenTam("INOX304 gương vàng"), "INOX304 gương vàng 1mm");
  assert.equal(R.tenTam("Inox 201 xước 0,8 ly"), "INOX201 xước 0.8mm");
  assert.equal(R.tenTam("Mica đỏ", "trung_alu"), "Mica đỏ 3mm");
  assert.equal(R.tenTam("Mica đỏ", "re"), "Mica đỏ 2mm");
  assert.equal(R.tenTam("Mica trắng sữa 5mm"), "Mica trắng sữa 5mm");
  assert.equal(R.tenTam("Mica trong 3mm + 5mm"), "");
  assert.equal(R.tenTam("LED dây"), "");
});
test("danh sách chọn có đủ tấm trong kho, không trùng; nền chỉ thêm alu/inox", () => {
  const kho = ["Alu xước bạc EV2013", "Mica tím 3mm", "Alu đỏ mận EV2031", "INOX304 gương hồng tím", "Mica màu"];
  const ds = R.matList([], "trung_alu", kho);
  for (const t of ["Mica tím 3mm", "Alu đỏ mận 3mm", "INOX304 gương hồng tím 1mm", "Mica màu 3mm"]) assert.ok(ds.includes(t), t);
  assert.equal(ds.filter((x) => x === "Alu xước bạc 3mm").length, 1);
  const nen = R.nenList(kho);
  assert.ok(nen.includes("Alu đỏ mận 3mm") && nen.includes("INOX304 gương hồng tím 1mm") && !nen.includes("Mica tím 3mm"));
});
