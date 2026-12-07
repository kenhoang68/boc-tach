import test from "node:test";
import assert from "node:assert/strict";
import { loKhoan, moTaLo } from "../site/app/rules.js";

const S = { loRe: 3, loTrung: 10, loCachMep: 10, khongKhoan: false };
const PB = [0, 0, 400, 300];

test("không đánh dấu: 4 lỗ góc theo loại biển", () => {
  const l = loKhoan([{ id: 1, nhom: "noi", b: [0, 0, 5, 5] }], PB, "trung_alu", S);
  assert.equal(l.length, 4); assert.deepEqual(l[0], { x: 10, y: 10, d: 10 });
  assert.match(moTaLo(l, S), /^4 lỗ vít Ø10/);
  assert.equal(loKhoan([], PB, "re", { ...S, khongKhoan: true }).length, 0);
});

test("đánh dấu Lỗ khoan: khoan tại tâm chi tiết, Ø tùy chọn, bỏ 4 lỗ góc", () => {
  const els = [{ id: 5, nhom: "lo", b: [100, 20, 110, 30], loD: "3" }, { id: 17, nhom: "lo", b: [20, 200, 30, 210] }, { id: 2, nhom: "noi", b: [0, 0, 1, 1] }];
  const l = loKhoan(els, PB, "trung_alu", S);
  assert.deepEqual(l, [{ x: 105, y: 25, d: 3, id: 5 }, { x: 25, y: 205, d: 10, id: 17 }]);
  assert.match(moTaLo(l, S), /2 lỗ khoan theo vị trí đánh dấu: 1 × Ø3, 1 × Ø10/);
  // giá rẻ "không khoan" vẫn khoan khi anh đã đánh dấu
  assert.equal(loKhoan(els, PB, "re", { ...S, khongKhoan: true }).length, 2);
});

test("1 chi tiết gồm nhiều mảnh rời (4 ốc góc) → mỗi mảnh 1 lỗ", () => {
  const sq = (x, y) => [[x, y], [x + 6, y], [x + 6, y + 6], [x, y + 6]];
  const e = { id: 13, nhom: "lo", loD: "5", b: [0, 0, 400, 300], rings: [sq(7, 7), sq(387, 7), sq(7, 287), sq(387, 287)] };
  const l = loKhoan([e], PB, "trung_alu", S);
  assert.deepEqual(l.map((h) => [h.x, h.y, h.d]), [[10, 10, 5], [390, 10, 5], [10, 290, 5], [390, 290, 5]]);
  assert.match(moTaLo(l, S), /4 lỗ khoan .*4 × Ø5 .*#13\)$/);
});
