// Âm bản: cắt thủng giữ lõi trên mặt; lớp ngay dưới để nguyên hoặc khoét ô bao trọn chữ rồi ghép tấm màu cùng hình.
import test from "node:test";
import assert from "node:assert/strict";
import "./run.mjs";
import * as R from "../site/app/rules.js";
import * as G from "../site/app/geom.js";
const S = R.DEFAULT_SET, tru = (a, b) => G.diff(a, b);
const hinh = (g, rgb) => ({ kind: "fill", g, rgb, a: G.area(g), b: G.bounds(g), src: {} });
const chuO = (x, y, w = 40, h = 60, n = 8) => tru(G.rect(x, y, x + w, y + h), G.rect(x + n, y + n, x + w - n, y + h - n)); // chữ O: có 1 lõi
function bien(loai, sua, panel = false) {
  const plate = G.rect(0, 0, 400, 250), ds = [hinh(plate, [1, 1, 1])]; if (panel) ds.push(hinh(G.rect(20, 120, 380, 230), [0.8, 0.8, 0.8]));
  ds.push(hinh(G.union(chuO(60, 140)), [0.91, 0.06, 0.11]), hinh(chuO(200, 140), [0.91, 0.06, 0.11]), hinh(G.rect(100, 30, 140, 90), [0, 0, 0]));
  const A = R.buildElements(plate, ds, [], null, S); R.defaults(A, loai, R.DEFAULT_KHO, S); sua(A); return A;
}
const o = (A, x) => A.els.find((e) => e.kind === "art" && Math.abs(e.b[0] - x) < 1);
const dt = (out, mat) => out.sheets.filter((s) => s.mat === mat).flatMap((s) => s.placed);
const manh = (g) => G.polys(g).length;
const loiDinh = (g, x) => G.polys(g).filter((p) => G.area(G.inter(p.g || p, G.rect(x + 10, 150, x + 30, 190))) > 790 && G.area(p.g || p) > 5000).length === 1; // lõi còn và liền với tấm
for (const [loai, duoi] of [["led", "Mica cháo 3mm"], ["trung_inox", "Mica trong 3mm"], ["trung_alu", "Mica trong 3mm"]]) {
  test(`${loai}: chữ âm bản trên nền, ghép ô mica đỏ`, async () => {
    const A = bien(loai, (A) => { for (const x of [60, 200]) Object.assign(o(A, x), { nhom: "am", mat: "Mica đỏ 3mm" }); }), out = await R.build(A, loai, R.DEFAULT_KHO, S, "T");
    assert.equal(manh(out.nen), 1, "lõi được giữ, nền 1 mảnh"); const c = o(A, 60);
    assert.ok(G.area(G.inter(out.nen, c.g)) < 0.06 * c.a, "chữ cắt thủng"); assert.ok(G.area(G.inter(out.nen, G.rect(70, 150, 90, 190))) > 790, "còn lõi");
    const mau = dt(out, "Mica đỏ 3mm"); assert.equal(mau.length, 2, "2 ô màu"); for (const g of mau) { const b = G.bounds(g); assert.deepEqual([b[2] - b[0], b[3] - b[1]].map(Math.round).sort(), [44, 64]); }
    const lot = dt(out, duoi).sort((a, b) => G.area(b) - G.area(a))[0], lo = 4 * Math.PI * 25; assert.ok(Math.abs(G.area(lot) - (400 * 250 - lo - 2 * 44 * 64)) < 5, "lớp dưới khoét đúng 2 ô");
    assert.ok(!out.sheets.some((s) => s.gom.some((m) => m === `CT${c.id}` || m === `CHAN1-CT${c.id}`)), "không cắt chữ nổi, không cắt chân");
  });
}
test("để nguyên lớp dưới thì không khoét", async () => {
  const A = bien("led", (A) => Object.assign(o(A, 60), { nhom: "am", mat: "" })), out = await R.build(A, "led", R.DEFAULT_KHO, S, "T");
  assert.ok(!out.phieu.some((l) => /khoét dẫn đèn/.test(l))); assert.ok(out.phieu.some((l) => /cắt thủng, giữ 1 lõi/.test(l))); assert.ok(loiDinh(out.nen, 60));
});
test("chữ âm bản trên tấm nền phụ: khoét lớp đệm 3mm ngay dưới tấm đó", async () => {
  const A = bien("trung_inox", (A) => Object.assign(o(A, 60), { nhom: "am", mat: "Mica đỏ 3mm" }), true), p = A.els.find((e) => e.kind === "panel"); assert.equal(o(A, 60).parent, p.id);
  const out = await R.build(A, "trung_inox", R.DEFAULT_KHO, S, "T"); assert.ok(out.phieu.some((l) => /khoét đệm của Tấm nền phụ 1/.test(l))); const w = dt(out, "Mica đỏ 3mm").filter((g) => Math.abs(G.area(g) - 44 * 64) < 1); assert.equal(w.length, 1, "1 ô màu 44×64");
});
test("cùng màu sát nhau gộp 1 ô; khác màu không đè nhau", async () => {
  const hai = (m2) => bien("led", (A) => { const a = o(A, 60), b = o(A, 200); b.g = G.translate(b.g, -95, 0); b.b = G.bounds(b.g); for (const p of b.parts) p.g = b.g; Object.assign(a, { nhom: "am", mat: "Mica đỏ 3mm" }); Object.assign(b, { nhom: "am", mat: m2 }); });
  let out = await R.build(hai("Mica đỏ 3mm"), "led", R.DEFAULT_KHO, S, "T"); assert.equal(dt(out, "Mica đỏ 3mm").length, 1);
  out = await R.build(hai("Mica vàng 3mm"), "led", R.DEFAULT_KHO, S, "T"); const t = ["Mica đỏ 3mm", "Mica vàng 3mm"].map((m) => dt(out, m).reduce((x, g) => x + G.area(g), 0)); assert.ok(t[0] + t[1] <= 95 * 70 + 1); assert.ok(!out.phieu.some((l) => /không phủ hết/.test(l)));
});
test("gợi ý màu theo thiết kế", () => {
  assert.equal(R.amMat({ rgb: "#e8101c" }, R.DEFAULT_KHO, S, "led"), "Mica đỏ 3mm"); assert.equal(R.amMat({ rgb: "#ffffff" }, R.DEFAULT_KHO, S, "led"), "");
  assert.equal(R.amMat({ rgb: "#000000" }, R.DEFAULT_KHO, S, "led"), ""); assert.equal(R.amMat({ rgb: "#cccccc", metal: "vang" }, R.DEFAULT_KHO, S, "trung_inox"), "");
});
const dong = (giua) => { // 2 dòng đỏ dài ngắn khác nhau, giữa (bên phải dòng ngắn) có thể có chi tiết khác
  const plate = G.rect(0, 0, 400, 250), ds = [hinh(plate, [1, 1, 1]), hinh(G.rect(50, 50, 350, 80), [0.91, 0.06, 0.11]), hinh(G.rect(50, 86, 110, 116), [0.91, 0.06, 0.11])]; if (giua) ds.push(hinh(G.rect(200, 90, 240, 112), [0, 0, 0]));
  const A = R.buildElements(plate, ds, [], null, S); R.defaults(A, "led", R.DEFAULT_KHO, S); for (const e of A.els) if (e.kind === "art" && e.b[0] < 60) Object.assign(e, { nhom: "am", mat: "Mica đỏ 3mm" });
  if (giua) Object.assign(A.els.find((e) => Math.abs(e.b[0] - 200) < 1), giua); return R.build(A, "led", R.DEFAULT_KHO, S, "T");
};
test("các dòng cùng màu gần nhau gộp 1 hình chữ nhật, lề 2mm", async () => {
  const m = dt(await dong(), "Mica đỏ 3mm"); assert.equal(m.length, 1); assert.ok(Math.abs(G.area(m[0]) - 304 * 70) < 2);
});
test("hình chữ nhật chung đè chữ nổi / chữ âm bản khác màu thì để ô riêng", async () => {
  for (const giua of [{ nhom: "noi" }, { nhom: "am", mat: "" }, { nhom: "am", mat: "Mica vàng 3mm" }]) {
    const m = dt(await dong(giua), "Mica đỏ 3mm"); assert.equal(m.length, 2, JSON.stringify(giua)); assert.ok(Math.abs(m.reduce((a, g) => a + G.area(g), 0) - (304 * 34 + 64 * 34)) < 2);
  }
});
