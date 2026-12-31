// Nắp thăm trần: cỡ khung, phôi, chọn kiểu ke, chặn số vô lý, file xuất
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { tinh, goiFile, zip, docSo, CAI_DAT, nguong, keTrong2, tinBao } from "../site/app/nap.js";
const JSZip = createRequire(import.meta.url)("jszip");
const gan = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
// ô có thành với mặt thành t, khung ra đúng cỡ a × b ở kiểu 1/2
const o = (a, b, t, them = {}) => { const D = a + 10, R = b + 10; return { coThanh: true, D: [D, D, D], R: [R, R, R], T: [t, t, t, t], H: 120, L: [D - 2 * t, R - 2 * t], tuong: [null, null, null, null], mo: 0, vit: "betong", bo: 1, ...them }; };
const phang = (l, r, them = {}) => ({ coThanh: false, D: [null, null, null], R: [null, null, null], T: [null, null, null, null], H: null, L: [null, null], LD: l, LR: r, tuong: [null, null, null, null], mo: 0, vit: "betong", bo: 1, ...them });

test("4 cỡ chuẩn: phôi 721,2 / 821,2 / 921,2 / 1021,2", () => {
  for (const [c, p] of [[600, 721.2], [700, 821.2], [800, 921.2], [900, 1021.2]]) { const r = tinh(o(c, c, 95)); assert.equal(r.kieu, 1); gan(r.A, c); gan(r.p.LA, c + 32); gan(r.p.PA, p); gan(r.p.PB, p); gan(r.p.a[0], 9.1); gan(r.p.a[1], 22.3); gan(r.p.a[2], 45.5); assert.equal(r.khoa, false); }
});
test("mặt thành 95 / 70 / 60 / 45 → kiểu 1 / 2 / 3 / khoá", () => {
  assert.equal(tinh(o(700, 700, 95)).kieu, 1);
  const k2 = tinh(o(700, 700, 70)); assert.equal(k2.kieu, 2); assert.equal(k2.ke.lo.length, 1); assert.ok(k2.bao && !k2.khoa);
  const k3 = tinh(o(700, 700, 60)); assert.equal(k3.kieu, 3); gan(k3.A, 712); assert.ok(!k3.khoa);
  const k0 = tinh(o(700, 700, 45)); assert.equal(k0.kieu, 0); assert.ok(k0.khoa && k0.bao && k0.lyDo);
  assert.equal(tinh(o(700, 700, 60, { H: 50 })).kieu, 0, "thành mỏng mà thấp thì khoá");
  assert.ok(tinh(o(700, 700, 60, { H: null })).thieu.length, "thành mỏng phải có cao thành");
  assert.equal(tinh(o(700, 700, 95, { H: null })).kieu, 1, "thành đủ rộng thì không bắt buộc cao thành");
});
test("ngưỡng theo loại vít: 76/67 và 96/81; mọi bề rộng từ ngưỡng đều ra ke, tâm vít đủ xa mép", () => {
  assert.deepEqual(nguong(CAI_DAT, 30), [76, 67]); assert.deepEqual(nguong(CAI_DAT, 50), [96, 81]);
  for (const [v, m] of [["betong", 30], ["tacke", 50]]) for (let t = 50; t <= 300; t++) { const r = tinh(o(1200, 1200, t, { vit: v })), [a, b] = nguong(CAI_DAT, m); assert.equal(r.kieu, t >= a ? 1 : t >= b ? 2 : 3, `T=${t} ${v}`); if (r.kieu < 3) assert.ok(r.ke.cachMep >= m - 1e-9, `T=${t}: ${r.ke.cachMep}`); }
  const k = keTrong2(95, CAI_DAT, 30); assert.equal(k.a, 115); assert.deepEqual(k.lo, [[75, 35], [35, 75]]);
});
test("nền phẳng: khung tính từ lọt lòng lớn nhất, ke bắt xuống sàn", () => {
  const r = tinh(phang([600, 604, 602], [500, 498, 499])); assert.equal(r.kieu, 4); gan(r.A, 664); gan(r.B, 560); gan(r.ke.chanTu, 16.65);
  assert.equal(tinh(phang([600, 604, null], [500, 498, 499])).thieu.length, 1);
});
test("ô chữ nhật: thanh giữa theo cạnh nắp lật về", () => {
  const f = (mo) => tinh(o(900, 600, 95, { mo })).thanhGiua; gan(f(0), 558); gan(f(2), 558); gan(f(1), 858); gan(f(3), 858);
  const r = tinh(o(900, 600, 95)); gan(r.p.PA, 1021.2); gan(r.p.PB, 721.2);
  assert.ok(tinh(o(900, 600, 95, { mo: null })).thieu.length, "phải chọn cạnh nắp lật về");
});
test("nhập nhầm cm, số vô lý, thiếu số → khoá", () => {
  const cm = tinh(o(700, 700, 95, { R: [71, 71, 71] })); assert.ok(cm.khoa && cm.loi[0].includes("710 mm"));
  assert.ok(tinh(o(700, 700, 95, { T: [9.5, 95, 95, 95] })).loi[0].includes("95 mm")); assert.ok(tinh(o(700, 700, 95, { H: 12 })).loi.length); assert.ok(tinh(o(700, 700, 95, { D: [0, 710, 710] })).loi.length);
  assert.ok(tinh(o(700, 700, 95, { bo: 0 })).loi.length); assert.ok(tinh(o(700, 700, 95, { bo: 1.5 })).loi.length); assert.ok(tinh(o(700, 700, 95, { bo: null })).thieu.length);
  assert.equal(docSo("12,5"), 12.5); assert.equal(docSo("-5"), null); assert.equal(docSo("abc"), null); assert.equal(docSo(""), null); assert.equal(docSo("1.2.3"), null);
});
test("ô méo hoặc số không khớp: khoá tới khi thợ xác nhận", () => {
  const i = o(700, 700, 95, { D: [700, 710, 722] }), r = tinh(i); assert.ok(r.khoa && r.hoi.length); gan(r.A, 690); assert.equal(tinh({ ...i, xacNhan: true }).khoa, false);
  assert.ok(tinh(o(700, 700, 95, { L: [600, 520] })).hoi.length);
});
test("gần tường: báo nhưng không khoá", () => {
  const f = (tuong, mo = 0) => tinh(o(700, 700, 95, { tuong, mo })); assert.equal(f([null, 12, null, null]).canhBao.length, 0); assert.equal(f([null, 10, null, null]).canhBao.length, 1); assert.equal(f([20, null, null, null]).canhBao.length, 1); assert.equal(f([20, null, null, null], 1).canhBao.length, 0); assert.equal(f([10, null, null, null]).khoa, false);
  assert.equal(tinh(phang([600, 600, 600], [500, 500, 500], { tuong: [98, 99, null, null] })).canhBao.length, 2);
});
test("file xuất: nhãn BẢN THỬ, file cắt không lẫn đường chấn, zip mở được", async () => {
  const i = o(700, 700, 60, { bo: 3 }), r = tinh(i, { nhanThu: true }), g = goiFile(i, r, { khach: "Anh Đức / Q.1", tho: "Tuấn" });
  assert.ok(g.thuMuc.startsWith("BAN-THU_Anh-Duc-Q-1_nap_712x712_")); assert.ok(g.files.every((f) => f.name.split("/").pop().startsWith("BAN-THU_")));
  for (const f of g.files.filter((f) => f.name.endsWith("_CAT.dxf"))) assert.ok(!/\r\nLINE\r\n/.test(f.data), f.name);
  assert.equal((g.files.find((f) => f.name.endsWith("duong-chan.dxf")).data.match(/\r\nLINE\r\n/g) || []).length, 12);
  const z = await JSZip.loadAsync(zip(g.files)); assert.equal(Object.values(z.files).length, g.files.length); const txt = await z.file(g.files.at(-1).name).async("string"); assert.ok(txt.includes("BẢN THỬ") && txt.includes("12 miếng"));
  const that = goiFile(i, tinh(i)); assert.ok(!that.files.some((f) => f.name.includes("BAN-THU"))); assert.ok(that.files.at(-1).data.includes("1,8 mm")); assert.ok(!that.files.at(-1).data.includes("BẢN THỬ"));
});
test("tin báo quản lý: đủ số đo, không có undefined (Firebase từ chối)", () => {
  for (const i of [o(700, 700, 45), o(700, 700, 70), phang([600, 600, 600], [500, 500, 500])]) { const t = tinBao(i, tinh(i), { khach: "A", tho: "B" }); assert.ok(t.bao && t.tieuDe && t.ghi.length); assert.ok(!JSON.stringify(t).includes("undefined")); }
  assert.equal(tinBao(o(700, 700, 95), tinh(o(700, 700, 95))).bao, false);
});
