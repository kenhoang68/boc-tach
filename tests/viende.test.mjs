// Viền đế: đường ngoài cùng ôm cả phần chi tiết nhô ra khỏi tấm chính; nền kim loại + lỗ góc vẫn theo tấm chính.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { run } from "./run.mjs";
import * as R from "../site/app/rules.js";
import * as G from "../site/app/geom.js";
const S = R.DEFAULT_SET;
const hinh = (kind, g, rgb, src = {}) => ({ kind, g, rgb, a: G.area(g), b: G.bounds(g), src });
const net = (x0, y0, x1, y1, w = 0.35) => hinh("stroke", G.diff(G.rect(x0 - w / 2, y0 - w / 2, x1 + w / 2, y1 + w / 2), G.rect(x0 + w / 2, y0 + w / 2, x1 - w / 2, y1 - w / 2)), [0, 0, 0], { width: w });
const kho = (b) => [b[2] - b[0], b[3] - b[1]].map((v) => +v.toFixed(1));
function bien(loai) { // tấm chính 450×280, tấm nhà nhô lên 20mm, mái nhà nằm sát mép trên
  const plate = G.rect(0, 0, 450, 280), nha = G.rect(32, -20, 239, 162), mai = G.rect(80, -14, 190, 20);
  const A = R.buildElements(plate, [hinh("fill", plate, [1, 1, 1]), net(0, 0, 450, 280), hinh("fill", nha, [0.9, 0.9, 0.9]), net(32, -20, 239, 162), hinh("fill", mai, [1, 0.8, 0]), hinh("fill", G.rect(280, 40, 400, 150), [1, 0.8, 0])], [], null, S);
  R.defaults(A, loai, R.DEFAULT_KHO, S); return A;
}
test("đế, lót ôm phần nhô; nền giữ khổ tấm chính", async () => {
  for (const loai of ["trung_inox", "trung_alu", "led"]) {
    const A = bien(loai), v = R.vienDe(A, loai); assert.deepEqual(kho(v.b), [450, 300], loai); assert.ok(Math.abs(G.area(v.g) - (450 * 280 + 207 * 20)) < 1);
    const out = await R.build(A, loai, R.DEFAULT_KHO, S, "T"); assert.match(out.phieu[1], /450\.0 × 300\.0/); assert.ok(kho(G.bounds(out.nen))[1] <= 280);
    assert.ok(out.phieu.some((l) => /viền ngoài cùng 450×300mm/.test(l)));
    const de = out.sheets.find((s) => s.mat === R.lopMat(loai, S, "de")), a = Math.max(...de.placed.map((p) => G.area(p)));
    assert.ok(a > 450 * 280, "tấm đế gồm cả phần nhô");
  }
});
test("bỏ qua chi tiết nhô thì đế về khổ tấm chính; biển giá rẻ giữ nguyên viền", () => {
  const A = bien("trung_inox"); for (const e of A.els) if (R.nhoRa(A, e)) e.nhom = "bo"; assert.deepEqual(kho(R.vienDe(A, "trung_inox").b), [450, 280]);
  assert.deepEqual(kho(R.vienDe(bien("re"), "re").b), [450, 280]);
});
test("nét kẻ mép biển, mép tấm nền phụ không dính vào chi tiết", () => {
  const A = bien("trung_inox"); assert.equal(A.els.length, 3); for (const e of A.els.filter((x) => x.kind === "art")) assert.ok(e.b[2] - e.b[0] <= 121);
});
const loan = fileURLToPath(new URL("./fixtures/loan.ai", import.meta.url));
test("đơn Loan: khổ đế tròn 350 × 250", { skip: !existsSync(loan) }, async () => { const { A } = await run(loan, "trung_inox", "T"); assert.deepEqual(kho(R.vienDe(A, "trung_inox").b), [350, 250]); });
