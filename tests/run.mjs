// Chạy bộ máy trên Node: node tests/run.mjs <file.ai> <re|trung_alu|trung_inox|led> <MA_DON> [outDir]
// Trả về đối tượng kết quả khi import (dùng cho test), ghi .zip khi chạy trực tiếp.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as mupdf from "mupdf";
import * as G from "../site/app/geom.js";
import { capture, sampleShadeColors } from "../site/app/capture.js";
import * as R from "../site/app/rules.js";

const require = createRequire(import.meta.url);
const ClipperLib = require("clipper-lib");
const JSZip = require("jszip");
G.setClipper(ClipperLib);

export async function run(file, loai, ma = "TEST", { assign = null, nenMat = null, S = R.DEFAULT_SET, kho = R.DEFAULT_KHO, onProg } = {}) {
  const t0 = Date.now();
  const cap = capture(mupdf, new Uint8Array(readFileSync(file)));
  const res = R.analyzeFull(cap, S, (box) => sampleShadeColors(mupdf, cap.page, cap.shapes, box, cap.pages));
  const A = res.A;
  R.defaults(A, loai, kho, S);
  if (assign) assign(A);
  if (nenMat) A.nenMat = nenMat;
  const tA = Date.now() - t0;
  const out = await R.build(A, loai, kho, S, ma, onProg || (async () => {}));
  const tB = Date.now() - t0 - tA;
  return { A, out, cap, tA, tB };
}

export async function zipOf(out, ma) {
  const zip = new JSZip(); const root = zip.folder(ma);
  for (const [n, d] of out.zipFiles) root.file(n, d);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, loai = "trung_inox", ma = "TEST", outDir = join(dirname(fileURLToPath(import.meta.url)), "out")] = process.argv.slice(2);
  const { A, out, tA, tB } = await run(file, loai, ma);
  mkdirSync(outDir, { recursive: true });
  const p = join(outDir, `${ma}.zip`);
  writeFileSync(p, await zipOf(out, ma));
  console.log(out.phieu.join("\n"));
  console.log(`\n${A.els.length} chi tiết · phân tích ${tA} ms · xuất ${tB} ms → ${p}`);
}
