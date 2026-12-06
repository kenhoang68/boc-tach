// QR code để bàn: nhận mặt, ghi chú vật liệu, khung gương, lưỡi + đế, fomex tặng, lót trắng.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import * as mupdf from "mupdf";
import * as G from "../site/app/geom.js";
import { capture, sampleShadeColors } from "../site/app/capture.js";
import * as Q from "../site/app/qr.js";
import * as TD from "../site/app/tiendo.js";
import { xep } from "../site/app/xep.js";
import { sauXep } from "../site/app/trung.js";
G.setClipper(createRequire(import.meta.url)("clipper-lib"));

const FX = (n) => fileURLToPath(new URL(`./fixtures/${n}`, import.meta.url));
const near = (a, b, t) => Math.abs(a - b) <= t;
const doc = (n, ten = "") => { const cap = capture(mupdf, new Uint8Array(readFileSync(FX(n)))); sampleShadeColors(mupdf, cap.page, cap.shapes, cap.pageBox, cap.pages); return { cap, an: Q.qrPhanTich(cap, ten) }; };

test("QR mica trắng sữa: viền + khung QR gương vàng, đế có lớp gương, lưỡi 7mm", { skip: !existsSync(FX("qr1.ai")) && "thiếu tests/fixtures/qr1.ai" }, () => {
  const { cap, an } = doc("qr1.ai"), o = Q.qrOpt(an);
  assert.equal(an.faces.length, 1); assert.equal(o.mat, "sua"); assert.ok(o.fomex);
  const f = an.faces[0];
  assert.deepEqual(f.mir.map((m) => [m.kieu, m.loai]), [["khung", "vang"], ["vien", "vang"]]);
  assert.equal(o.guongDe, "vang"); // mặt trắng sữa → đế thêm lớp gương cùng màu
  // viền gương cùng cỡ mặt 200×200, đặt đè lên mặt (không làm mặt to ra)
  assert.ok(near(f.b[2] - f.b[0], 200, 0.1) && near(f.b[3] - f.b[1], 200, 0.1), `mặt ${f.b[2] - f.b[0]}×${f.b[3] - f.b[1]}`);
  const vb = G.bounds(f.mir[1].g); assert.ok(vb.every((v, i) => near(v, f.b[i], 0.05)), "viền gương trùng mép mặt");
  assert.ok(near(G.area(f.mir[1].g), G.area(f.g) - G.area(G.offset(f.g, -3.53, "round")), 2));
  const h = Q.qrHinh(f, o), b = G.bounds(h.mat);
  assert.deepEqual(h.luoi, [90, 7]);
  assert.ok(near(b[3] - b[1] - (f.b[3] - f.b[1]), 7, 0.1), "lưỡi thò xuống 7mm");
  // khe đế: rộng lưỡi + 0,2 × dày mặt 2mm + 0,2
  const lo = G.polys(h.de)[0].holes; assert.equal(lo.length, 1);
  const kb = G.bounds([lo[0]]); assert.ok(near(kb[2] - kb[0], 90.2, 0.05) && near(kb[3] - kb[1], 2.2, 0.05), `${kb[2] - kb[0]}×${kb[3] - kb[1]}`);
  // tấm gương vàng: khung QR + lớp gương đế lấp vào lòng viền → khổ tấm = khổ viền
  return xep([...f.mir.map((m) => m.g), h.de], { gap: 1, width: 600, res: 0.5, theoKhung: true }).then((pl) => {
    const b = G.bounds(G.union(...pl)); assert.ok(b[2] <= 200.5 && b[3] <= 200.5, `tấm gương ${b[2]}×${b[3]}`);
    // trùng cạnh: khung QR sát mép trong viền, gương đế trượt khỏi góc bo để sát mép trên viền + sát khung
    const t = sauXep(pl, { kieu: "trung", gap: 1, res: 0.5 }); assert.match(t.khe, /^trùng cạnh: 3 đoạn/, t.khe);
  }).then(() => {
  // mica trắng sữa: không lót trắng
  const p = Q.qrIn(mupdf, cap, f, h.mat, o); let trang = 0; for (let i = 0; i < p.W * p.H; i++) if (p.bytes[p.bytes.length - p.W * p.H * 5 + i * 5 + 4] !== 255) trang++;
  assert.equal(trang, 0);
  });
});

test("QR mica nhám (cháo): 2 khung gương bạc, mặt fomex riêng, lót trắng chỉ dưới phần màu + ô QR", { skip: !existsSync(FX("qr2.ai")) && "thiếu tests/fixtures/qr2.ai" }, () => {
  const { cap, an } = doc("qr2.ai"), o = Q.qrOpt(an);
  assert.equal(an.faces.length, 1, "mặt FOMEX TẶNG không tính là mặt QR");
  assert.equal(o.mat, "chao"); assert.equal(o.de, "chao"); assert.equal(o.guongDe, "");
  const f = an.faces[0];
  assert.notEqual(f.fomexFace, f, "fomex lấy đúng bản fomex sale vẽ riêng");
  assert.ok(f.fomexFace.b[0] > f.b[2], "bản fomex nằm bên phải");
  assert.deepEqual(f.mir.map((m) => m.loai), ["bac", "bac"]); assert.equal(f.qrs.length, 2);
  for (const m of f.mir) assert.equal(G.polys(m.g)[0].holes.length, 1, "khung rỗng ruột");
  const h = Q.qrHinh(f, o); assert.deepEqual(h.luoi, [90, 5]);
  const p = Q.qrIn(mupdf, cap, f, h.mat, o), N = p.W * p.H, off = p.bytes.length - N * 5;
  let lot = 0, tong = 0; for (let i = 0; i < N; i++) { if (p.inMask[i]) tong++; if (p.bytes[off + i * 5 + 4] === 0) lot++; }
  assert.equal(lot, tong, "mọi điểm in đều có lót trắng");
  assert.ok(tong < 0.5 * N, `nền trắng không in (${tong}/${N})`);
});

test("QR chỉ có tên file ghi vật liệu: lấy theo tên file", { skip: !existsSync(FX("qr3.ai")) && "thiếu tests/fixtures/qr3.ai" }, () => {
  const { an } = doc("qr3.ai", "Ngọc Hà-Beauty - QR MICA NHÁM.ai"), o = Q.qrOpt(an);
  assert.equal(an.faces.length, 1); assert.equal(o.mat, "chao"); assert.equal(an.matNguon, "tên file");
  assert.ok(o.fomex); assert.equal(an.faces[0].fomexFace, an.faces[0], "không có bản fomex riêng → in từ chính mặt QR");
  assert.deepEqual(Q.qrOpt(an, { mat: "trong" }).de, "trong");
});

test("đoán loại QR từ tên sản phẩm POS", () => {
  assert.equal(TD.doanLoai({ product: "QR code để bàn mica" }), "qr");
  assert.equal(TD.doanLoai({ product: "Biển LED 50x35" }), "led");
});
