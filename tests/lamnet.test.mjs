// Làm nét logo mờ: bảng màu đúng, mép sắc, giữ chi tiết nhỏ; thay ảnh trong file PDF/AI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as mupdf from "mupdf";
import { lamNet, laLogo, lamNetPdf, aiPhongTo, thuNho } from "../site/app/lamnet.js";
import { capture } from "../site/app/capture.js";

const TIM = [255, 120, 100], NEN = [160, 130, 210], TRANG = [255, 255, 255];
function logoMo(w = 160, h = 100) { // nền tím, chữ nhật trắng, chấm cam nhỏ — rồi làm mờ + nhiễu như ảnh JPEG xấu
  const f = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = x > 20 && x < 70 && y > 20 && y < 80 ? TRANG : (x - 110) ** 2 + (y - 40) ** 2 < 36 ? TIM : NEN;
    f.set(c, (y * w + x) * 3);
  }
  const o = new Uint8ClampedArray(w * h * 4); let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 10;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let t = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = Math.min(h - 1, Math.max(0, y + dy)), xx = Math.min(w - 1, Math.max(0, x + dx)); t += f[(yy * w + xx) * 3 + c]; n++; }
    o[(y * w + x) * 4 + c] = t / n + rnd(); o[(y * w + x) * 4 + 3] = 255;
  }
  return o;
}
const gan = (p, q, t = 12) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) <= t;
const px = (r, x, y) => { const i = (y * r.w + x) * 4; return [r.rgba[i], r.rgba[i + 1], r.rgba[i + 2]]; };

test("logo mờ: nhận ra 3 màu, phóng to 4 lần, mép sắc, chấm nhỏ vẫn còn", () => {
  const src = logoMo(), t = laLogo(src, 160, 100);
  assert.ok(t.ok, `khớp ${t.khop}`); assert.equal(t.pal.length, 3);
  assert.ok(t.pal.some((c) => gan(c, TRANG, 3)), "trắng → trắng tinh");
  const r = lamNet(src, 160, 100, { S: 4 });
  assert.equal(r.w, 640); assert.equal(r.h, 400);
  assert.ok(gan(px(r, 110 * 4, 40 * 4), TIM, 30), `tâm chấm cam ${px(r, 440, 160)}`);
  assert.ok(gan(px(r, 45 * 4, 50 * 4), TRANG, 3) && gan(px(r, 140 * 4, 80 * 4), NEN, 30));
  // mép sắc: đi ngang qua mép trái chữ nhật (x≈20), số điểm màu lưng chừng ≤ 3 (ảnh gốc phóng thường ~20)
  let mid = 0; for (let x = 60; x < 110; x++) { const p = px(r, x, 200); if (!gan(p, TRANG, 30) && !gan(p, t.pal.find((c) => gan(c, NEN, 40)), 30)) mid++; }
  assert.ok(mid <= 3, `điểm lưng chừng ở mép: ${mid}`);
});

test("ảnh chụp nhiều màu chuyển: không coi là logo", () => {
  const w = 120, h = 80, o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.set([x * 2, y * 3, (x + y) % 256, 255], (y * w + x) * 4);
  assert.equal(laLogo(o, w, h).ok, false);
});

test("file PDF có logo mờ: thay bằng ảnh nét gấp 4, vị trí giữ nguyên", async () => {
  const w = 160, h = 100, src = logoMo(w, h);
  const doc = new mupdf.PDFDocument();
  const pm = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false), d = pm.getPixels();
  for (let i = 0; i < w * h; i++) { d[i * 3] = src[i * 4]; d[i * 3 + 1] = src[i * 4 + 1]; d[i * 3 + 2] = src[i * 4 + 2]; }
  const im = doc.addImage(new mupdf.Image(pm));
  const res = doc.newDictionary(), xo = doc.newDictionary(); xo.put("Im0", im); res.put("XObject", xo);
  const page = doc.addPage([0, 0, 300, 200], 0, res, "q 160 0 0 100 50 50 cm /Im0 Do Q");
  doc.insertPage(-1, page);
  const bytes = doc.saveToBuffer("").asUint8Array().slice();
  const cap = capture(mupdf, bytes);
  const r = await lamNetPdf(mupdf, cap.doc, cap.images);
  assert.equal(r.lam.length, 1, JSON.stringify(r.bo)); assert.equal(r.lam[0].S, 4);
  const cap2 = capture(mupdf, r.bytes);
  assert.equal(cap2.images.length, 1);
  assert.deepEqual(cap2.images[0].px, [640, 400]);
  for (let k = 0; k < 4; k++) assert.ok(Math.abs(cap2.images[0][k] - cap.images[0][k]) < 0.01, "khung ảnh giữ nguyên");
});

const FX = fileURLToPath(new URL("./fixtures/vay.ai", import.meta.url));
test("không có AI: ảnh chụp/hình nhiều màu để nguyên", { skip: !existsSync(FX) && "thiếu tests/fixtures/vay.ai" }, async () => {
  const cap = capture(mupdf, new Uint8Array(readFileSync(FX)));
  const r = await lamNetPdf(mupdf, cap.doc, cap.images);
  assert.equal(r.lam.length, 0, JSON.stringify(r.lam)); assert.ok(r.bo.length >= 1);
});

// AI thật (Real-ESRGAN anime) chạy bằng onnxruntime-web trên Node
const MODEL = fileURLToPath(new URL("../site/lib/ort/anime4x.onnx", import.meta.url));
async function aiNode() {
  const ort = await import("onnxruntime-web"); ort.env.wasm.numThreads = 1;
  const s = await ort.InferenceSession.create(readFileSync(MODEL), { executionProviders: ["wasm"] });
  return { chay: async (inp, w, h) => (await s.run({ input: new ort.Tensor("float32", inp, [1, 3, h, w]) })).output.data };
}
test("AI: hình nhiều màu chuyển (kiểu chibi) phóng 4 lần, chia ô không lộ đường nối", { skip: !existsSync(MODEL) && "thiếu mô hình" }, async () => {
  const ai = await aiNode(), w = 230, h = 90, o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.set([60 + x * 0.6, 90 + y, 200 - x * 0.3, 255], (y * w + x) * 4);
  let tick = 0;
  const r = await aiPhongTo(o, w, h, ai.chay, () => { tick++; });
  assert.equal(r.w, 920); assert.equal(r.h, 360); assert.equal(tick, 2); // 2 ô (ngang 192 + 38)
  for (let y = 0; y < r.h; y += 37) for (const x of [10, 400, 767, 768, 900]) {
    const i = (y * r.w + x) * 4, g = [60 + (x / 4) * 0.6, 90 + y / 4, 200 - (x / 4) * 0.3];
    assert.ok(Math.abs(r.rgba[i] - g[0]) + Math.abs(r.rgba[i + 1] - g[1]) + Math.abs(r.rgba[i + 2] - g[2]) < 25, `(${x},${y}) ${[...r.rgba.slice(i, i + 3)]} vs ${g}`);
  }
  const t = thuNho(r, w, h, 2); assert.equal(t.w, 460); assert.equal(t.h, 180);
});
test("có AI: hình nhiều màu trong file cũng được làm nét", { skip: (!process.env.AI_DAI && "chạy lâu ~2 phút: đặt AI_DAI=1") || ((!existsSync(FX) || !existsSync(MODEL)) && "thiếu file mẫu / mô hình") }, async () => {
  const cap = capture(mupdf, new Uint8Array(readFileSync(FX)));
  const r = await lamNetPdf(mupdf, cap.doc, cap.images, { ai: await aiNode() });
  assert.ok(r.lam.length >= 1 && r.lam.every((x) => x.cach === "ai" && x.S >= 2), JSON.stringify({ lam: r.lam, bo: r.bo }));
  const cap2 = capture(mupdf, r.bytes);
  assert.ok(cap2.images.every((b, i) => b.px[0] >= 2 * cap.images[i].px[0]));
});
