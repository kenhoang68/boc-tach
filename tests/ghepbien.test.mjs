// Biển ghép từ nhiều tấm rời sát nhau phải ra 1 biển; biển riêng vẫn là biển riêng. Kèm mục "Không chọn" vật tư.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { run } from "./run.mjs";
import * as R from "../site/app/rules.js";
import * as G from "../site/app/geom.js";
const S = R.DEFAULT_SET, BAC = [0.8, 0.8, 0.8], VANG = [0.93, 0.84, 0.4], DEN = [0, 0, 0];
const hcn = (b, rgb) => ({ kind: "fill", rgb, eo: false, rings: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]] });
const kich = (t, x) => ({ ch: t, size: 6, dir: [1, 0], base: [x, -40], rgb: DEN, rings: [[[x, -45], [x + 4, -45], [x + 4, -40], [x, -40]]] });
const tach = (tam, ghi = [], opt) => R.analyzeFull({ shapes: tam, glyphs: ghi.map((t, i) => kich(t, 600 + i * 90)), images: {} }, S, null, opt);
const chi = (x, y) => hcn([x, y, x + 40, y + 20], DEN), kho = (r) => r.signs.map((s) => [s.A.PB[2] - s.A.PB[0], s.A.PB[3] - s.A.PB[1]].map(Math.round).join("x"));
const BA = (h = 0) => [hcn([0, 0, 350, 141], BAC), hcn([0, 141 + h, 350, 230 + h], VANG), hcn([0, 230 + 2 * h, 350, 250 + 2 * h], BAC), chi(50, 40), chi(50, 170 + h)];
test("3 tấm sát nhau → 1 biển, tấm khác màu là tấm nền phụ, tấm cùng màu là nền chính", () => {
  for (const ghi of [["35cm", "25cm"], []]) { const r = tach(BA(), ghi); assert.deepEqual(kho(r), ["350x250"]); assert.equal(r.signs[0].ghep, 3);
    const p = r.A.els.filter((e) => e.kind === "panel"); assert.equal(p.length, 1); assert.ok(Math.abs(p[0].b[1] - 141) < 0.5 && Math.abs(p[0].b[3] - 230) < 0.5); assert.equal(r.A.els.filter((e) => e.kind === "art").length, 2); }
});
test("hở nhau vài mm nhưng khớp kích thước sale ghi → vẫn 1 biển; không ghi thì để riêng", () => {
  assert.deepEqual(kho(tach(BA(5), ["35cm", "26cm"])), ["350x260"]); assert.ok(tach(BA(5)).signs.length > 1);
});
test("2 biển riêng: cách xa, hoặc sát nhau mà mỗi cái đã đúng khổ sale ghi → không gộp", () => {
  const hai = (h) => [hcn([0, 0, 350, 120], BAC), hcn([0, 120 + h, 350, 240 + h], VANG), chi(50, 40), chi(150, 160 + h)];
  assert.equal(tach(hai(60)).signs.length, 2); assert.equal(tach(hai(0), ["35cm", "12cm"]).signs.length, 2); assert.equal(tach(hai(8), ["35cm", "12cm"]).signs.length, 2);
});
test("người bóc tách bấm gộp / tách tay được", () => {
  const r = tach(BA(30), [], { gop: "mot" }); assert.equal(r.signs.length, 1); assert.equal(kho(r)[0], "350x310"); assert.ok(tach(BA(), [], { gop: "tach" }).signs.length > 1);
});
test("file thật: 3 tấm, số 6A là ký tự chứ không phải tấm nền phụ", { skip: !existsSync("tests/fixtures/minh.ai") && "thiếu file" }, async () => {
  const { A, out } = await run("tests/fixtures/minh.ai", "trung_inox", "M"); assert.deepEqual([A.PB[2] - A.PB[0], A.PB[3] - A.PB[1]].map(Math.round), [350, 250]);
  const so = A.els.find((e) => e.kind === "art" && Math.round(e.b[0]) === 1540); assert.ok(so.chinh && so.dem === "5" && so.nhom === "noi"); assert.equal(A.els.filter((e) => e.kind === "panel").length, 1); assert.ok(out.zipFiles.length);
});
test("Không chọn: lớp / mặt / đệm không ra file cắt, không khoét nền dưới chi tiết không đệm", async () => {
  const xuat = async (sua, matLop = {}) => { const r = tach(BA()); R.defaults(r.A, "trung_inox", R.DEFAULT_KHO, S); const so = r.A.els.find((e) => e.kind === "art" && e.parent === "nen"); sua(so, r.A); const out = await R.build(r.A, "trung_inox", R.DEFAULT_KHO, { ...S, matLop }, "T"); return { so, A: r.A, out, gom: out.sheets.flatMap((s) => s.gom) }; };
  let x = await xuat(() => {}); assert.ok(x.gom.includes("L2-LOT") && x.gom.includes(`CT${x.so.id}`));
  x = await xuat(() => {}, { lot: R.KO }); assert.ok(!x.gom.includes("L2-LOT") && x.gom.includes("L1-DE")); assert.ok(x.out.phieu.some((l) => /Không cắt.*Lót giữa/.test(l))); assert.ok(!x.out.sheets.some((s) => s.mat === R.KO));
  x = await xuat((e) => { e.mat = R.KO; }); assert.ok(!x.gom.includes(`CT${x.so.id}`) && x.gom.includes(`CHAN1-CT${x.so.id}`));
  x = await xuat((e) => { e.dem = ""; }); assert.ok(!x.gom.includes(`CHAN1-CT${x.so.id}`)); assert.ok(G.area(G.inter(x.out.nen, x.so.g)) > 0.99 * x.so.a); assert.ok(x.out.phieu.some((l) => /Dán thẳng lên mặt nền/.test(l)));
  x = await xuat((e, A) => { A.nenMat = R.KO; }); assert.ok(!x.gom.includes("NEN"));
});
