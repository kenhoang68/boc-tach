// Đăng nhập máy + thợ chọn tên/PIN, chép cách làm của app Cầu dắt xe (Firebase REST, không cần SDK).
// Dùng CHUNG khoá localStorage "cauxe_auth" / "cauxe_who" với app cầu xe: cùng tên miền (trang cauxe.html)
// nên máy đã kết nối ở app cầu xe thì vào bóc tách biển không phải đăng nhập lại (và ngược lại).
// Không ghi mật khẩu vào mã: máy chưa có phiên thì quản lý nhập tài khoản Firebase 1 lần.
export const FB_KEY = "AIzaSyARi7-qaOXfgwVKs-8qD_HKQXyWYkYry8E";
export const FB_DB = "https://antamdecor-48b58-default-rtdb.asia-southeast1.firebasedatabase.app";

const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let auth = lsGet("cauxe_auth") || null; // {idToken, refreshToken, exp, email}
let who = lsGet("cauxe_who") || null;   // {id, name}
let employees = [];

async function fbPost(url, body, form) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json" }, body: form ? body : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const m = (j.error && (j.error.message || j.error)) || r.statusText; throw new Error({ INVALID_PASSWORD: "Sai mật khẩu", EMAIL_NOT_FOUND: "Không có tài khoản này", INVALID_LOGIN_CREDENTIALS: "Sai email hoặc mật khẩu", USER_DISABLED: "Tài khoản bị khoá" }[m] || m); }
  return j;
}
export async function login(email, pass) {
  const j = await fbPost(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FB_KEY}`, { email, password: pass, returnSecureToken: true });
  auth = { idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + (+j.expiresIn - 60) * 1000, email }; lsSet("cauxe_auth", auth); return auth;
}
export async function token() {
  auth = lsGet("cauxe_auth") || auth; // app cầu xe ở tab khác có thể đã làm mới phiên
  if (!auth) return null;
  if (Date.now() >= auth.exp) {
    try {
      const j = await fbPost(`https://securetoken.googleapis.com/v1/token?key=${FB_KEY}`, `grant_type=refresh_token&refresh_token=${encodeURIComponent(auth.refreshToken)}`, true);
      auth = { ...auth, idToken: j.id_token, refreshToken: j.refresh_token, exp: Date.now() + (+j.expires_in - 60) * 1000 }; lsSet("cauxe_auth", auth);
    } catch { auth = null; lsSet("cauxe_auth", null); return null; }
  }
  return auth.idToken;
}
export const connected = () => !!auth;
export const worker = () => who;
// path tính từ gốc "antam/..." trên Realtime Database
export async function fbGet(path, qs = "") { const t = await token(); if (!t) throw new Error("Máy chưa kết nối"); const r = await fetch(`${FB_DB}/${path}.json?auth=${t}${qs ? "&" + qs : ""}`); if (!r.ok) throw new Error("Firebase từ chối đọc (" + r.status + ")"); return r.json(); }
export async function fbPut(path, data) { const t = await token(); if (!t) throw new Error("Máy chưa kết nối"); const r = await fetch(`${FB_DB}/${path}.json?auth=${t}`, { method: "PUT", body: JSON.stringify(data) }); if (!r.ok) throw new Error("Firebase từ chối ghi (" + r.status + ") – kiểm tra Rules nhánh antam"); }
export async function fbPatch(path, data) { const t = await token(); if (!t) throw new Error("Máy chưa kết nối"); const r = await fetch(`${FB_DB}/${path}.json?auth=${t}`, { method: "PATCH", body: JSON.stringify(data) }); if (!r.ok) throw new Error("Firebase từ chối ghi (" + r.status + ")"); }
export async function fbDel(path) { const t = await token(); if (!t) throw new Error("Máy chưa kết nối"); const r = await fetch(`${FB_DB}/${path}.json?auth=${t}`, { method: "DELETE" }); if (!r.ok) throw new Error("Firebase từ chối xoá (" + r.status + ")"); }

// ---------- kho file Firebase Storage (file thiết kế sale gán vào đơn) ----------
// Project chính (antamdecor-48b58) ở gói Spark, không có Storage → để chung kho ảnh vật tư của app Quản lý
// (project antam-chatbot, gói Blaze), vào bằng đăng nhập Ẩn danh như app Quản lý. Thư mục boctach/.
export const FB_BUCKET = "antam-chatbot.firebasestorage.app";
const ST_KEY = "AIzaSyBFqGDuVxKTvU27oS9dHvcNiWEILRiuIxI"; // khoá web công khai của project antam-chatbot (giống trong app Quản lý)
const stUrl = (path) => `https://firebasestorage.googleapis.com/v0/b/${FB_BUCKET}/o/${encodeURIComponent(path)}`;
let stTok = null;
async function stToken() {
  if (stTok && stTok.het > Date.now() + 60000) return stTok.id;
  let rt = null; try { rt = localStorage.getItem("bt_st_rt"); } catch (e) {}
  let r, j;
  if (rt) {
    r = await fetch("https://securetoken.googleapis.com/v1/token?key=" + ST_KEY, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(rt) });
    if (r.ok) { j = await r.json(); stTok = { id: j.id_token, het: Date.now() + (+j.expires_in || 3600) * 1000 }; return stTok.id; }
  }
  r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + ST_KEY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }) });
  if (!r.ok) throw new Error("Không vào được kho file (" + r.status + ")");
  j = await r.json(); try { localStorage.setItem("bt_st_rt", j.refreshToken); } catch (e) {}
  stTok = { id: j.idToken, het: Date.now() + (+j.expiresIn || 3600) * 1000 }; return stTok.id;
}
async function stAuth() { return { Authorization: "Firebase " + (await stToken()) }; }
export async function stPut(path, blob, type = "application/octet-stream") {
  const r = await fetch(`https://firebasestorage.googleapis.com/v0/b/${FB_BUCKET}/o?uploadType=media&name=${encodeURIComponent(path)}`, { method: "POST", headers: { ...(await stAuth()), "Content-Type": type }, body: blob });
  if (!r.ok) throw new Error("Kho file từ chối lưu (" + r.status + ")" + (r.status === 403 ? " – kiểm tra Rules của Storage (antam-chatbot) cho thư mục boctach/" : ""));
  return r.json();
}
export async function stGet(path) { const r = await fetch(stUrl(path) + "?alt=media", { headers: await stAuth() }); if (!r.ok) throw new Error("Không tải được file từ kho (" + r.status + ")"); return r.blob(); }
export async function stDel(path) { const r = await fetch(stUrl(path), { method: "DELETE", headers: await stAuth() }); if (!r.ok && r.status !== 404) throw new Error("Không xoá được file trong kho (" + r.status + ")"); }

// ---------- màn vào máy (gate) ----------
const CSS = `.gate{position:fixed;inset:0;background:var(--bg);display:flex;align-items:center;justify-content:center;z-index:60;padding:16px}
.gate .gc{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:24px;width:min(380px,100%);display:flex;flex-direction:column;gap:10px}
.gate h1{font-size:19px;margin:0;color:var(--gt);text-align:center;text-transform:uppercase}.gate .sub{color:var(--mut);font-size:13px;margin:0}
.gate select,.gate input{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:9px;background:var(--soft);font-size:15px;min-height:44px}
.gate input.pin{font-size:22px;letter-spacing:.4em;text-align:center}
.gate .mgr{border-top:1px dashed var(--line);padding-top:10px;display:flex;flex-direction:column;gap:6px}.gate .mgr a{color:var(--mut);font-size:12.5px}
.gate .cach{display:flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}.gate .cach button{flex:1;border:0;background:var(--card);padding:9px;font-weight:600;font-size:13.5px;color:var(--ink);cursor:pointer}.gate .cach button.on{background:var(--g);color:#fff}
.gate .err{color:var(--o);font-size:13px;min-height:1.2em}.gate [hidden],.gate[hidden]{display:none!important}`;
const HTML = `<div class="gate" id="gate" hidden><div class="gc">
  <img id="gLogo" alt="" width="64" height="64" style="border-radius:16px;align-self:center" hidden><h1 id="gTitle">An Tâm Decor</h1><div class="cach" role="tablist"><button id="gCEmail" role="tab">Email + mật khẩu</button><button id="gCPin" role="tab">Mã PIN</button></div><p class="sub" id="gSub">Chọn tên và nhập mã PIN để vào.</p>
  <div id="gPin"><select id="gWho" aria-label="Chọn thợ"><option value="">— đang tải danh sách thợ… —</option></select>
    <input type="password" id="gCode" class="pin" inputmode="numeric" autocomplete="off" placeholder="PIN" maxlength="8" aria-label="Mã PIN" style="margin-top:8px">
    <button class="btn" id="gGo" style="margin-top:8px;width:100%">Vào</button></div>
  <div id="gLogin" hidden><input type="email" id="gEmail" placeholder="email tài khoản Firebase" autocomplete="username" aria-label="Email">
    <input type="password" id="gPass" placeholder="mật khẩu" autocomplete="current-password" aria-label="Mật khẩu" style="margin-top:8px">
    <button class="btn" id="gConn" style="margin-top:8px;width:100%">Đăng nhập</button></div>
  <div class="err" id="gErr" role="alert"></div>
  <div class="mgr"><small class="sub" id="gNote"></small></div>
</div></div>`;

let onChange = () => {};
const $ = (id) => document.getElementById(id);
const err = (m) => { $("gErr").textContent = m || ""; };
let cach = lsGet("bt_cach") || "";   // cách đăng nhập đang chọn: "email" | "pin" (giống app Quản lý: có người dùng email, có người dùng PIN)
export const baoLoi = (m) => err(m);
function ui() {
  const on = !!auth, c = cach || (on ? "pin" : "email"), pin = c === "pin";
  $("gate").hidden = !!who && on;
  $("gCEmail").classList.toggle("on", !pin); $("gCPin").classList.toggle("on", pin);
  $("gPin").hidden = !pin || !on; $("gLogin").hidden = pin;
  $("gSub").textContent = !pin ? "Đăng nhập bằng email + mật khẩu của app Quản lý." : !on ? "Máy này chưa kết nối. Người có tài khoản email (quản lý) đăng nhập 1 lần ở tab Email, sau đó thợ vào bằng mã PIN." : employees.length ? "Chọn tên và nhập mã PIN (mã PIN trong hồ sơ nhân viên app Quản lý)." : "Đang tải danh sách thợ…";
  $("gNote").textContent = "Tài khoản, mật khẩu, mã PIN dùng chung với app Quản lý.";
  onChange({ connected: on, who });
}
async function loadEmployees() {
  try {
    const v = await fbGet("antam/db/employees"); const arr = Array.isArray(v) ? v : Object.values(v || {});
    employees = arr.filter((e) => e && e.name && e.pin && e.active !== false).map((e) => ({ id: String(e.id || e.name), name: e.name, pin: String(e.pin) }));
    $("gWho").innerHTML = '<option value="">— chọn thợ —</option>' + employees.map((e) => `<option value="${e.id}">${e.name.replace(/[<&]/g, "")}</option>`).join("");
    if (!employees.length) err("Chưa có thợ nào có PIN – quản lý đặt PIN trong hồ sơ nhân viên (app Quản lý Lương).");
  } catch (e) { err(e.message); }
  ui();
}
export function logoutWorker() { who = null; lsSet("cauxe_who", null); err(""); ui(); if (!employees.length && auth) loadEmployees(); }
export function disconnect() { auth = null; lsSet("cauxe_auth", null); logoutWorker(); }
export async function initGate({ title, logo, onState }) {
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  document.body.insertAdjacentHTML("beforeend", HTML);
  $("gTitle").textContent = title; if (logo) { $("gLogo").src = logo; $("gLogo").hidden = false; } onChange = onState || onChange;
  const chonCach = (c) => { cach = c; lsSet("bt_cach", c); err(""); ui(); (c === "pin" ? $("gWho") : $("gEmail")).focus(); };
  $("gCEmail").onclick = () => chonCach("email"); $("gCPin").onclick = () => chonCach("pin");
  $("gGo").onclick = () => {
    const e = employees.find((x) => x.id === $("gWho").value), pin = $("gCode").value.trim();
    if (!e) return err("Chưa chọn thợ."); if (pin !== e.pin) { $("gCode").value = ""; return err("Sai PIN."); }
    who = { id: e.id, name: e.name }; lsSet("cauxe_who", who); cach = "pin"; lsSet("bt_cach", "pin"); $("gCode").value = ""; err(""); ui();
  };
  $("gCode").addEventListener("keydown", (e) => { if (e.key === "Enter") $("gGo").click(); });
  $("gWho").addEventListener("change", () => $("gCode").focus());
  $("gConn").onclick = async () => {
    $("gConn").disabled = true; err("");
    try {
      const em = $("gEmail").value.trim(); await login(em, $("gPass").value); $("gPass").value = "";
      // đăng nhập bằng tài khoản email của app Quản lý → vào luôn với tên trong app Quản lý (không cần chọn thợ/PIN)
      let ten = em.split("@")[0];
      try { const v = await fbGet("antam/db/accounts"); const ac = (Array.isArray(v) ? v : Object.values(v || {})).find((a) => a && String(a.email || "").trim().toLowerCase() === em.toLowerCase()); if (ac && ac.name) ten = ac.name; } catch (e) {}
      who = { id: "tk:" + em.toLowerCase(), name: ten, email: em }; lsSet("cauxe_who", who); cach = "email"; lsSet("bt_cach", "email");
      await loadEmployees();
    }
    catch (e) { err("Kết nối lỗi: " + e.message); }
    $("gConn").disabled = false;
  };
  $("gPass").addEventListener("keydown", (e) => { if (e.key === "Enter") $("gConn").click(); });
  if (auth && !(await token())) auth = null;
  ui();
  if (auth) await loadEmployees();
}
