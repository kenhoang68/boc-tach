// Chi tiết 2 màu (lá cờ đỏ + sao vàng): chọn in UV mica trắng sữa 2mm, hoặc khảm (đỏ thủng sao + sao vàng ghép vào).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as G from "../site/app/geom.js";
import * as R from "../site/app/rules.js";
G.setClipper(createRequire(import.meta.url)("clipper-lib"));

const sao = (cx, cy, r) => G.fromRings([Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.4 : r; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; })]);
function bien() {
  const plate = G.rect(0, 0, 350, 240), PB = G.bounds(plate);
  const co = G.rect(100, 50, 200, 120), s = sao(150, 85, 25);
  const parts = [{ g: co, rgb: [0.91, 0.06, 0.11], a: G.area(co), kind: "fill" }, { g: s, rgb: [1, 0.9, 0], a: G.area(s), kind: "fill" }];
  const g = G.union(co, s), e = { id: 1, kind: "art", name: "Lá cờ", g, a: G.area(g), b: G.bounds(g), parts, rgb: parts[0].rgb, multi: false, metal: null, parent: "nen", inFrame: false };
  const A = { plate, PB, PA: G.area(plate), els: [e], images: [] };
  R.defaults(A, "trung_alu", R.DEFAULT_KHO, R.DEFAULT_SET);
  return { A, e, saoA: G.area(s) };
}
const phoiCua = (out, ma) => out.sheets.flatMap((sh) => (sh.gom || []).map((x) => [sh.mat, x])).filter(([, x]) => x.startsWith(ma));

test("nhận ra sao vàng là màu phụ, gợi ý khảm Mica đỏ + Mica vàng", () => {
  const { A, e, saoA } = bien();
  assert.equal(e.mat, "Mica đỏ 3mm"); // mặc định như cũ
  const phu = R.mauPhu(e); assert.equal(phu.length, 1); assert.ok(Math.abs(phu[0].a - saoA) < 2);
  assert.equal(R.khamGoiY(R.toHex(e.rgb), phu[0].hex, R.DEFAULT_KHO, R.DEFAULT_SET, "trung_alu"), "Mica đỏ 3mm ⊕ khảm Mica vàng 3mm");
  assert.ok(R.matList(R.DEFAULT_KHO, "trung_alu").includes("Mica trắng sữa 2mm + in UV"));
});

test("khảm: tấm đỏ thủng đúng hình sao, sao vàng cắt rời", async () => {
  const { A, e, saoA } = bien();
  e.mat = "Mica đỏ 3mm ⊕ khảm Mica vàng 3mm";
  const out = await R.build(A, "trung_alu", R.DEFAULT_KHO, R.DEFAULT_SET, "T1");
  const mats = phoiCua(out, "CT1");
  assert.deepEqual(mats.map(([m, x]) => `${m}:${x}`).sort(), ["Mica vàng 3mm:CT1-KHAM", "Mica đỏ 3mm:CT1"].sort());
  assert.ok(Math.abs(G.area(e.khamG) - saoA) < 2, "sao đúng diện tích");
  assert.ok(Math.abs(G.area(e.pieceG) - (100 * 70 - saoA)) < 3, "tấm đỏ thủng hình sao");
  assert.equal(out.prints.filter((p) => p.ten.includes("CT1")).length, 0, "không cần in UV");
});

test("in UV: mica trắng sữa 2mm có file in màu cả cờ lẫn sao", async () => {
  const { A, e } = bien();
  e.mat = "Mica trắng sữa 2mm + in UV";
  const out = await R.build(A, "trung_alu", R.DEFAULT_KHO, R.DEFAULT_SET, "T2");
  assert.deepEqual(phoiCua(out, "CT1").map(([m]) => m), ["Mica trắng sữa 2mm"]);
  const p = out.prints.find((x) => x.ten.includes("CT1")); assert.ok(p, "có file in");
});
