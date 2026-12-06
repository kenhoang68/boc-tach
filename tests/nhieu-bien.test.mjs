// 1 file thiết kế có nhiều biển: tách đủ từng biển, gộp biển giống hệt nhau, xuất chung 1 gói.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import * as mupdf from "mupdf";
import * as G from "../site/app/geom.js";
import { capture, sampleShadeColors } from "../site/app/capture.js";
import * as R from "../site/app/rules.js";
G.setClipper(createRequire(import.meta.url)("clipper-lib"));

const FX = (n) => fileURLToPath(new URL(`./fixtures/${n}`, import.meta.url));
const has = (n) => existsSync(FX(n));
const doc = (bytes, loai) => {
  const cap = capture(mupdf, bytes);
  const res = R.analyzeFull(cap, R.DEFAULT_SET, (b) => sampleShadeColors(mupdf, cap.page, cap.shapes, b, cap.pages));
  for (const b of res.signs) R.defaults(b.A, loai, R.DEFAULT_KHO, R.DEFAULT_SET);
  return { cap, res };
};
const kho = (A) => [Math.round(A.PB[2] - A.PB[0]), Math.round(A.PB[3] - A.PB[1])];

test("2 biển khác nhau trên 1 artboard → 2 biển, xuất chung 1 gói B1/B2", { skip: !has("hai-bien.ai") && "thiếu tests/fixtures/hai-bien.ai" }, async () => {
  const { res } = doc(new Uint8Array(readFileSync(FX("hai-bien.ai"))), "re");
  assert.equal(res.signs.length, 2);
  for (const b of res.signs) { assert.deepEqual(kho(b.A), [350, 250]); assert.equal(b.qty, 1); }
  assert.ok(res.signs[0].A.PB[1] < res.signs[1].A.PB[1], "biển trên trước");
  const ten = (b) => b.A.els.filter((e) => e.kind === "text").map((e) => e.name);
  assert.ok(ten(res.signs[0]).includes("Bình yên")); assert.ok(ten(res.signs[1]).includes("Thuỳ Dương Villa"));
  const out = await R.buildNhieu(res.signs.map((b) => ({ A: b.A, qty: b.qty })), "re", R.DEFAULT_KHO, R.DEFAULT_SET, "DUONG");
  const nen = out.sheets.find((s) => s.mat === res.signs[0].A.nenMat);
  assert.ok(nen.gom.includes("B1-NEN") && nen.gom.includes("B2-NEN"), "2 tấm nền xếp chung 1 file cắt");
  const names = out.zipFiles.map(([n]) => n);
  assert.equal(names.filter((n) => n.endsWith(".dxf")).length, new Set(names.filter((n) => n.endsWith(".dxf"))).size, "không trùng tên file");
  // 2 tấm nền cùng vật liệu → gộp 1 file in (xếp dọc vì 2 × 350 + khe > khổ bàn in 600mm)
  const gop = out.prints.filter((p) => p.gom); assert.equal(gop.length, 1, out.prints.map((p) => p.ten).join(", "));
  assert.deepEqual(gop[0].gom.sort(), ["B1-NEN_in-len-tam", "B2-NEN_in-len-tam"]);
  const mm = (px) => px * 25.4 / 300; assert.ok(Math.abs(mm(gop[0].W) - 350) < 1 && Math.abs(mm(gop[0].H) - 510) < 1, `${mm(gop[0].W)}×${mm(gop[0].H)}`);
  assert.ok(names.some((n) => n.includes("IN-GOP_") && n.includes("1-VIEN-DEN")), "có viền đen định vị cho file gộp");
  assert.match(out.phieu[1], /Đơn có 2 biển/);
  assert.ok(out.phieu.some((l) => l.startsWith("BIỂN 1")) && out.phieu.some((l) => l.startsWith("BIỂN 2")));
});

test("2 artboard giống hệt nhau → 1 biển số lượng 2, phôi nhân đôi", { skip: !has("loan.ai") && "thiếu tests/fixtures/loan.ai" }, async () => {
  const src = mupdf.Document.openDocument(readFileSync(FX("loan.ai")), "application/pdf"), d = new mupdf.PDFDocument();
  d.graftPage(-1, src, 0); d.graftPage(-1, src, 0);
  const { cap, res } = doc(d.saveToBuffer("compress").asUint8Array(), "trung_inox");
  assert.equal(cap.nPages, 2, "đọc cả 2 artboard");
  assert.equal(res.signs.length, 1); assert.equal(res.signs[0].qty, 2);
  assert.deepEqual(kho(res.signs[0].A), [334, 250]);
  const one = await R.build(res.signs[0].A, "trung_inox", R.DEFAULT_KHO, R.DEFAULT_SET, "X1");
  const two = await R.buildNhieu([{ A: res.signs[0].A, qty: 2 }], "trung_inox", R.DEFAULT_KHO, R.DEFAULT_SET, "X2");
  const n = (o) => o.sheets.find((s) => s.mat === "INOX304 gương vàng 1mm").n;
  assert.equal(n(two), 2 * n(one));
});

test("file 1 biển vẫn như cũ (khung phụ tràn mép không bị tính là biển thứ 2)", { skip: !has("loan.ai") && "thiếu tests/fixtures/loan.ai" }, () => {
  const { res } = doc(new Uint8Array(readFileSync(FX("loan.ai"))), "trung_inox");
  assert.equal(res.signs.length, 1); assert.deepEqual(kho(res.signs[0].A), [334, 250]);
});
