// Quy tắc kỹ thuật xưởng (25/12/2026): đệm theo độ quan trọng, cắt thủng theo đèn + vật liệu, độ nổi = đệm − tấm bị khoét.
import test from "node:test";
import assert from "node:assert/strict";
import "./run.mjs";
import * as R from "../site/app/rules.js";
import * as G from "../site/app/geom.js";
const S = R.DEFAULT_SET, hinh = (g, rgb = [0.91, 0.06, 0.11]) => ({ kind: "fill", g, rgb, a: G.area(g), b: G.bounds(g), src: {} });
const chuO = (x, y, w, h, n) => G.diff(G.rect(x, y, x + w, y + h), G.rect(x + n, y + n, x + w - n, y + h - n));
function bien(loai, nen, panel) { // số "00" cao 90 (đã thành hình), 1 thanh trang trí ở nửa trên, chữ O nhỏ
  const p = G.rect(0, 0, 400, 250), ds = [hinh(p, [1, 1, 1])]; if (panel) ds.push(hinh(G.rect(150, 20, 390, 230), [0.8, 0.8, 0.8]));
  ds.push(hinh(chuO(200, 100, 55, 90, 14)), hinh(chuO(262, 100, 55, 90, 14)), hinh(G.rect(40, 30, 120, 50), [0, 0, 0]), hinh(chuO(40, 180, 20, 30, 5), [0, 0, 0]));
  const A = R.buildElements(p, ds, [], null, S); A.nenMat = nen; R.defaults(A, loai, R.DEFAULT_KHO, S); return A;
}
const lay = (A, x) => A.els.find((e) => e.kind === "art" && Math.abs(e.b[0] - x) < 1), dung = (A, l) => R.build(A, l, R.DEFAULT_KHO, S, "T");
const INOX = "INOX304 xước bạc 1mm", ALU = "Alu trắng sữa 3mm";
test("số nhà đã thành hình được đoán là chính, đệm 5; còn lại 3 dù ở nửa trên", () => {
  const A = bien("trung_inox", INOX); for (const e of A.els.filter((e) => e.kind === "art")) { const so = e.b[1] === 100 || Math.round(e.b[1]) === 100; assert.equal(e.dem, so ? "5" : "3", e.name); assert.equal(e.chinh, so); assert.equal(e.doan, so); }
});
test("đọc được số nhà thì lấy đúng số đó, không đoán", () => {
  const A = bien("led", INOX), t = lay(A, 40); Object.assign(t, { kind: "text", isNumber: true }); R.timChinh(A); assert.deepEqual(A.els.filter((e) => e.chinh).map((e) => e.id), [t.id]); assert.ok(!t.doan);
});
test("độ nổi: đệm trừ độ dày tấm bị khoét", () => {
  const n = (l, m, d) => { const A = bien(l, m), e = lay(A, 200); e.dem = d; return R.doNoi(e, A.els, l, m, S); };
  assert.equal(n("trung_inox", INOX, "3").v, 2); assert.equal(n("trung_inox", INOX, "5").v, 4); assert.equal(n("trung_inox", ALU, "5").v, 5); assert.equal(n("led", ALU, "5").v, 2); assert.equal(n("led", ALU, "3+3").v, 3);
  assert.deepEqual([n("led", ALU, "3").v, n("led", ALU, "3").chim, n("trung_alu", ALU, "3").chim], [0, true, false]);
});
test("cắt thủng theo đèn + vật liệu, không theo tên loại biển", async () => {
  for (const [l, m, thung] of [["trung_alu", INOX, true], ["trung_inox", INOX, true], ["trung_alu", ALU, false], ["trung_inox", ALU, false], ["led", ALU, true], ["led", INOX, true]]) {
    const A = bien(l, m), so = lay(A, 200), out = await dung(A, l), con = G.area(G.inter(out.nen, so.g)) / so.a; assert.ok(thung ? con < 0.06 : con > 0.99, `${l} ${m} ${con}`);
    if (thung) { assert.ok(G.area(G.inter(out.nen, G.rect(214.5, 114.5, 240.5, 175.5))) > 1500, "còn ruột số"); }
  }
});
test("biển đèn nền Alu: giữ lõi bằng cầu 2mm, chân lọt lỗ, có cảnh báo khi không nổi", async () => {
  const A = bien("led", ALU), out = await dung(A, "led"), ps = G.polys(out.nen), chan = out.sheets.flatMap((s) => s.placed); assert.ok(chan.length);
  assert.ok(ps.length <= 3, "chỉ lõi to (>1000mm²) mới cắt rời"); assert.ok(out.phieu.some((x) => /Cầu giữ lõi trên Alu rộng 2mm/.test(x))); assert.ok(out.phieu.some((x) => /CẢNH BÁO: #.*không nổi lên/.test(x)));
  const goc = G.rect(40, 30, 120, 50); assert.ok(G.area(G.inter(out.nen, goc)) < 0.05, "góc vuông của chân lọt qua lỗ dao tròn");
});
test("biển đèn có tấm nền phụ Alu: chữ trên tấm đó cũng thủng", async () => {
  const A = bien("led", INOX, true), p = A.els.find((e) => e.kind === "panel"); p.mat = ALU; await dung(A, "led"); const so = lay(A, 200); assert.equal(so.parent, p.id); assert.ok(G.area(G.inter(p.pieceG, so.g)) < 0.06 * so.a);
  const B = bien("trung_inox", INOX, true), q = B.els.find((e) => e.kind === "panel"); q.mat = ALU; await dung(B, "trung_inox"); assert.ok(G.area(G.inter(q.pieceG, lay(B, 200).g)) > 0.99 * so.a);
});
