// Sao lưu cài đặt của máy (khe dao, kho màu, mẫu rãnh, QR, biển vẫy) theo tài khoản: antam/boctach/caidat/{khoá}.
// Trình duyệt giữ cài đặt theo tên miền, nên khi app đổi địa chỉ thì máy tự lấy lại từ đây.
export const KHOA = ["bt_set", "bt_kho", "bt_ranh", "bt_ranhChon", "bt_qr", "bt_vay"];
export const CU = "kenhoang68.github.io"; // địa chỉ cũ: chỉ đẩy lên, không lấy về
export const gom = (store) => { const o = {}; for (const k of KHOA) { const v = store.get(k, null); if (v !== null) o[k] = v; } return o; };
// khác cài đặt gốc thì mới đáng lưu (máy chưa chỉnh gì không được đè bản đã chỉnh của máy khác)
export function daChinh(o, goc) {
  for (const k of KHOA) { if (!(k in o)) continue; const g = goc[k];
    if (o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) { for (const f in o[k]) if (JSON.stringify(o[k][f]) !== JSON.stringify((g || {})[f])) return true; }
    else if (JSON.stringify(o[k]) !== JSON.stringify(g)) return true; }
  return false;
}
// trả về cài đặt cần áp vào máy này, hoặc null
export async function dongBo(AU, store, khoa, goc, host = location.hostname) {
  const o = gom(store), s = JSON.stringify(o), duong = "antam/boctach/caidat/" + khoa;
  if (host !== CU && !store.get("bt_cdV1", false)) {
    const v = await AU.fbGet(duong); store.set("bt_cdV1", true);
    if (v && v.v && !daChinh(o, goc)) { const c = JSON.parse(v.v), r = {}; for (const k of KHOA) if (k in c) { r[k] = c[k]; store.set(k, c[k]); } store.set("bt_cdLuu", JSON.stringify(gom(store))); return r; }
  }
  if (s !== store.get("bt_cdLuu", "") && daChinh(o, goc)) { await AU.fbPut(duong, { v: s, at: new Date().toISOString() }); store.set("bt_cdLuu", s); }
  return null;
}
