// Ảnh thật trong thiết kế (hình chibi…) phải được in; ảnh hiệu ứng mockup (bóng đổ, ánh kim) thì bỏ.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import * as mupdf from "mupdf";
import * as G from "../site/app/geom.js";
import { capture, sampleShadeColors } from "../site/app/capture.js";
import { timAnhThat, veAnh } from "../site/app/anh.js";
import * as R from "../site/app/rules.js";
G.setClipper(createRequire(import.meta.url)("clipper-lib"));

const FX = fileURLToPath(new URL("./fixtures/thuyduong.ai", import.meta.url));
test("2 biển alu có hình gia đình chibi: nhận 2 ảnh thật / 28 ảnh hiệu ứng, ảnh vào file in", { skip: !existsSync(FX) && "thiếu tests/fixtures/thuyduong.ai" }, async () => {
  const cap = capture(mupdf, new Uint8Array(readFileSync(FX)));
  assert.equal(cap.images.filter((b) => b.that).length, 2);
  cap.anhThat = timAnhThat(mupdf, cap);
  const S = R.DEFAULT_SET, res = R.analyzeFull(cap, S, (box) => sampleShadeColors(mupdf, cap.page, cap.shapes, box, cap.pages));
  assert.equal(res.signs.length, 2);
  for (const b of res.signs) {
    R.defaults(b.A, "re", [], S);
    const a = b.A.els.filter((e) => e.kind === "anh");
    assert.equal(a.length, 1); assert.equal(a[0].nhom, "in");
    const bb = a[0].b; assert.ok(bb[2] - bb[0] > 150 && bb[2] - bb[0] < 180, `rộng ảnh ${bb[2] - bb[0]}`);
    for (const p of a[0].parts) p.anh.ras = veAnh(mupdf, cap, p.anh.idx, p.anh.box, 300 / 25.4);
  }
  const out = await R.buildNhieu(res.signs.map((b) => ({ A: b.A, qty: 1 })), "re", [], S, "TD");
  assert.equal(out.prints.length, 1);
  const p = out.prints[0], pv = p.prev; // vùng ảnh (góc trên trái biển 1): phải có nhiều màu, không trắng trơn
  const set = new Set();
  for (let y = Math.round(pv.h * 0.05); y < pv.h * 0.2; y += 3) for (let x = Math.round(pv.w * 0.1); x < pv.w * 0.5; x += 3) { const o = (y * pv.w + x) * 4; set.add((pv.rgba[o] >> 4) * 256 + (pv.rgba[o + 1] >> 4) * 16 + (pv.rgba[o + 2] >> 4)); }
  assert.ok(set.size > 60, `số màu vùng ảnh ${set.size}`);
});
