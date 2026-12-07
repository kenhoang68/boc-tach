// Nhân sự đồng bộ từ app Quản lý: tài khoản email + nhân viên mã PIN, vai trò riêng của app Bóc tách
import { test } from "node:test";
import assert from "node:assert/strict";
import { gopNhanSu, timToi, laChu, khoa } from "../site/app/quyen.js";

const accounts = [
  { id: "a1", name: "Lan Sale", email: "Lan.Sale@x.vn", role: "sale", empId: "NV01" },
  { id: "a2", name: "Quản lý", email: "ql@x.vn", role: "admin" },
  { id: "a3", name: "Kế toán", email: "kt@x.vn", role: "ketoan" },
];
const employees = [
  { id: "NV01", name: "Lan", pin: "1234", dept: "Sale" },
  { id: "NV02", name: "Tuấn", pin: "5678", dept: "Xưởng" },
  { id: "NV03", name: "Nghỉ việc", pin: "1", active: false },
];

test("gộp: nhân viên có tài khoản là 1 người (email + PIN), tài khoản lẻ thêm riêng, người nghỉ bỏ", () => {
  const ns = gopNhanSu(accounts, employees);
  assert.equal(ns.length, 4);
  const lan = ns.find((n) => n.empId === "NV01");
  assert.equal(lan.email, "lan.sale@x.vn"); assert.equal(lan.pin, true);
  assert.ok(!ns.some((n) => n.ten === "Nghỉ việc"));
  assert.equal(ns.find((n) => n.email === "ql@x.vn").vt, "admin", "admin bên Quản lý → admin");
  assert.equal(ns.find((n) => n.ten === "Tuấn").vt, "boctach", "chưa phân quyền → bóc tách như trước");
  assert.ok(ns.every((n) => !/[.#$[\]/]/.test(n.key)), "khoá Firebase hợp lệ");
});

test("vai trò gán trong app Bóc tách thắng vai trò mặc định", () => {
  const q = { [khoa("nv:NV02")]: { vt: "xuong", tk: "minh" }, [khoa("tk:kt@x.vn")]: { vt: "khong" } };
  const ns = gopNhanSu(accounts, employees, q);
  assert.equal(ns.find((n) => n.ten === "Tuấn").vt, "xuong");
  assert.equal(ns.at(-1).ten, "Kế toán", "người không dùng xếp cuối");
});

test("tìm người đang đăng nhập: PIN theo mã nhân viên, email theo tài khoản", () => {
  const ns = gopNhanSu(accounts, employees);
  assert.equal(timToi({ id: "NV02", name: "Tuấn" }, ns).ten, "Tuấn");
  assert.equal(timToi({ id: "tk:lan.sale@x.vn", email: "LAN.SALE@x.vn" }, ns).empId, "NV01");
  assert.equal(timToi({ id: "tk:la@x.vn", email: "la@x.vn" }, ns), null);
});

test("admin gốc chỉ nhận theo mã băm, email lạ thì không", async () => {
  assert.equal(await laChu("ai.do@x.vn"), false);
  assert.equal(await laChu(""), false);
});
