// Biển ghép nhiều tấm nền: tấm chính là 1 tấm riêng có vật liệu riêng; lỗ vít xuyên qua mọi tấm + lớp đệm nằm ở góc.
import test from "node:test";
import assert from "node:assert/strict";
import "./run.mjs";
import * as R from "../site/app/rules.js";
import * as G from "../site/app/geom.js";
const S = R.DEFAULT_SET, hinh = (g, rgb) => ({ kind: "fill", g, rgb, a: G.area(g), b: G.bounds(g), src: {} });
function bien(loai, rgb = "#ffffff") { // tấm trên trắng 450×168, tấm dưới 450×112, tấm nhà nhô lên
  const p = G.rect(0, 0, 450, 280), A = R.buildElements(p, [hinh(p, [1, 1, 1]), hinh(G.rect(0, 168, 450, 280), [0.84, 0.83, 0.78]), hinh(G.rect(32, -20, 239, 162), [1, 1, 1]), hinh(G.rect(300, 40, 400, 140), [1, 0.9, 0])], [], null, S);
  A.plateRgb = rgb; R.defaults(A, loai, R.DEFAULT_KHO, S); return A;
}
for (const loai of ["trung_inox", "trung_alu", "led"]) test(`${loai}: tách đủ 3 tấm, lỗ vít xuyên hết`, async () => {
  const A = bien(loai), t = R.tamNen(A, loai); assert.deepEqual(t.b.map(Math.round), [0, 0, 450, 168]); assert.ok(Math.abs(t.a - (450 * 168 - 207 * 162)) < 5);
  assert.equal(A.els.filter((e) => e.kind === "panel").length, 2); assert.match(A.nenMat, /xước bạc/);
  const lo = R.loKhoan(A.els, A.PB, loai, S); assert.equal(lo.length, 4);
  const out = await R.build(A, loai, R.DEFAULT_KHO, S, "T"), duoi = A.els.find((e) => e.kind === "panel" && Math.round(e.b[1]) === 168);
  const tron = G.union(...lo.map((l) => G.circle(l.x, l.y, l.d / 2 - 0.1))); assert.ok(G.area(G.inter(duoi.pieceG, tron)) < 1, "tấm dưới có lỗ"); assert.ok(G.area(G.inter(duoi.g, tron)) > 100);
  const dem = out.sheets.filter((s) => /^Mica (trong|cháo) 3mm/.test(s.mat)).flatMap((s) => s.placed).filter((g) => { const b = G.bounds(g), d = [b[2] - b[0], b[3] - b[1]].sort((x, y) => x - y); return Math.abs(d[0] - 112) < 1 && Math.abs(d[1] - 450) < 1; });
  assert.equal(dem.length, 1); assert.ok(G.area(dem[0]) < 450 * 112 - 150, "đệm của tấm dưới cũng có 2 lỗ"); assert.ok(out.phieu.some((l) => /#N Tấm nền chính 450×168/.test(l)));
});
test("không có tấm nền phụ / biển giá rẻ thì không tách; nền có màu giữ mặc định", () => {
  const A = bien("trung_inox", "#e0c05e"); assert.equal(A.nenMat, "INOX304 gương vàng 1mm"); for (const e of A.els) if (e.kind === "panel") e.nhom = "bo"; assert.equal(R.tamNen(A, "trung_inox"), null); assert.equal(R.tamNen(bien("re"), "re"), null);
});
test("nền Alu biển không đèn: chỉ cắt đường bao, không thủng chữ số; đổi INOX hoặc biển đèn thì vẫn thủng", async () => {
  const so = G.rect(300, 40, 400, 140), con = async (loai, mat) => { const A = bien(loai); A.nenMat = mat; const out = await R.build(A, loai, R.DEFAULT_KHO, S, "T"); return { out, a: G.area(G.inter(out.nen, so)) }; };
  for (const loai of ["trung_inox", "trung_alu"]) { const { out, a } = await con(loai, "Alu trắng sữa 3mm"); assert.ok(Math.abs(a - 1e4) < 1, loai); assert.ok(G.area(G.inter(out.nen, G.rect(32, 0, 239, 162))) < 40, "vẫn khoét chỗ tấm nền phụ"); assert.ok(out.prints.some((p) => /NEN/.test(p.ten + (p.gom || []).join())), "có nét định vị để dán số"); }
  assert.ok((await con("trung_inox", "INOX304 xước bạc 1mm")).a < 1); assert.ok((await con("led", "Alu trắng sữa 3mm")).a < 1);
});
test("dải mảnh sót dọc mép tấm nền phụ được dọn, phần còn lại giữ nguyên", () => {
  const g = G.diff(G.rect(0, 0, 450, 280), G.rect(0.2, 168, 449.9, 280)), d = R.donVun(g), b = G.bounds(d); assert.ok(b[3] < 168.5, `${b}`); assert.ok(Math.abs(G.area(d) - 450 * 168) < 1);
  const o = G.diff(G.rect(0, 0, 100, 100), G.rect(1, 50, 99, 100)); assert.ok(Math.abs(G.area(R.donVun(o)) - G.area(o)) < 0.01, "gờ 1mm (cầu nối) không bị xoá");
});
