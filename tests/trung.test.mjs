// Xếp trùng cạnh: ép phôi cạnh thẳng sát nhau, DXF chỉ cắt 1 lần đoạn trùng.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as G from "../site/app/geom.js";
import { xep } from "../site/app/xep.js";
import { epSat, catChung } from "../site/app/trung.js";
import * as O from "../site/app/out.js";
G.setClipper(createRequire(import.meta.url)("clipper-lib"));

const daiCat = (r) => { let L = 0; const d = (a, b) => Math.hypot(a.X - b.X, a.Y - b.Y) / G.SC;
  for (const k of r.kin) for (let i = 0; i < k.p.length; i++) L += d(k.p[i], k.p[(i + 1) % k.p.length]);
  for (const m of r.mo) for (let i = 0; i + 1 < m.pts.length; i++) L += d(m.pts[i], m.pts[i + 1]); return L; };

test("6 tấm chữ nhật: ép trùng cạnh, bớt đường cắt, không chồng nhau", async () => {
  const units = Array.from({ length: 6 }, () => G.rect(0, 0, 100, 60));
  const pl = await xep(units, { gap: 1, width: 600, res: 0.8 });
  const ep = epSat(pl, { maxSnap: 1 + 0.8 * 3 + 1 });
  for (let i = 0; i < ep.length; i++) for (let j = i + 1; j < ep.length; j++) assert.ok(G.area(G.inter(ep[i], ep[j])) < 0.05, `chồng ${i}-${j}`);
  const b = G.bounds([].concat(...ep));
  assert.ok(near(b[2] * b[3], 6 * 6000, 1), `khổ ${b[2]}×${b[3]}`);
  const r = catChung([].concat(...ep).map((p) => ({ p, lop: "CAT" })));
  const truoc = 6 * 320, sau = daiCat(r);
  assert.ok(r.chung >= 5, `số đoạn chung ${r.chung}`);
  assert.ok(near(truoc - sau, r.bot, 0.5), `${truoc} - ${sau} vs bot ${r.bot}`);
  assert.ok(sau < truoc * 0.75, `cắt ${sau}mm / ${truoc}mm`);
  const s = O.dxf([].concat(...ep), true); assert.ok(s.includes("POLYLINE") && s.endsWith("EOF\r\n"));
});

test("chữ cong không bị ép dính: giữ khe", () => {
  const tron = G.circle(50, 50, 40), vuong = G.rect(92, 10, 152, 90);
  const ep = epSat([tron, vuong], { maxSnap: 4 });
  const b0 = G.bounds(ep[0]), b1 = G.bounds(ep[1]);
  assert.ok(b1[0] - b0[2] >= 0.3 - 1e-6, `khe ${b1[0] - b0[2]}`);
});

test("vuông nằm trong lòng khung rỗng: ép sát mép trong khung", () => {
  const khung = G.diff(G.rect(0, 0, 200, 200), G.rect(20, 20, 180, 180)), o = G.rect(22, 22.5, 82, 90);
  const ep = epSat([khung, o], { maxSnap: 3 });
  assert.ok(near(G.bounds(ep[1])[0], 20, 0.01) && near(G.bounds(ep[1])[1], 20, 0.01), `${G.bounds(ep[1])}`);
  const r = catChung([].concat(...ep).map((p) => ({ p, lop: "CAT" })));
  assert.equal(r.chung, 2); assert.ok(near(r.bot, 127.5, 0.1), `bớt ${r.bot}`);
});
const near = (a, b, t) => Math.abs(a - b) <= t;
