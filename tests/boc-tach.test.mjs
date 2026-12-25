// Test tự động: so bộ máy với bảng kết quả chuẩn (mục 4 bản giao việc). Chạy: npm test
// Cần 3 file mẫu trong tests/fixtures/: loan.ai, chinh.ai, "in mau .tif".
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as mupdf from "mupdf";
import { run } from "./run.mjs";
import * as G from "../site/app/geom.js";
import { capture } from "../site/app/capture.js";

const FX = (n) => fileURLToPath(new URL(`./fixtures/${n}`, import.meta.url));
const has = (n) => existsSync(FX(n));
const byName = (A, re) => A.els.find((e) => re.test(e.name));
const noiNums = (line) => [...line.matchAll(/Nối lõi (\d+) mm²/g)].map((m) => +m[1]).sort((a, b) => b - a);
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------- đọc TIFF (little/big endian) ----------
function tiffInfo(buf) {
  const le = buf[0] === 0x49, dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const u16 = (o) => dv.getUint16(o, le), u32 = (o) => dv.getUint32(o, le);
  const ifd = u32(4), n = u16(ifd), tags = {};
  const SZ = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 };
  for (let i = 0; i < n; i++) {
    const o = ifd + 2 + i * 12, tag = u16(o), type = u16(o + 2), cnt = u32(o + 4);
    const bytes = (SZ[type] || 1) * cnt, off = bytes <= 4 ? o + 8 : u32(o + 8);
    let val;
    if (type === 3) val = Array.from({ length: cnt }, (_, k) => u16(off + 2 * k));
    else if (type === 4) val = Array.from({ length: cnt }, (_, k) => u32(off + 4 * k));
    else if (type === 5) val = [u32(off) / u32(off + 4)];
    else val = buf.subarray(off, off + bytes);
    tags[tag] = val;
  }
  // tài nguyên Photoshop (8BIM) trong tag 34377
  const res = new Set();
  const ps = tags[34377];
  if (ps) for (let p = 0; p + 12 <= ps.length;) {
    if (String.fromCharCode(...ps.subarray(p, p + 4)) !== "8BIM") break;
    const id = (ps[p + 4] << 8) | ps[p + 5]; res.add(id);
    let q = p + 6; const nl = ps[q]; q += 1 + nl; if ((1 + nl) % 2) q++;
    const sz = (ps[q] << 24) | (ps[q + 1] << 16) | (ps[q + 2] << 8) | ps[q + 3]; q += 4;
    p = q + sz + (sz % 2);
  }
  return { W: tags[256][0], H: tags[257][0], bits: tags[258], comp: tags[259][0], photo: tags[262][0], spp: tags[277][0], xres: tags[282] && tags[282][0], extra: tags[338], icc: !!tags[34675], res };
}

test("Loan · Trung INOX", { skip: !has("loan.ai") && "thiếu tests/fixtures/loan.ai" }, async (t) => {
  const { A, out } = await run(FX("loan.ai"), "trung_inox", "LOAN");
  await t.test("13 chi tiết + ốc trang trí", () => {
    assert.equal(A.els.filter((e) => e.kind !== "screw").length, 13);
    assert.equal(A.els.filter((e) => e.kind === "screw").length, 1);
  });
  await t.test("nền INOX gương vàng 1 phôi 334×250", () => {
    assert.equal(A.nenMat, "INOX304 gương vàng 1mm");
    const sh = out.sheets.find((s) => s.mat === "INOX304 gương vàng 1mm");
    assert.equal(sh.n, 1); assert.ok(near(sh.w, 334, 1.5) && near(sh.h, 250, 1.5), `${sh.w}×${sh.h}`);
  });
  const nenLine = out.phieu.find((l) => l.startsWith("Nền: Nối"));
  await t.test("nền: lõi 211 + 3×36 nối, lõi to 3106 cắt rời", () => {
    const ns = noiNums(nenLine);
    for (const v of [211, 36, 36, 36]) { const i = ns.findIndex((x) => near(x, v, 2)); assert.ok(i >= 0, `thiếu lõi ${v}: ${ns}`); ns.splice(i, 1); }
    assert.match(nenLine, /Lõi to 310\d mm² cắt rời/);
  });
  await t.test("nền: lõi 11 mm² (đường nối thứ 5)", { todo: "bản hiện tại chỉ ra 4 đường nối, chờ anh Ken xác nhận" }, () => {
    assert.ok(noiNums(nenLine).some((x) => near(x, 11, 2)), nenLine);
  });
  await t.test("tấm bạc INOX xước bạc: nối lõi 401, 101, 91", () => {
    const l = out.phieu.find((x) => x.startsWith("Tấm nền phụ 1:"));
    const ns = noiNums(l);
    for (const v of [401, 101, 91]) assert.ok(ns.some((x) => near(x, v, 2)), `thiếu lõi ${v}: ${ns}`);
    assert.equal(byName(A, /^Tấm nền phụ/).mat, "INOX304 xước bạc 1mm");
  });
  await t.test("vật liệu + đệm từng chi tiết", () => {
    for (const [re, dem] of [[/^Bin Dâu$/, "5"], [/^HOUSE$/, "3"]]) { const e = byName(A, re); assert.equal(e.mat, "Mica đen 3mm"); assert.equal(e.dem, dem); } // đệm theo độ quan trọng: tên chính 5, còn lại 3
    const nl = byName(A, /^NHÀ THẮNG LOAN$/); assert.equal(nl.mat, "Mica đỏ 3mm"); assert.equal(nl.dem, "3");
    const co = A.els.find((e) => e.inFrame && e.mat === "Mica đỏ 3mm"); assert.ok(co, "cờ trong khung"); assert.equal(co.dem, "3");
    const co4 = A.els.filter((e) => e.mat === "Mica xanh lá 3mm"); assert.equal(co4.length, 2); for (const e of co4) assert.equal(e.dem, "3");
  });
  await t.test("INOX không nhân x3", () => {
    for (const s of out.sheets.filter((s) => s.mat.startsWith("INOX"))) assert.equal(s.du, 0);
  });
  await t.test("thư mục trong zip + phiếu", () => {
    const names = out.zipFiles.map(([n]) => n);
    assert.ok(names.some((n) => n.startsWith("01_LASER_MICA/"))); assert.ok(names.some((n) => n.startsWith("03_LASER_INOX/")));
    assert.ok(names.some((n) => n.endsWith("_phieu-boc-tach.txt")));
  });
});

test("Loan · Trung ALU", { skip: !has("loan.ai") && "thiếu tests/fixtures/loan.ai" }, async (t) => {
  const { A, out } = await run(FX("loan.ai"), "trung_alu", "LOANALU");
  await t.test("nền alu chỉ thủng ô tấm bạc", () => {
    const panel = byName(A, /^Tấm nền phụ/);
    const thung = G.area(out.thung), pa = G.area(G.inter(panel.g, A.plate));
    assert.ok(Math.abs(thung - pa) < 0.03 * pa, `thủng ${thung.toFixed(0)} vs tấm ${pa.toFixed(0)}`);
  });
  await t.test("2 file in nét định vị đúng kích thước", () => {
    const p = Object.fromEntries(out.prints.map((x) => [x.ten, [x.W, x.H]]));
    assert.deepEqual(p["NEN_in-len-tam"], [3950, 2953]);
    assert.deepEqual(p["CT1_in-len-tam"], [2519, 1400]);
  });
  await t.test("mỗi file in màu có 1 file viền đen định vị: cùng khung, chỉ K, không lót trắng", () => {
    for (const p of out.prints) {
      const f = out.zipFiles.find(([n]) => n === p.vienPath); assert.ok(f, `thiếu viền đen ${p.ten}`);
      const buf = Buffer.from(f[1]), ti = tiffInfo(buf);
      assert.deepEqual([ti.W, ti.H], [p.W, p.H], "cùng khung với file màu");
      assert.equal(ti.spp, 5);
      const off = buf.length - ti.W * ti.H * 5; // dữ liệu ảnh nằm cuối file
      let k = 0, other = 0, white = 0;
      for (let i = off; i < buf.length; i += 5) { if (buf[i + 3]) k++; if (buf[i] || buf[i + 1] || buf[i + 2]) other++; if (buf[i + 4] !== 255) white++; }
      assert.ok(k > 0, "có nét đen"); assert.equal(other, 0, "chỉ kênh K"); assert.equal(white, 0, "không lót trắng");
    }
  });
  await t.test("phôi alu cách 2mm (= dao CNC to nhất)", () => {
    for (const s of out.sheets.filter((s) => s.mat.startsWith("Alu"))) assert.equal(s.gap, 2);
  });
});

test("Chinh · Đèn LED", { skip: !has("chinh.ai") && "thiếu tests/fixtures/chinh.ai" }, async (t) => {
  const { A, out } = await run(FX("chinh.ai"), "led", "CHINH");
  await t.test("hình gia đình 7 người: 1 chi tiết nhiều màu ~16.479 mm²", () => {
    const m = A.els.filter((e) => e.multi);
    assert.equal(m.length, 1);
    assert.ok(near(m[0].a, 16479, 300), `${m[0].a}`);
    assert.equal(m[0].mat, "Mica trắng 2mm + in UV");
    assert.ok(out.prints.length >= 1);
  });
  await t.test("các dòng chữ riêng", () => {
    const names = A.els.filter((e) => e.kind === "text").map((e) => e.name);
    for (const n of ["MIÊNG THƯỢNG", "ỨNG THIÊN", "Nhà là", "nơi để về", "37"]) assert.ok(names.includes(n), `thiếu "${n}": ${names}`);
  });
  await t.test("móc chữ Ư nối liền với N (cách 0,13mm)", () => {
    const e = byName(A, /^ỨNG THIÊN$/);
    assert.ok(G.polys(e.gc).length < G.polys(e.g).length, "không có mảnh nào được nối");
  });
  await t.test("lớp LED: đế, khung viền, dẫn đèn, chân sáng mica cháo", () => {
    const mats = out.sheets.map((s) => s.mat);
    for (const m of ["Mica trắng sữa 2mm", "Mica cháo 3mm", "Mica đen 2mm"]) assert.ok(mats.includes(m), m);
  });
});

test("File in UV đúng chuẩn file mẫu xưởng", { skip: !(has("loan.ai") && has("in mau .tif")) && "thiếu file mẫu" }, async () => {
  const mau = tiffInfo(readFileSync(FX("in mau .tif")));
  const { out } = await run(FX("loan.ai"), "trung_alu", "TIF");
  const [, bytes] = out.zipFiles.find(([n]) => n.endsWith(".tif"));
  const ta = tiffInfo(Buffer.from(bytes));
  assert.equal(ta.photo, 5, "CMYK (Separated)"); assert.equal(ta.photo, mau.photo);
  assert.equal(ta.spp, 5, "CMYK + 1 spot"); assert.equal(ta.spp, mau.spp);
  assert.deepEqual([...ta.bits], [...mau.bits], "8-bit mỗi kênh");
  assert.equal(ta.comp, 1, "không nén"); assert.equal(ta.comp, mau.comp);
  assert.equal(ta.xres, 300); assert.equal(ta.xres, mau.xres);
  assert.ok(ta.icc, "có profile ICC");
  for (const id of [1006, 1045, 1077]) assert.ok(ta.res.has(id), `thiếu ImageResource ${id}`);
});

test("MuPDF: đọc lại nhiều lần + ép GC không crash", { skip: !has("loan.ai") && "thiếu loan.ai" }, () => {
  const bytes = new Uint8Array(readFileSync(FX("loan.ai")));
  for (let i = 0; i < 3; i++) { const cap = capture(mupdf, bytes); assert.ok(cap.shapes.length > 0); if (global.gc) global.gc(); }
});

test("Rãnh dây nguồn LED từ DXF mẫu", { skip: !has("../mau/ranh-nguon-led.dxf") && "thiếu tests/mau/ranh-nguon-led.dxf" }, async (t) => {
  const { ranhFromDxf } = await import("../site/app/dxfin.js");
  const R = await import("../site/app/rules.js");
  const m = ranhFromDxf(readFileSync(FX("../mau/ranh-nguon-led.dxf"), "utf8"), "Rãnh chuẩn");
  await t.test("đọc đúng chữ U 72×138 + khe 40×6, giữa đế mẫu", () => {
    assert.equal(m.rings.length, 2); assert.equal(m.w, 72); assert.equal(m.h, 138);
    assert.deepEqual(m.rings, R.DEFAULT_RANH[0].rings);
  });
  if (!has("chinh.ai")) return;
  await t.test("đế LED đơn Chinh khoét rãnh giữa biển, không chạm lỗ vít", async () => {
    const { A, out } = await run(FX("chinh.ai"), "led", "CHINH", { S: { ...R.DEFAULT_SET, ranhMau: R.DEFAULT_RANH[0] } });
    assert.ok(out.phieu.some((l) => l === "Đế LED khoét Rãnh chuẩn (72×138mm) đặt giữa biển"), out.phieu.join("\n"));
    const de = out.sheets.find((s) => s.mat === "Mica trắng sữa 2mm");
    const g = de.placed[0], aRanh = 72 * 138 - 62 * 133 + 40 * 6;
    const aDe = G.area(G.diff(A.plate, [])) - 4 * Math.PI * 25;
    assert.ok(Math.abs(G.area(g) - (aDe - aRanh)) < 5, `${G.area(g)} vs ${aDe - aRanh}`);
  });
});
