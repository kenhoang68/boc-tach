// Font hỏng (đọc ra "�"): nhận con số theo hình dáng; hình tim, ốc vít được gọi đúng tên.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as mupdf from "mupdf";
import * as G from "../site/app/geom.js";
import * as R from "../site/app/rules.js";
import { capture, sampleShadeColors } from "../site/app/capture.js";
import { docSo, tenHinh } from "../site/app/nhansi.js";
import "./run.mjs";
const FX = (n) => fileURLToPath(new URL("./fixtures/" + n, import.meta.url));

test("hình tim, hình tròn; hình vuông không bị gọi nhầm", () => {
  const tim = []; for (let i = 0; i < 60; i++) { const t = (i * Math.PI) / 30; tim.push([16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); }
  assert.equal(tenHinh(G.rotate(G.fromRings([tim]), 15, 0, 0)), "Tim"); assert.equal(tenHinh(G.circle(0, 0, 5)), "Ốc tròn"); assert.equal(tenHinh(G.circle(0, 0, 40)), "Hình tròn"); assert.equal(tenHinh(G.rect(0, 0, 10, 10)), "");
});
for (const f of ["loan.ai", "chinh.ai"]) test(`đọc số theo hình dáng không bao giờ ra số khác · ${f}`, { skip: !existsSync(FX(f)) && "thiếu file" }, () => {
  const cap = capture(mupdf, new Uint8Array(readFileSync(FX(f)))); let dung = 0;
  for (const g of cap.glyphs) if (g.rings.length && /^\d$/.test(g.ch)) { const s = docSo(mupdf, g.rings); assert.ok(s === "" || s === g.ch, `${g.ch} → ${s}`); dung += s === g.ch; }
  assert.ok(dung >= 2);
});
const NQ = fileURLToPath(new URL("../site/_tmp/quyen.ai", import.meta.url));
test("đơn Nguyễn Quyên: số nhà 17, 7 tim, 4 ốc vít", { skip: !existsSync(NQ) && "thiếu file" }, () => {
  const cap = capture(mupdf, new Uint8Array(readFileSync(NQ))), A = R.analyzeFull(cap, R.DEFAULT_SET, (b) => sampleShadeColors(mupdf, cap.page, cap.shapes, b, cap.pages)).A;
  const e = A.els.find((x) => x.name === "17"); assert.ok(e && e.isNumber); assert.equal(A.els.filter((x) => /^Tim/.test(x.name)).length, 7);
  assert.deepEqual(A.els.filter((x) => /^Ốc vít/.test(x.name)).map((x) => x.id), [9, 14, 21, 22]); assert.ok(!A.els.some((x) => x.name.includes("\uFFFD")));
});
test("ghi chú sale: chỉ lấy chữ ngoài tấm biển", { skip: !existsSync(NQ) && "thiếu file" }, async () => {
  const { ghiChu } = await import("../site/app/ghichu.js"), doc = (p) => ghiChu(capture(mupdf, new Uint8Array(readFileSync(p))));
  assert.deepEqual(doc(NQ), ["biển 37x25cm"]);
  const TA = fileURLToPath(new URL("../site/_tmp/tuean.ai", import.meta.url));
  if (existsSync(TA)) { const g = doc(TA); assert.equal(g.length, 3); assert.ok(g.includes("NỀN ALU TRẮNG SỮA MÃ EV2003") && !g.some((x) => /Chào mừng/.test(x))); }
});
test("đơn Tuệ An: nền Alu trắng sữa theo ghi chú, ghi chú in lên phiếu", { skip: !existsSync(fileURLToPath(new URL("../site/_tmp/tuean.ai", import.meta.url))) && "thiếu file" }, async () => {
  const { ghiChu } = await import("../site/app/ghichu.js"), { apVatLieu } = await import("../site/app/vlghi.js");
  const cap = capture(mupdf, new Uint8Array(readFileSync(fileURLToPath(new URL("../site/_tmp/tuean.ai", import.meta.url))))), A = R.analyzeFull(cap, R.DEFAULT_SET, (b) => sampleShadeColors(mupdf, cap.page, cap.shapes, b, cap.pages)).A;
  A.ghiSale = ghiChu(cap); R.defaults(A, "trung_alu", R.DEFAULT_KHO); apVatLieu(A, "trung_alu", R.DEFAULT_KHO, [], A.ghiSale); assert.equal(A.nenMat, "Alu trắng sữa 3mm");
  const o = await R.buildNhieu([{ A, qty: 1 }], "trung_alu", R.DEFAULT_KHO, R.DEFAULT_SET, "T", async () => {});
  assert.ok(o.phieu.some((l) => /^Ghi chú sale: .*EV2003/.test(l))); assert.ok(o.phieu.includes("Nền: Alu trắng sữa 3mm"));
});
