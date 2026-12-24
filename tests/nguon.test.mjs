// Bộ ốp nguồn đèn LED: gợi ý theo khổ biển, vị trí né vùng cần sáng, chi tiết cắt + layer UON trong DXF.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as N from "../site/app/nguon.js";
import * as R from "../site/app/rules.js";
import { run } from "./run.mjs";

const FX = (n) => fileURLToPath(new URL("./fixtures/" + n, import.meta.url));
const near = (a, b, d = 0.02) => Math.abs(a - b) <= d;
const hcn = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const bien = (w, h, can = []) => N.matBang([hcn(0, 0, w, h)], can.map((c) => [hcn(...c)]), [[10, 10], [w - 10, 10], [10, h - 10], [w - 10, h - 10]].map(([x, y]) => ({ x, y, d: 10 })), [0, 0, w, h]);

test("gợi ý bộ nguồn theo khổ biển (cm)", () => {
  for (const [w, h, k] of [[370, 248, "24w"], [400, 300, "24w"], [248, 370, "24w"], [450, 300, "60-100w"], [600, 390, "60-100w"], [700, 400, "200w"], [890, 500, "200w"], [900, 400, "400w"], [1100, 400, "400w"], [1101, 400, "2nguon"], [1500, 600, "2nguon"]]) assert.equal(N.goiY(w, h).bo, k, `${w}×${h}`);
  assert.equal(N.goiY(1200, 300).ngoai, true); assert.ok(!N.goiY(500, 350).ngoai);
});

test("số đo từng bộ đúng bản vẽ xưởng", () => {
  const dung = { "24w": [100, 169.8, 72, 133, 27, 40], "60-100w": [170, 178, 140, 115, 35, 80], "200w": [270, 202.4, 210, 115, 35, 80], "400w": [280, 208.2, 250, 115, 35, 80], "2nguon": [280, 298.5, 250, 200, 35, 80] };
  for (const [k, [w, h, ng, doc, cao, kw]] of Object.entries(dung)) {
    const c = N.chiTiet(k); assert.deepEqual([c.op.w, c.op.h, c.thanh[0].dai, c.thanh[1].dai, c.cao, c.khe[2]], [w, h, ng, doc, cao, kw], k);
    assert.deepEqual(c.thanh.map((t) => t.sl), [1, 2]); assert.equal(c.op.uon - c.op.y0, c.cao, "mép uốn = chiều cao thanh"); assert.equal(c.op.lo.length, 2);
  }
  const c = N.chiTiet("24w", 40); assert.equal(c.op.uon - c.op.y0, 40); assert.equal(c.op.h, 182.8);
});

test("vị trí: giữa phía trên, trong đế, né vùng cần sáng và lỗ vít", () => {
  const n = N.chot(bien(370, 248)); assert.equal(n.k, "24w"); assert.ok(n.xet.ok); assert.equal(n.canh.length, 0);
  let f = N.khung(n.k, n.x, n.y); assert.ok(near((f[0] + f[2]) / 2, 185, 2), "giữa ngang"); assert.ok(f[1] >= 0 && f[1] < 3); assert.ok((f[1] + f[3]) / 2 <= 124.01, "nửa trên");
  const m = N.chot(bien(370, 248, [[120, 0, 260, 160]])); f = N.khung(m.k, m.x, m.y); // giữa có hình lớn → dời hẳn sang bên
  assert.ok(m.xet.ok && m.xet.che < 0.03 * m.xet.dt, `che ${m.xet.che}`); assert.ok(f[2] <= 124 || f[0] >= 256, f.join());
  const h = N.hutVe(bien(370, 248), "24w", -60, -60); assert.ok(N.xet(bien(370, 248), "24w", h.x, h.y).ok, "kéo ra ngoài thì hút về chỗ hợp lệ");
  const x = N.chot(bien(370, 248), { bo: "2nguon" }); assert.ok(x.canh.some((t) => /không nằm gọn/.test(t))); assert.ok(x.canh.some((t) => /anh Ken xác nhận/.test(t)));
});

// đọc DXF: { lop: [tên layer], ltype: {layer: nét}, pl: [{lop, x0,y0,x1,y1,w,h,n}], line: [{lop, lt, a, b}] }
function docDxf(t) {
  const L = t.split("\r\n"), P = []; for (let i = 0; i + 1 < L.length; i += 2) P.push([L[i].trim(), L[i + 1]]);
  const o = { ltype: {}, pl: [], line: [] }; let e = null, cur = null;
  for (const [c, v] of P) {
    if (c === "0") { e = { t: v }; if (v === "POLYLINE") o.pl.push((cur = { pts: [] })); else if (v === "VERTEX") cur.pts.push((e.p = [0, 0])); else if (v === "LINE") o.line.push((e.l = { a: [0, 0], b: [0, 0] })); continue; }
    if (e.t === "LAYER") { if (c === "2") e.n = v; if (c === "6") o.ltype[e.n] = v; }
    else if (e.t === "POLYLINE" && c === "8") cur.lop = v;
    else if (e.t === "VERTEX") { if (c === "10") e.p[0] = +v; if (c === "20") e.p[1] = +v; }
    else if (e.t === "LINE") { if (c === "8") e.l.lop = v; if (c === "6") e.l.lt = v; if (c === "10") e.l.a[0] = +v; if (c === "20") e.l.a[1] = +v; if (c === "11") e.l.b[0] = +v; if (c === "21") e.l.b[1] = +v; }
  }
  for (const p of o.pl) { const x = p.pts.map((q) => q[0]), y = p.pts.map((q) => q[1]); Object.assign(p, { x0: Math.min(...x), y0: Math.min(...y), x1: Math.max(...x), y1: Math.max(...y) }); p.w = p.x1 - p.x0; p.h = p.y1 - p.y0; }
  return o;
}
const co = (p, a, b) => (near(p.w, a) && near(p.h, b)) || (near(p.w, b) && near(p.h, a));

let goc = null; const chiSoNha = (A) => { for (const e of A.els) if (!e.isNumber) e.nhom = "bo"; }; // chỉ giữ số nhà cho nhanh; đế + bộ ốp vẫn là biển thật
for (const k of N.KEYS) test(`xuất DXF biển LED thật · bộ ${k}`, { skip: !existsSync(FX("chinh.ai")) && "thiếu chinh.ai" }, async () => {
  goc = goc || (await run(FX("chinh.ai"), "led", "NG0", { S: { ...R.DEFAULT_SET, ranhMau: null }, assign: chiSoNha })).A; // đọc file 1 lần, xuất lại với từng bộ
  goc.nguon = { bo: k }; const A = goc, out = await R.build(A, "led", R.DEFAULT_KHO, R.DEFAULT_SET, "NG");
  const c = N.chiTiet(k), f = (m) => docDxf(out.zipFiles.find(([n]) => n === `01_LASER_MICA/NG_${m}.dxf`)[1]);
  const d2 = f("Mica-trắng-sữa-2mm"), d5 = f("Mica-trắng-sữa-5mm");
  // thanh ốp: đúng 1 ngang + 2 dọc
  assert.equal(d5.pl.length, 3); assert.equal(d5.pl.filter((p) => co(p, c.thanh[0].dai, c.cao)).length, 1); assert.equal(d5.pl.filter((p) => co(p, c.thanh[1].dai, c.cao)).length, 2);
  // tấm ốp + 2 lỗ Ø2 nằm trong tấm ốp
  const op = d2.pl.filter((p) => co(p, c.op.w, c.op.h)); assert.equal(op.length, 1);
  const lo = d2.pl.filter((p) => near(p.w, 2) && near(p.h, 2)); assert.equal(lo.length, 2);
  for (const l of lo) assert.ok(l.x0 > op[0].x0 && l.x1 < op[0].x1 && l.y0 > op[0].y0 && l.y1 < op[0].y1, "lỗ Ø2 trên tấm ốp");
  // đường uốn: layer UON nét đứt, song song mép, cách mép đúng chiều cao thanh, phía xa lỗ
  assert.equal(d2.ltype.UON, "DASHED"); assert.equal(d2.line.length, 1); const u = d2.line[0]; assert.equal(u.lop, "UON"); assert.equal(u.lt, "DASHED");
  assert.ok(near(Math.hypot(u.a[0] - u.b[0], u.a[1] - u.b[1]), c.op.w));
  const ngang = near(u.a[1], u.b[1]), v = ngang ? u.a[1] : u.a[0], m0 = ngang ? op[0].y0 : op[0].x0, m1 = ngang ? op[0].y1 : op[0].x1, vl = ngang ? (lo[0].y0 + lo[0].y1) / 2 : (lo[0].x0 + lo[0].x1) / 2;
  assert.ok(near(Math.min(v - m0, m1 - v), c.cao), `mép uốn ${v - m0} / ${m1 - v}`); assert.ok(near(Math.abs(vl - v), c.op.lo[0][1], 0.05), "lỗ cách đường uốn đúng bản vẽ");
  // khe luồn dây + rãnh chữ U rộng 5mm trên đế, đúng vị trí tương đối
  const khe = d2.pl.filter((p) => co(p, c.khe[2], 6)); assert.equal(khe.length, 1);
  const [Uw, Uh] = N.BO[k].U;
  if (k !== "2nguon") { // bộ 2 nguồn to hơn biển thử này nên rãnh bị mép đế cắt, đã có cảnh báo
    const u = d2.pl.filter((p) => co(p, Uw, Uh) && p.pts.length === 8); assert.equal(u.length, 1, "1 rãnh chữ U");
    const dt = Math.abs(u[0].pts.reduce((t, p, i) => { const q = u[0].pts[(i + 1) % 8]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2); assert.ok(near(dt, 5 * Uw + 2 * 5 * (Uh - 5), 1), `rộng 5mm: ${dt}`);
    assert.ok(khe[0].x0 > u[0].x0 && khe[0].x1 < u[0].x1 && khe[0].y0 > u[0].y0 && khe[0].y1 < u[0].y1, "khe dây nằm trong lòng chữ U");
  }
  assert.ok(!d5.pl.some((p) => co(p, Uw, Uh)));
  assert.ok(d2.pl.every((p) => p.lop === "CAT"));
  const t = out.phieu.join("\n"); assert.match(t, /Bộ ốp nguồn LED/); assert.match(t, /tâm khe luồn dây .* mép trái đế .* mép trên đế/); assert.match(t, new RegExp(`Mép uốn tấm ốp cao ${c.cao}mm`));
  assert.equal(/anh Ken xác nhận/.test(t), k === "2nguon");
  if (k === "24w") assert.ok(out.bien[0].nguon.xet.ok);
});

test("biển khác LED không có bộ ốp nguồn; đổi vật liệu lớp tự sinh", { skip: !existsSync(FX("loan.ai")) && "thiếu loan.ai" }, async () => {
  const bo = (A) => { for (const e of A.els) if (e.multi) e.nhom = "bo"; };
  const { out } = await run(FX("loan.ai"), "trung_inox", "I", { assign: bo, S: { ...R.DEFAULT_SET, matLop: { lot: "Mica cháo 3mm" } } });
  assert.ok(!out.sheets.some((s) => s.mat === N.MAT_THANH || s.gom.some((m) => /NGUON/.test(m)))); assert.ok(!out.zipFiles.some(([n, d]) => n.endsWith(".dxf") && d.includes("UON")));
  assert.deepEqual(out.sheets.find((s) => s.gom.includes("L2-LOT")).mat, "Mica cháo 3mm");
});
