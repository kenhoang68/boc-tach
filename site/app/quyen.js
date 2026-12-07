// Nhân sự & phân quyền app Bóc tách.
// Tài khoản lấy NGUYÊN từ app Quản lý: email + mật khẩu (antam/db/accounts) hoặc tên + mã PIN (antam/db/employees).
// App Bóc tách chỉ lưu thêm vai trò riêng ở nhánh antam/boctach/quyen/{khoá} — không sửa dữ liệu của app Quản lý.
export const VAI_TRO = [
  ["admin", "Admin", "Xem và làm tất cả, phân quyền nhân sự"],
  ["boctach", "Bóc tách", "Bóc tách file, chuyển đơn sang chờ xưởng"],
  ["xuong", "Xưởng (đứng máy)", "Chỉ thấy đơn chờ cắt, tích file đã cắt"],
  ["khong", "Không dùng", "Không vào được app Bóc tách"],
];
export const XEM_TK = [["minh", "Của mình"], ["tatca", "Tất cả"]];
export const VT_MAC_DINH = "boctach"; // người chưa được phân quyền: làm như trước giờ (bóc tách)

const ds = (v) => (Array.isArray(v) ? v : Object.values(v || {})).filter(Boolean);
const em = (s) => String(s || "").trim().toLowerCase();
export const khoa = (s) => String(s).replace(/[.#$[\]/]/g, "_");

// gộp nhân viên (PIN) + tài khoản (email) thành 1 danh sách nhân sự; tài khoản gắn nhân viên (empId) thì chung 1 người
export function gopNhanSu(accounts, employees, quyen = {}) {
  const acs = ds(accounts), out = [], daCo = new Set();
  for (const e of ds(employees)) {
    if (e.active === false || !e.name) continue;
    const id = String(e.id || e.name), ac = acs.find((a) => a.empId && String(a.empId) === id);
    if (ac) daCo.add(em(ac.email));
    out.push({ key: khoa("nv:" + id), empId: id, ten: e.name, email: ac ? em(ac.email) : "", pin: !!e.pin, bp: e.dept || e.pos || "", qlAdmin: !!ac && ac.role === "admin" });
  }
  for (const a of acs) {
    const m = em(a.email); if (!m || daCo.has(m)) continue; daCo.add(m);
    out.push({ key: khoa("tk:" + m), empId: "", ten: a.name || m.split("@")[0], email: m, pin: false, bp: "", qlAdmin: a.role === "admin" });
  }
  for (const n of out) { const q = quyen[n.key] || {}; n.vt = q.vt || (n.qlAdmin ? "admin" : VT_MAC_DINH); n.tk = q.tk || (n.vt === "admin" ? "tatca" : "minh"); n.ganTay = !!q.vt; }
  return out.sort((a, b) => (a.vt === "khong") - (b.vt === "khong") || a.ten.localeCompare(b.ten, "vi"));
}

// người đang đăng nhập là ai trong danh sách: PIN → id nhân viên; email → tài khoản (gắn nhân viên thì theo nhân viên)
export function timToi(who, nhanSu) {
  if (!who) return null;
  if (who.email) { const m = em(who.email); return nhanSu.find((n) => n.email === m) || null; }
  return nhanSu.find((n) => n.empId && n.empId === String(who.id)) || null;
}

export async function tai(AU) {
  const [ac, nv, q] = await Promise.all([AU.fbGet("antam/db/accounts").catch(() => null), AU.fbGet("antam/db/employees").catch(() => null), AU.fbGet("antam/boctach/quyen").catch(() => null)]);
  return gopNhanSu(ac, nv, q || {});
}
export const luu = (AU, key, v) => AU.fbPatch("antam/boctach/quyen/" + key, { ...v, at: new Date().toISOString(), by: (AU.worker() || {}).name || "" });

// Admin gốc (giống ADMIN_EMAILS của app Quản lý): luôn là Admin. Chỉ lưu mã băm SHA-256 của email, không để lộ email trong code.
const CHU = ["222d0f6b40f9cd4aced9bc372ae76fe8a775769a017137a8d5c7081c8a9f6c85"];
export async function laChu(email) {
  const m = em(email); if (!m || !globalThis.crypto?.subtle) return false;
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return CHU.includes(h);
}
