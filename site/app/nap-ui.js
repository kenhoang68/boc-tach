// Giao diện trang Nắp thăm trần. Phần tính nằm ở nap.js; đăng nhập dùng chung auth.js với trang Biển và Cầu dắt xe.
import * as AU from "./auth.js";
import { CAI_DAT, TAM, TEN_CANH, TEN_KIEU, CO_DINH, KE_NGOAI, so, docSo, tinh, goiFile, tinBao, zip } from "./nap.js";

const $ = (id) => document.getElementById(id), NHANH = "antam/nap";
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const toast = (m) => { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), 3500); };
const NHOM = { D: 3, R: 3, T: 4, L: 2, H: 1, LD: 3, LR: 3, tuong: 4, bo: 1 };
const TRONG = () => ({ khach: "", coThanh: true, mo: null, vit: "betong", xacNhan: false, o: Object.fromEntries(Object.entries(NHOM).map(([k, n]) => [k, Array(n).fill(k === "bo" ? "1" : "")])) });
let F = { ...TRONG(), ...(lsGet("nap_form") || {}) }, CD = { ...CAI_DAT, ...(lsGet("nap_caidat") || {}) }, KQ = null, I = null, ANH = [], TIN = lsGet("nap_tin") || [];
F.o = { ...TRONG().o, ...F.o };

// ---------- ô nhập ----------
for (const d of document.querySelectorAll("[data-g]")) {
  const g = d.dataset.g, ten = d.dataset.n.split(",");
  d.innerHTML = ten.map((t, k) => `<label class="c">${esc(t)}<input type="text" inputmode="decimal" autocomplete="off" id="i_${g}${k}" aria-label="${esc((t || "Số bộ nắp") + (g === "tuong" ? " cách tường" : ""))}"></label>`).join("");
  ten.forEach((_, k) => { const el = $(`i_${g}${k}`); el.value = F.o[g][k]; el.addEventListener("input", () => { F.o[g][k] = el.value; F.xacNhan = false; ve(); }); el.addEventListener("focus", () => veDo(g, k)); el.addEventListener("blur", () => veDo()); });
}
$("khach").value = F.khach; $("khach").addEventListener("input", () => { F.khach = $("khach").value; ve(); });
$("vit").value = F.vit; $("vit").addEventListener("change", () => { F.vit = $("vit").value; F.xacNhan = false; ve(); });
for (const b of $("segThanh").children) b.onclick = () => { F.coThanh = b.dataset.v === "1"; F.xacNhan = false; ve(); };
for (const b of $("segMo").children) b.onclick = () => { F.mo = +b.dataset.v; F.xacNhan = false; ve(); };
$("xacNhan").addEventListener("change", () => { F.xacNhan = $("xacNhan").checked; ve(); });
$("btnMoi").onclick = () => { if (F.khach || Object.entries(F.o).some(([k, a]) => k !== "bo" && a.some(Boolean))) { if (!confirm("Xoá số đo đang nhập để nhập ô khác?")) return; } F = TRONG(); ANH = []; for (const g in NHOM) F.o[g].forEach((v, k) => { $(`i_${g}${k}`).value = v; }); $("khach").value = ""; $("vit").value = F.vit; ve(); };

function docForm() {
  const sai = [], m = (g) => F.o[g].map((s, k) => { const v = docSo(s); if (v === null && String(s).trim()) sai.push([g, k]); return v; });
  const i = { coThanh: F.coThanh, D: m("D"), R: m("R"), T: m("T"), L: m("L"), H: m("H")[0], LD: m("LD"), LR: m("LR"), tuong: m("tuong"), bo: m("bo")[0], mo: F.mo, vit: F.vit, xacNhan: F.xacNhan };
  const dung = F.coThanh ? ["D", "R", "T", "L", "H"] : ["LD", "LR"];
  return { i, sai: sai.filter(([g]) => dung.includes(g) || g === "tuong" || g === "bo") };
}

// ---------- hình ----------
const tx = (x, y, s, o = {}) => `<text x="${x}" y="${y}" fill="${o.c || "var(--fg)"}" font-size="${o.z || 13}" text-anchor="${o.a || "middle"}"${o.r ? ` transform="rotate(${o.r} ${x} ${y})"` : ""}>${esc(s)}</text>`;
const mt = (x1, y1, x2, y2, c, d = 1.8) => { const a = Math.atan2(y2 - y1, x2 - x1), h = (x, y, g) => `M${x + 7 * Math.cos(a + g)} ${y + 7 * Math.sin(a + g)}L${x} ${y}L${x + 7 * Math.cos(a - g)} ${y + 7 * Math.sin(a - g)}`; return `<path d="M${x1} ${y1}L${x2} ${y2}${h(x1, y1, 0.5)}${h(x2, y2, Math.PI - 0.5)}" fill="none" stroke="${c}" stroke-width="${d}"/>`; };
const nhan = (x, y, s, c, dam) => { const w = s.length * 8 + 10; return `<rect x="${x - w / 2}" y="${y - 10}" width="${w}" height="20" rx="4" fill="${c}"${dam ? ' stroke="var(--fg)" stroke-width="2.5"' : ""}/>` + tx(x, y + 4.5, s, { c: "#fff", z: 12 }); };
const rc = (x, y, w, h, f, them = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" stroke="var(--fg)" stroke-width="1.2" ${them}/>`;
const svg = (w, h, s, t) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(t)}">${s}</svg>`;
const XD = "#1565c0", DO = "#c62828", CA = "#b34700", XL = "#106030", TI = "#6a3fa0";

function veDo(g = "", k = -1) { // hình nhìn từ trên, ô đang nhập thì nét đậm
  const on = (G, K) => g === G && k === K, d = (G, K) => (on(G, K) ? 4.5 : 1.8), x0 = 70, y0 = 46, W = 360, H = 260, t = 58;
  let s = rc(x0, y0, W, H, "var(--be)") + rc(x0 + t, y0 + t, W - 2 * t, H - 2 * t, "var(--panel)");
  if (F.coThanh) {
    [[y0 + 16, 0], [y0 + H / 2, 1], [y0 + H - 16, 2]].forEach(([y, i]) => { s += mt(x0, y, x0 + W, y, XD, d("D", i)) + nhan(x0 + 100, y, "D" + (i + 1), XD, on("D", i)); });
    [[x0 + 20, 0], [x0 + W / 2, 1], [x0 + W - 20, 2]].forEach(([x, i]) => { s += mt(x, y0, x, y0 + H, DO, d("R", i)) + nhan(x, y0 + 92, "R" + (i + 1), DO, on("R", i)); });
    const q = [[x0 + W * 0.72, y0, x0 + W * 0.72, y0 + t], [x0 + W - t, y0 + H * 0.7, x0 + W, y0 + H * 0.7], [x0 + W * 0.72, y0 + H - t, x0 + W * 0.72, y0 + H], [x0, y0 + H * 0.7, x0 + t, y0 + H * 0.7]];
    q.forEach(([a, b, c, e], i) => { s += mt(a, b, c, e, CA, d("T", i)) + nhan((a + c) / 2 + (i % 2 ? 0 : 22), (b + e) / 2 + (i % 2 ? -16 : 0), "T" + (i + 1), CA, on("T", i)); });
    s += mt(x0 + t, y0 + H - t - 18, x0 + W - t, y0 + H - t - 18, XL, d("L", 0)) + nhan(x0 + W * 0.36, y0 + H - t - 18, "L dài", XL, on("L", 0)) + mt(x0 + W * 0.4, y0 + t, x0 + W * 0.4, y0 + H - t, XL, d("L", 1)) + nhan(x0 + W * 0.4, y0 + 156, "L rộng", XL, on("L", 1));
  } else {
    [0, 1, 2].forEach((i) => { const y = y0 + t + 16 + i * (H - 2 * t - 32) / 2, x = x0 + t + 22 + i * (W - 2 * t - 44) / 2; s += mt(x0 + t, y, x0 + W - t, y, XD, d("LD", i)) + mt(x, y0 + t, x, y0 + H - t, DO, d("LR", i)) + nhan(x0 + t + 78, y, "L" + (i + 1), XD, on("LD", i)) + nhan(x, y0 + t + 45 + (i === 1 ? 52 : 0), "N" + (i + 1), DO, on("LR", i)); });
    s += tx(x0 + W / 2, y0 + 30, "nền phẳng quanh ô");
  }
  const vt = [[x0 + W / 2, 20, 0], [x0 + W + 34, y0 + H / 2, 90], [x0 + W / 2, y0 + H + 28, 0], [34, y0 + H / 2, -90]];
  vt.forEach(([x, y, r], i) => { const m = F.mo === i; s += tx(x, y, (m ? "nắp lật về đây: " : "") + "cạnh " + TEN_CANH[i], { r, c: on("tuong", i) || m ? "var(--accent)" : "var(--muted)", z: on("tuong", i) ? 15 : 12.5 }); });
  if (F.coThanh && g === "H") s += tx(x0 + W / 2, y0 + H / 2 + 34, "H: từ sàn lên mặt thành, phía ngoài", { c: TI, z: 13 });
  $("hDo").innerHTML = svg(500, 340, s, "Chỗ đo trên ô của khách, nhìn từ trên xuống");
}
function hinhCat(r) { // mặt cắt một cạnh, 1 mm = 2,6
  const k = 2.6, th = r.kieu === 4 ? 0 : r.t, X = (x) => 150 + x * k, Y = (y) => 190 + y * k, b = (x, y, w, h, f) => rc(X(x), Y(y), w * k, h * k, f), t2 = (x, y, w, h, f) => b(x, y, w, h, f) + b(x + 1.5, y + 1.5, w - 3, h - 3, "var(--panel)");
  const vD = (x, y) => b(x - 6, y - 5, 12, 5, "var(--fg)") + b(x - 2, y, 4, 34, "var(--fg)"), vN = (x, y) => b(x - 5, y - 6, 5, 12, "var(--fg)") + b(x, y - 2, 34, 4, "var(--fg)");
  const kh = r.kieu === 3 ? -1 : r.kieu === 4 ? 0 : r.cd.lui, W2 = Math.min(th || 0, 110);
  let s = r.kieu === 4 ? b(-56, 0, 56 + 20 + Math.max(r.cd.ra, 1), 32, "var(--be)") : b(0, 0, W2, r.kieu === 3 ? 84 : 48, "var(--be)");
  s += t2(kh, -40, 20, 40, "var(--kem)") + t2(kh - r.cd.khe, -60, 20, 20, "var(--ke)");
  const n = kh - r.cd.khe - 15; s += `<path d="M${X(105)} ${Y(-60.5)}H${X(n + 0.5)}V${Y(-36.5)}H${X(n + 14.5)}V${Y(-46)}" fill="none" stroke="var(--thep)" stroke-width="3"/>`;
  if (r.kieu <= 2) { const p = r.kieu === 1 ? Math.min(...r.ke.lo.map((l) => Math.min(...l))) : 20; s += b(kh + 20.5, -1.8, Math.max(p + 14, 30), 1.8, "var(--ke)") + vD(kh + 20.5 + p, -1.8) + `<path d="M${X(0)} ${Y(0)}H${X(kh)}V${Y(-kh - 1)}Z" fill="${CA}"/>` + tx(X(-6), Y(-3), "keo", { a: "end", c: CA }) + tx(X(W2 / 2), Y(43), `mặt thành ${so(th)}`); }
  if (r.kieu === 3) { s += b(-2.6, -KE_NGOAI.han, 1.6, KE_NGOAI.cao, "var(--ke)") + vN(-2.6, 50) + mt(X(-26), Y(0), X(-26), Y(50), XL) + tx(X(-30), Y(27), "50", { a: "end", c: XL }) + tx(X(W2 / 2), Y(78), `mặt thành ${so(th)}`); }
  if (r.kieu === 4) { s += b(-1.6, -KE_NGOAI.han, 1.6, KE_NGOAI.han, "var(--ke)") + b(-55, -1.6, 55, 1.6, "var(--ke)") + vD(-51.8 + 6, -1.6) + tx(X(-20), Y(24), "sàn") + mt(X(20), Y(40), X(20 + r.cd.ra), Y(40), CA) + tx(X(26 + r.cd.ra), Y(42), `lùi ${so(r.cd.ra)}`, { a: "start", c: CA }) + tx(X(62), Y(18), "lòng ô", { c: "var(--muted)" }); }
  s += tx(X(60), Y(-66), "tấm nắp", { c: "var(--thep)" }) + tx(X(kh + 25), Y(-22), "khung dưới 20×40", { a: "start" }) + tx(X(kh + 25), Y(-46), "khung trong 20×20", { a: "start" });
  return svg(470, r.kieu <= 2 ? 330 : r.kieu === 3 ? 420 : 310, s, "Mặt cắt cách bắt vít");
}
function hinhPhoi(p) {
  const k = 360 / Math.max(p.PA, p.PB), ox = 56, oy = 14, X = (x) => ox + x * k, Y = (y) => oy + y * k, hx = p.PA * k, hy = p.PB * k;
  let s = `<path d="M${p.pts.map(([x, y]) => X(x).toFixed(1) + " " + Y(y).toFixed(1)).join("L")}Z" fill="var(--accent-soft)" stroke="var(--fg)" stroke-width="1.5"/>`;
  for (const [, a, b, c, d] of p.chan) s += `<path d="M${X(a)} ${Y(b)}L${X(c)} ${Y(d)}" stroke="${DO}" stroke-width="1" stroke-dasharray="6 3"/>`;
  s += mt(ox, oy + hy + 16, ox + hx, oy + hy + 16, XL) + tx(ox + hx / 2, oy + hy + 34, so(p.PA), { c: "var(--accent)", z: 15 }) + mt(ox - 16, oy, ox - 16, oy + hy, XL) + tx(ox - 24, oy + hy / 2, so(p.PB), { c: "var(--accent)", z: 15, r: -90 });
  s += tx(ox + hx / 2, oy + hy / 2 - 12, `gập xong ${so(p.LA)} × ${so(p.LB)}`) + tx(ox + hx / 2, oy + hy / 2 + 8, "đường chấn cách mép phôi", { c: DO }) + tx(ox + hx / 2, oy + hy / 2 + 26, p.a.map(so).join(" / "), { c: DO, z: 15 });
  return svg(430, oy + hy + 44, s, "Phôi tấm mặt");
}
function hinhKe(K) {
  const k = 200 / Math.max(K.a, K.b), ox = 70, oy = 20, X = (x) => ox + x * k, Y = (y) => oy + (K.b - y) * k, hx = K.a * k, hy = K.b * k;
  let s = `<path d="M${K.pts.map(([x, y]) => X(x) + " " + Y(y)).join("L")}Z" fill="var(--accent-soft)" stroke="var(--fg)" stroke-width="1.5"/>`;
  for (const [x, y] of K.lo) s += `<circle cx="${X(x)}" cy="${Y(y)}" r="${CO_DINH.lo / 2 * k}" fill="var(--panel)" stroke="${DO}" stroke-width="2"/>` + tx(X(x), Y(y) + CO_DINH.lo / 2 * k + 15, `${so(x)} ; ${so(y)}`, { c: DO, z: 12 });
  if (K.chanTu) s += `<path d="M${X(0)} ${Y(K.b - K.chanTu)}H${X(K.a)}" stroke="${DO}" stroke-dasharray="6 3"/>` + tx(ox + hx / 2, Y(K.b - K.chanTu) + 16, `chấn vuông, cách mép ${so(K.chanTu)}`, { c: DO, z: 12 });
  else if (K.ngoai) s += tx(ox + hx / 2, oy + 24, "hàn 18 mm trên cùng", { z: 12 });
  s += mt(ox, oy + hy + 16, ox + hx, oy + hy + 16, XL) + tx(ox + hx / 2, oy + hy + 34, so(K.a), { c: "var(--accent)", z: 15 }) + mt(ox - 16, oy, ox - 16, oy + hy, XL) + tx(ox - 24, oy + hy / 2, so(K.b), { c: "var(--accent)", z: 15, r: -90 });
  return svg(400, oy + hy + 60, s + tx(ox + hx / 2, oy + hy + 54, "Toạ độ lỗ Ø8 tính từ góc dưới bên trái", { c: "var(--muted)", z: 11.5 }), "Ke bắt vít");
}

// ---------- vẽ lại cả trang ----------
function ve() {
  lsSet("nap_form", F);
  const { i, sai } = docForm(); I = i; KQ = tinh(i, CD); const r = KQ;
  $("coThanh").hidden = !F.coThanh; $("nenPhang").hidden = F.coThanh; $("soCho").textContent = F.coThanh ? "5" : "2";
  for (const b of $("segThanh").children) b.classList.toggle("on", (b.dataset.v === "1") === F.coThanh);
  for (const b of $("segMo").children) b.classList.toggle("on", F.mo === +b.dataset.v);
  for (const g in NHOM) F.o[g].forEach((_, k) => { const el = $(`i_${g}${k}`); el.classList.toggle("sai", sai.some(([a, b]) => a === g && b === k)); el.classList.remove("dung"); });
  const lay = (g, v) => { const k = i[g].indexOf(v); if (k >= 0) $(`i_${g}${k}`).classList.add("dung"); };
  const xong = !r.thieu.length && !r.loi.length && !sai.length;
  if (xong) { if (!i.coThanh) { lay("LD", Math.max(...i.LD)); lay("LR", Math.max(...i.LR)); } else { const f = r.kieu === 3 ? Math.max : Math.min; lay("D", f(...i.D)); lay("R", f(...i.R)); lay("T", r.t); } }
  const o = [];
  if (sai.length) o.push(`<div class="bad">Có ô không phải số. Chỉ gõ số mm, ví dụ 812 hoặc 812,5.</div>`);
  for (const m of r.loi) o.push(`<div class="bad">${esc(m)}</div>`);
  if (r.thieu.length && !r.loi.length) o.push(`<div class="ok">Còn thiếu: ${esc(r.thieu.join("; "))}.</div>`);
  const duoc = xong && r.kieu > 0;
  if (xong && r.kieu === 0) o.push(`<div class="bad">Không kiểu ke nào bắt được vít, đã khoá xuất file. ${esc(r.lyDo)} Bấm “Gửi số đo cho quản lý”.</div>`);
  if (duoc) { o.push(`<div class="ok">Ke kiểu ${r.kieu}: ${esc(TEN_KIEU[r.kieu])}. 4 miếng ${so(r.ke.a)} × ${so(r.ke.b)}, tâm vít cách mép xi măng ${so(r.ke.cachMep)} mm.</div>`); for (const m of r.canhBao) o.push(`<div class="warn">${esc(m)}</div>`); for (const m of r.hoi) o.push(`<div class="bad">${esc(m)} Đo lại, hoặc xác nhận bên dưới.</div>`); }
  $("bao").innerHTML = o.join(""); $("xn").hidden = !(duoc && r.hoi.length); $("xacNhan").checked = F.xacNhan;
  $("kq").hidden = !duoc; $("kqVe").hidden = !duoc;
  if (duoc) {
    const h = (t, a, b) => `<div><small>${t}</small><b>${so(a)} × ${so(b)}</b></div>`;
    $("kq").innerHTML = h("Khung dưới, phủ bì", r.A, r.B) + h("Nắp, phủ bì", r.p.LA, r.p.LB) + h("Phôi tấm mặt", r.p.PA, r.p.PB);
    $("ds").innerHTML = "<tr><th>Chi tiết</th><th>Vật tư</th><th>Kích thước</th><th>Số miếng</th><th>Cách cắt</th></tr>" + r.dsCat.map((d) => `<tr><td>${esc(d.ten)}<small class="gd">${esc(d.ghi)}</small></td><td>${esc(d.vt)}</td><td class="n">${so(d.dai)}${d.rong === null ? "" : " × " + so(d.rong)}</td><td class="n">${d.tong}</td><td>${esc(d.ghi)}</td></tr>`).join("");
    $("hPhoi").innerHTML = hinhPhoi(r.p); $("hKe").innerHTML = hinhKe(r.ke);
  }
  $("tKieu").textContent = duoc ? `Kiểu ${r.kieu}: ${TEN_KIEU[r.kieu]}` : "Kiểu bắt vít";
  $("hCat").innerHTML = duoc ? hinhCat(r) : "";
  $("btnXuat").disabled = !duoc || r.khoa; $("btnGui").hidden = !(xong && r.kieu === 0);
  $("thu").hidden = !CD.nhanThu; veDo();
}

// ---------- ảnh ----------
async function nenAnh(f) { const b = await createImageBitmap(f), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); return new Promise((ok, loi) => c.toBlob((x) => (x ? ok(x) : loi(new Error("Không đọc được ảnh"))), "image/jpeg", 0.82)); }
function veAnh() { for (const e of $("anh").querySelectorAll("img")) e.remove(); ANH.forEach((a, k) => { const im = document.createElement("img"); im.src = a.url; im.alt = `Ảnh ${k + 1}, bấm để bỏ`; im.title = "Bấm để bỏ ảnh"; im.onclick = () => { URL.revokeObjectURL(a.url); ANH.splice(k, 1); veAnh(); }; $("anh").insertBefore(im, $("btnAnh")); }); }
$("btnAnh").onclick = () => $("fAnh").click();
$("fAnh").onchange = async () => { for (const f of [...$("fAnh").files].slice(0, 6 - ANH.length)) { try { const b = await nenAnh(f); ANH.push({ blob: b, url: URL.createObjectURL(b) }); } catch { toast("Không đọc được ảnh " + f.name); } } $("fAnh").value = ""; veAnh(); };

// ---------- xuất file + tin báo ----------
const tho = () => (AU.worker() || {}).name || "";
async function ghiTin(luc) {
  const id = luc.toISOString().replace(/[:.]/g, "-"), t = tinBao(I, KQ, { khach: F.khach.trim(), tho: tho(), luc });
  TIN.unshift({ id, ...t }); TIN = TIN.slice(0, 60); lsSet("nap_tin", TIN); veTin();
  if (!AU.connected()) return false;
  try {
    for (let k = 0; k < ANH.length; k++) { const p = `boctach/nap/${id}/${k + 1}.jpg`; try { await AU.stPut(p, ANH[k].blob, "image/jpeg"); t.anh.push(p); } catch (e) { console.warn(e); } }
    await AU.fbPut(`${NHANH}/xuat/${id}`, t); TIN[0] = { id, ...t }; lsSet("nap_tin", TIN); return true;
  } catch (e) { console.warn(e); return false; }
}
$("btnXuat").onclick = async () => {
  if (!KQ || KQ.khoa || !(KQ.kieu > 0)) return;
  const luc = new Date(), g = goiFile(I, KQ, { khach: F.khach.trim(), tho: tho(), luc }); $("btnXuat").disabled = true;
  try {
    for (let k = 0; k < ANH.length; k++) g.files.push({ name: `${g.thuMuc}/anh/${k + 1}.jpg`, data: new Uint8Array(await ANH[k].blob.arrayBuffer()) });
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([zip(g.files, luc)], { type: "application/zip" })); a.download = g.thuMuc + ".zip"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    const da = await ghiTin(luc); toast(da ? (KQ.bao ? "Đã tải file và lưu tin báo quản lý." : "Đã tải file.") : "Đã tải file. Chưa lưu được lên máy chủ, chỉ lưu trên máy này.");
  } catch (e) { toast("Không xuất được: " + (e.message || e)); }
  $("btnXuat").disabled = false;
};
$("btnGui").onclick = async () => { $("btnGui").disabled = true; const da = await ghiTin(new Date()); toast(da ? "Đã gửi số đo cho quản lý." : "Chưa gửi được, mới lưu trên máy này. Báo quản lý giúp."); $("btnGui").disabled = false; };
const gio = (s) => { const d = new Date(s), z = (n) => String(n).padStart(2, "0"); return isNaN(d) ? "" : `${z(d.getHours())}:${z(d.getMinutes())} ${z(d.getDate())}/${z(d.getMonth() + 1)}`; };
function veTin() {
  const xem = localStorage.getItem("nap_tin_xem") || "", b = TIN.filter((t) => t.bao), moi = b.filter((t) => t.at > xem).length;
  $("tinpill").hidden = !moi; $("tinpill").textContent = `${moi} tin báo mới`;
  $("tinDs").innerHTML = b.length ? b.slice(0, 20).map((t) => `<div class="tin${t.at > xem ? " moi" : ""}"><b>${esc(t.tieuDe)}</b>${t.khach ? " · " + esc(t.khach) : ""}<br>${(t.ghi || []).map(esc).join("<br>")}${t.khung ? `<br>Khung ${so(t.khung[0])} × ${so(t.khung[1])}` : ""}<br><small>${esc(t.by || "chưa rõ thợ")} · ${gio(t.at)} · ${t.khoa ? "chưa xuất file" : "đã xuất file"}${(t.anh || []).length ? ` · ${t.anh.length} ảnh` : ""}</small></div>`).join("") + (moi ? `<button class="small" id="btnXem">Đã xem</button>` : "") : `<p class="hint">Chưa có tin nào. App ghi tin khi đổi kiểu ke, ô méo, gần tường, hoặc không bắt được vít.</p>`;
  if (moi) $("btnXem").onclick = () => { localStorage.setItem("nap_tin_xem", b[0].at); veTin(); };
}

// ---------- cài đặt ----------
const CDT = { truChan: "Số trừ mỗi đường chấn", khe: "Khe nắp với khung, mỗi bên", lui: "Lùi vào để đi keo, mỗi bên", mepBetong: "Vít bê tông cách mép xi măng", mepTacke: "Tắc kê nhựa cách mép xi măng", thanhMin: "Bắt ngang: thành dày ít nhất", caoMin: "Bắt ngang: thành cao ít nhất", ra: "Nền phẳng: khung cách mép lỗ", ngan: "Thanh giữa ngắn hơn cỡ khung" };
const GH = { truChan: [0, 5], khe: [0, 10], lui: [0, 30], mepBetong: [15, 120], mepTacke: [15, 120], thanhMin: [30, 200], caoMin: [70, 400], ra: [0, 200], ngan: [40, 80] };
$("cdO").innerHTML = Object.entries(CDT).map(([k, t]) => `<div class="o" style="grid-template-columns:1fr auto"><label for="c_${k}">${t}${TAM[k] ? ` <span class="pill off">${TAM[k]}</span>` : ""}</label><input type="text" inputmode="decimal" id="c_${k}"></div>`).join("");
const veCd = () => { for (const k in CDT) $("c_" + k).value = String(CD[k]).replace(".", ","); $("nhanThu").checked = !!CD.nhanThu; $("cdAi").textContent = CD.at ? `Sửa lần cuối: ${CD.by || "?"}, ${gio(CD.at)}` : ""; };
async function luuCd(m) { CD = { ...CAI_DAT, ...m, by: tho(), at: new Date().toISOString() }; lsSet("nap_caidat", CD); veCd(); ve(); try { await AU.fbPut(`${NHANH}/caidat`, CD); toast("Đã lưu cài đặt cho mọi máy."); } catch { toast("Mới lưu trên máy này, chưa lưu được lên máy chủ."); } }
$("btnCd").onclick = () => { const m = { nhanThu: $("nhanThu").checked }; for (const k in CDT) { const v = docSo($("c_" + k).value); if (v === null || v < GH[k][0] || v > GH[k][1]) return toast(`${CDT[k]}: nhập từ ${GH[k][0]} đến ${GH[k][1]} mm.`); m[k] = v; } luuCd(m); };
$("btnCdGoc").onclick = () => { if (confirm("Đưa cài đặt về mặc định cho mọi máy?")) luuCd({}); };

// ---------- máy chủ ----------
async function tai() {
  if (!AU.connected()) return;
  try { const c = await AU.fbGet(`${NHANH}/caidat`); if (c && JSON.stringify(c) !== JSON.stringify(CD)) { CD = { ...CAI_DAT, ...c }; lsSet("nap_caidat", CD); if (!$("cd").open) veCd(); ve(); }
    const x = await AU.fbGet(`${NHANH}/xuat`, 'orderBy="$key"&limitToLast=60'); const m = new Map(TIN.map((t) => [t.id, t])); for (const [id, t] of Object.entries(x || {})) m.set(id, { id, ...t }); TIN = [...m.values()].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 60); lsSet("nap_tin", TIN); veTin(); } catch (e) { console.warn(e); }
}
$("btnWhoOut").onclick = () => AU.logoutWorker();
veCd(); veTin(); ve();
AU.initGate({ title: "Nắp thăm trần", logo: document.querySelector("header img").src, onState: ({ connected, who }) => { $("dbpill").textContent = connected ? "máy đã kết nối" : "chưa kết nối"; $("dbpill").className = connected ? "pill" : "pill off"; $("whopill").hidden = !who; $("whopill").textContent = who ? `Thợ: ${who.name}` : ""; } }).then(() => { tai(); setInterval(tai, 30000); });
