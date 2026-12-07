import { test } from "node:test";
import assert from "node:assert/strict";
import { thongKe, dauNgay } from "../site/app/thongke.js";
import { khoaFile } from "../site/app/tiendo.js";

const H = 36e5, now = Date.parse("2026-12-07T10:00:00Z");
const at = (h, by) => ({ at: new Date(now - h * H).toISOString(), by });
const f = ["01_LASER_MICA/a.dxf", "02_CNC_ALU/b.dxf"], cat = { files: f.map((p) => ({ p, may: p.split("/")[0] })) };
const td = {
  o1: { s2: at(30, "Minh"), s3: at(26, "Minh"), s4: at(25, "Minh"), s5: at(20, "Tuấn"), s6: at(10, "Tuấn"), cat, catOk: { [khoaFile(f[0])]: at(19, "Tuấn"), [khoaFile(f[1])]: at(12, "Hà") } },
  o2: { s2: at(5, "Lan"), s3: at(3, "Lan") },
  o3: { s2: at(500, "Minh"), s3: at(499, "Minh") }, // ngoài khoảng 7 ngày
};
const orders = [{ id: "o1", createdAt: at(40).at }, { id: "o2", createdAt: at(7).at }];

test("thống kê cả xưởng 7 ngày: đếm theo bước, theo người, thời gian trung bình", () => {
  const r = thongKe(td, orders, { tu: dauNgay(6, now), den: now });
  assert.deepEqual(r.kpi, { bt: 2, gui: 1, nhan: 1, file: 2, kcs: 1 });
  assert.equal(r.gioBT, (14 + 4) / 2); // tạo đơn → bóc tách xong
  assert.equal(r.gioSX, 15);           // gửi xưởng → xong KCS
  const minh = r.nguoi.find((p) => p.ten === "Minh"); assert.equal(minh.bt, 1); assert.equal(minh.gioBT, 4); assert.equal(minh.gui, 1);
  assert.equal(r.nguoi.find((p) => p.ten === "Tuấn").file, 1);
  assert.equal(r.ngay.length, 7); assert.equal(r.ngay.reduce((t, d) => t + d.bt, 0), 2);
});
test("xem của mình: chỉ đếm việc người đó làm", () => {
  const r = thongKe(td, orders, { tu: dauNgay(29, now), den: now, ten: "Tuấn" });
  assert.deepEqual(r.kpi, { bt: 0, gui: 0, nhan: 1, file: 1, kcs: 1 });
  assert.deepEqual(r.nguoi.map((p) => p.ten), ["Tuấn"]);
});
