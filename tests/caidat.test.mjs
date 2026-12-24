// Đổi tên miền: cài đặt máy cũ đẩy lên, máy ở địa chỉ mới lấy về; không đè nhầm.
import test from "node:test";
import assert from "node:assert/strict";
import { dongBo, CU } from "../site/app/caidat.js";
const goc = { bt_set: { gapCNC: 2, sheetW: 600 }, bt_kho: [{ ten: "Mica đen" }], bt_ranhChon: -2 };
const may = (o) => { const m = new Map(Object.entries(o)); return { get: (k, d) => (m.has(k) ? structuredClone(m.get(k)) : d), set: (k, v) => m.set(k, structuredClone(v)) }; };
const mayChu = () => { const db = {}; let ghi = 0; return { db, get ghi() { return ghi; }, fbGet: async (p) => db[p] || null, fbPut: async (p, v) => { ghi++; db[p] = v; } }; };
test("chuyển cài đặt từ địa chỉ cũ sang địa chỉ mới", async () => {
  const AU = mayChu(), cu = may({ bt_set: { gapCNC: 2, sheetW: 1220 }, bt_kho: [{ ten: "Mica đen" }, { ten: "Mica hồng" }] });
  assert.equal(await dongBo(AU, cu, "a", goc, CU), null); assert.equal(AU.ghi, 1);
  await dongBo(AU, cu, "a", goc, CU); assert.equal(AU.ghi, 1, "không đổi thì không ghi lại");
  await dongBo(AU, may({ bt_set: { gapCNC: 2 } }), "a", goc, CU); assert.equal(AU.ghi, 1, "máy chưa chỉnh gì không đè");
  const moi = may({ bt_set: { gapCNC: 2, sheetW: 600 }, bt_ranhChon: -2 }), c = await dongBo(AU, moi, "a", goc, "boctach.antamdecor.com");
  assert.equal(c.bt_set.sheetW, 1220); assert.equal(moi.get("bt_kho").length, 2);
  assert.equal(await dongBo(AU, moi, "a", goc, "boctach.antamdecor.com"), null); assert.equal(AU.ghi, 1);
  moi.set("bt_set", { gapCNC: 2, sheetW: 900 }); await dongBo(AU, moi, "a", goc, "boctach.antamdecor.com"); assert.match(AU.db["antam/boctach/caidat/a"].v, /900/);
  const rieng = may({ bt_set: { gapCNC: 3 } }); assert.equal(await dongBo(AU, rieng, "a", goc, "boctach.antamdecor.com"), null); assert.equal(rieng.get("bt_set").gapCNC, 3, "máy đã chỉnh riêng thì giữ");
});
