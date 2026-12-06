// Biển vẫy cầm tay: tách hình khỏi nền trắng, đường cắt bế nới viền 0–5mm, file in + DXF cùng khung.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import * as mupdf from "mupdf";
import * as G from "../site/app/geom.js";
import { capture } from "../site/app/capture.js";
import * as V from "../site/app/vay.js";
import * as TD from "../site/app/tiendo.js";
G.setClipper(createRequire(import.meta.url)("clipper-lib"));

const FX = fileURLToPath(new URL("./fixtures/vay.ai", import.meta.url));
const near = (a, b, t) => Math.abs(a - b) <= t;

test("biển vẫy: 2 ảnh nền trắng → 2 biển, viền nới đúng số mm, file in cùng khung DXF", { skip: !existsSync(FX) && "thiếu tests/fixtures/vay.ai" }, async (t) => {
  const cap = capture(mupdf, new Uint8Array(readFileSync(FX)));
  const pt = V.vayPhanTich(mupdf, cap, V.VAY_SET);
  const kho = (vien) => V.vayDuongCat(pt.fg, { ...V.VAY_SET, vien }).pieces.map((p) => [p.b[2] - p.b[0], p.b[3] - p.b[1]]);
  const k0 = kho(0), k3 = kho(3), k5 = kho(5);
  await t.test("2 biển, không lấy cả khung ảnh nền trắng", () => {
    assert.equal(k0.length, 2);
    assert.ok(k0[0][1] < 505, `biển 1 ${k0[0]}`); // ảnh gốc 397×530
    const p0 = V.vayDuongCat(pt.fg, { ...V.VAY_SET, vien: 0 }).pieces[0];
    assert.ok(p0.a < 0.8 * 397 * 530, `diện tích ${p0.a}`);
  });
  await t.test("viền 3mm / 5mm: khổ cắt to thêm 2×viền", () => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { assert.ok(near(k3[i][j] - k0[i][j], 6, 0.8)); assert.ok(near(k5[i][j] - k0[i][j], 10, 0.8)); }
  });
  await t.test("file in: dpi theo ảnh gốc (~70dpi → 150), khung = khung DXF", () => {
    assert.ok(V.dpiAnh(cap) < 100); assert.equal(V.dpiGoc(cap), 150);
    const dc = V.vayDuongCat(pt.fg, { ...V.VAY_SET, vien: 3, mauVien: "#ffd400" });
    const x = V.vayXuat(mupdf, cap, dc.pieces[0].g, dc.fgG, { ...V.VAY_SET, vien: 3, mauVien: "#ffd400", dpi: 150 });
    assert.equal(x.dpi, 150);
    assert.ok(x.dxf.includes("KHUNG-FILE-IN") && x.dxf.includes("\nCAT\r"));
    assert.ok(near(x.wmm, x.W / (150 / 25.4), 0.01) && near(x.hmm, x.H / (150 / 25.4), 0.01));
    const ti = new DataView(x.tif.buffer, x.tif.byteOffset); assert.equal(ti.getUint16(0, true), 0x4949);
  });
  await t.test("làm mịn: đường cắt ngắn hơn (vòng qua khe), không ăn vào phần in", () => {
    const L = (muot) => V.vayDuongCat(pt.fg, { ...V.VAY_SET, vien: 5, muot }).pieces.reduce((s, p) => s + p.g[0].reduce((t, a, k, o) => t + Math.hypot(a.X - o[(k + 1) % o.length].X, a.Y - o[(k + 1) % o.length].Y), 0), 0);
    assert.ok(L(8) < 0.97 * L(0), `${L(8)} / ${L(0)}`);
    const lot = (vien, muot) => { const dc = V.vayDuongCat(pt.fg, { ...V.VAY_SET, vien, muot }); return G.area(G.diff(dc.fgG, dc.cut)); };
    for (const vien of [0, 3]) { const goc = lot(vien, 0); // viền 0 vốn bỏ sợi mảnh < 0,3mm
      for (const muot of [8, 15]) assert.ok(lot(vien, muot) <= goc + 1, `muot ${muot} vien ${vien}: phần in lọt ra ngoài đường cắt`); }
  });
  await t.test("viền 0: đường cắt bám sát phần in (diện tích gần bằng)", () => {
    const dc = V.vayDuongCat(pt.fg, { ...V.VAY_SET, vien: 0 });
    assert.ok(G.area(dc.cut) / G.area(dc.fgG) < 1.03);
  });
});

test("đoán loại: tên sản phẩm biển vẫy → vay; chữ LED đứng riêng → led", () => {
  assert.equal(TD.doanLoai({ product: "Biển vẫy cầm tay khai trương" }), "vay");
  assert.equal(TD.doanLoai({ product: "Biển LED 50x35" }), "led");
  assert.equal(TD.doanLoai({ product: "Biển số nhà INOX" }), "trung_inox");
});
