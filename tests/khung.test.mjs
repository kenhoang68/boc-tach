// Vân vật liệu sale phóng to rồi lồng vào khung (nhóm mờ / clip): không được tạo gai trên đường cắt, chỉ lấy theo khung.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as mupdf from "mupdf";
import * as G from "../site/app/geom.js";
import { capture } from "../site/app/capture.js";
import * as R from "../site/app/rules.js";
G.setClipper(createRequire(import.meta.url)("clipper-lib"));

function pdf() { // biển 300×200pt nền xám; khung 60..240 × 40..160; trong khung: nhà đen + vân trắng mờ 8% vắt ngang (phóng to vượt khung)
  const doc = new mupdf.PDFDocument();
  const gs = doc.newDictionary(); const g0 = doc.newDictionary(); g0.put("ca", 0.08); g0.put("CA", 0.08); gs.put("GS0", g0);
  const fr = doc.newDictionary(); fr.put("Type", doc.newName("XObject")); fr.put("Subtype", doc.newName("Form")); const bb = doc.newArray(); [0, 0, 300, 200].forEach((v) => bb.push(v)); fr.put("BBox", bb);
  const grp = doc.newDictionary(); grp.put("S", doc.newName("Transparency")); fr.put("Group", grp);
  // vân: 5 vệt trắng mảnh dài 230pt (vượt khung 180pt), chạm mái nhà
  let van = "1 1 1 rg\n"; for (let i = 0; i < 5; i++) { const y = 70 + i * 18; van += `20 ${y} m 250 ${y + 0.6} l 250 ${y + 1.2} l 20 ${y + 0.6} l h f\n`; }
  const fm = doc.addStream(van, fr);
  const xo = doc.newDictionary(); xo.put("Fm0", fm);
  const res = doc.newDictionary(); res.put("ExtGState", gs); res.put("XObject", xo);
  const c = ["0.6 0.6 0.6 rg 0 0 300 200 re f", // nền
    "q 60 40 180 120 re W n 0.8 0.8 0.8 rg 0 0 300 200 re f Q", // tấm nền phụ: màu vật liệu phóng to, lồng vào khung
    "q 60 40 180 120 re W n /GS0 gs /Fm0 Do Q", // vân xước mờ 8% trong khung
    "0 0 0 rg 100 60 m 200 60 l 200 110 l 150 140 l 100 110 l h f"].join("\n"); // nhà đen
  const page = doc.addPage([0, 0, 300, 200], 0, res, c); doc.insertPage(-1, page);
  return doc.saveToBuffer("").asUint8Array().slice();
}

test("vân xước mờ trong nhóm 8% không dính vào hình; tấm lồng màu lấy đúng theo khung", () => {
  const cap = capture(mupdf, pdf());
  const A = R.analyze(cap);
  const K = 25.4 / 72, nha = A.els.find((e) => e.kind === "art" && e.rgb.every((v) => v < 0.1));
  assert.ok(nha, A.els.map((e) => e.kind + ":" + e.name).join(", "));
  const w = nha.b[2] - nha.b[0];
  assert.ok(Math.abs(w - 100 * K) < 0.5, `nhà rộng ${w.toFixed(1)}mm, phải ${(100 * K).toFixed(1)}mm (vân không được vắt ra ngoài)`);
  const tam = A.els.find((e) => e.kind === "panel");
  assert.ok(tam, "có tấm nền phụ");
  assert.ok(Math.abs(tam.b[2] - tam.b[0] - 180 * K) < 0.5 && Math.abs(tam.b[3] - tam.b[1] - 120 * K) < 0.5, `tấm ${(tam.b[2] - tam.b[0]).toFixed(1)}×${(tam.b[3] - tam.b[1]).toFixed(1)}mm`);
});
