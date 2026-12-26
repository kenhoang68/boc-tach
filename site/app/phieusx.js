// Phiếu sản xuất in cho thợ (PNG khổ A4 dọc, 200dpi): hình biển đánh số chi tiết, bảng chi tiết có ô tích,
// các bước theo máy có ô tích, thứ tự lắp lớp, lưu ý, ô ký tên. Vẽ bằng OffscreenCanvas trong Web Worker.
import * as G from "./geom.js";
import * as R from "./rules.js";
import * as N from "./nguon.js";

const W = 1654, M = 70, GREEN = "#106030", INK = "#17211b", MUT = "#5b6b61", LINE = "#c9d6cd", SOFT = "#eef5f0";
const FONT = (w, px) => `${w} ${px}px "Segoe UI", "Be Vietnam Pro", Arial, sans-serif`;
const NHOM = { noi: "Nổi", panel: "Tấm nền phụ", in: "In UV lên nền", am: "Âm bản", bo: "Bỏ qua", nen: "Tấm nền", lo: "Lỗ khoan" };
const MAY = { "01_LASER_MICA": "Laser mica", "02_CNC_ALU": "CNC alu", "03_LASER_INOX": "Laser fiber INOX", "04_IN_UV": "In UV", "05_CAT_FOMEX": "Cắt fomex" };

const boKO = (ds) => ds.filter((x) => !x.includes(R.KO));
function lopLap(loai, A, S, ranh, nguon) { // thứ tự lắp từ dưới lên
  const nen = A.nenMat, m = (k) => { const t = R.lopMat(loai, S, k); return /^Mica/.test(t) ? "m" + t.slice(1) : t; };
  const am = A.els.some((e) => e.nhom === "am" && e.mat) ? " + ghép ô màu âm bản" : "";
  if (loai === "re") return [`Nền ${nen} (CNC cắt trước)`, "In UV lên nền (có lót trắng)", "Dán số nổi mica"];
  if (loai === "led") return boKO([...(nguon ? [`Bộ ốp nguồn ${N.BO[nguon.k].ten} phía sau đế`] : []), `Đế ${m("de")}${ranh ? ` (khoét ${ranh})` : nguon ? " (rãnh chữ U + khe luồn dây)" : ""}`, `Khung viền ${m("vien")} rỗng ${S.vienLED}mm`, `Dẫn đèn ${m("danden")}${am}`, `Nền ${nen}`, "Chân sáng mica cháo", "Mặt chi tiết"]);
  return boKO([`Đế ${m("de")}`, `Lót ${m("lot")}${am}`, `Nền ${nen}`, "Tấm nền phụ + đệm", "Chi tiết nổi + đệm mica trong"]);
}

// cắt chữ cho vừa bề rộng
function fit(c, s, w) {
  if (c.measureText(s).width <= w) return s;
  while (s.length > 1 && c.measureText(s + "…").width > w) s = s.slice(0, -1);
  return s + "…";
}
function box(c, x, y, sz) { c.lineWidth = 2.5; c.strokeStyle = INK; c.strokeRect(x, y, sz, sz); }

export async function renderPhieuSX({ A, loai, S, ma, kh, out, sheets, prints, ranh, nguon = null, ngay, notes: notesIn = null, bienLbl = "", tag = "" }) {
  const used = A.els.filter((e) => e.kind !== "screw" || e.nhom !== "bo"), tn = R.tamNen(A, loai);
  if (tn) used.unshift({ id: "N", name: `Tấm nền chính ${(tn.b[2] - tn.b[0]).toFixed(0)} × ${(tn.b[3] - tn.b[1]).toFixed(0)} mm`, nhom: "nen", mat: A.nenMat, dem: "" });
  // ---- ước lượng chiều cao các phần ----
  const VD = R.vienDe(A, loai), PB = VD.b, pw = PB[2] - PB[0], ph = PB[3] - PB[1];
  const imgW = W - 2 * M; let imgH = Math.min(720, (imgW * ph) / pw);
  const rowH = used.length > 16 ? 34 : 40, fs = used.length > 16 ? 20 : 23, stH = 42;
  const steps = [];
  const ORD = ["01_LASER_MICA", "03_LASER_INOX", "02_CNC_ALU"];
  if (tag) steps.push(["File cắt", `Chung cả đơn — cắt 1 lần cho mọi biển, chi tiết biển này đánh dấu ${tag}`]);
  for (const s of [...sheets].sort((a, b) => ORD.indexOf(a.nhom) - ORD.indexOf(b.nhom))) if (!tag || s.gom.some((g) => g.startsWith(tag))) steps.push([MAY[s.nhom] || s.nhom, `${s.mat} — ${tag ? `cả tấm ${s.n} phôi (có chi tiết biển này)` : `${s.n} phôi`}${s.du ? ` (gồm ${s.du} dư x3)` : ""} · khổ ${s.w.toFixed(0)}×${s.h.toFixed(0)}mm · ${s.khe || `cách ${s.gap}mm`}`]);
  for (const p of prints) steps.push(["In UV", `${p.ten}${p.gom ? ` (gộp ${p.gom.length} phôi)` : ""}: ① in viền đen → đặt mica khớp viền → ② in màu (cùng gốc)`]);
  const loL = R.loKhoan(A.els, A.PB, loai, S);
  steps.push(["Khoan/đục", loL.length ? `${R.moTaLo(loL, S)} (đã có trong file cắt)` : "Không khoan — dán băng dính"]);
  steps.push(["Lắp ráp", "Lắp lớp theo thứ tự bên dưới, dán chi tiết đúng số trên hình"]);
  steps.push(["KCS", "Kiểm tra đủ chi tiết, đúng màu, đúng chân/đệm, không bong keo"]);
  const lop = lopLap(loai, A, S, ranh, nguon);
  const notes = notesIn || out.phieu.slice(4, out.phieu.indexOf("")).filter((l) => l.trim()); // nối lõi, rãnh, cảnh báo
  // khớp đúng từng bước vẽ bên dưới (đầu 200, ảnh, bảng, bước, lắp, lưu ý, ký tên 160 + lề M)
  const rest = Math.ceil(200 + 50 + 40 + rowH * (used.length + 1) + 50 + 40 + steps.length * stH + 30 + 40 + Math.ceil(lop.length / 2) * 40 + 30 + (notes.length ? 40 + notes.length * 60 : 0) + 160 + M);
  if (rest + imgH > 2339) imgH = Math.max(320, 2339 - rest); // ưu tiên vừa 1 trang A4
  const sc = Math.min(imgW / pw, imgH / ph), H = Math.max(2339, rest + imgH);
  imgH = ph * sc;

  const cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.textBaseline = "middle";
  // ---- đầu phiếu ----
  c.fillStyle = GREEN; c.fillRect(0, 0, W, 170);
  c.fillStyle = "#fff"; c.font = FONT(800, 46); c.textAlign = "left"; c.fillText(bienLbl ? `PHIẾU SẢN XUẤT · ${bienLbl.toUpperCase()}` : "PHIẾU SẢN XUẤT BIỂN", M, 62);
  c.font = FONT(500, 26); c.fillText(fit(c, `Khách: ${kh || "—"}   ·   ${R.LOAI[loai]}   ·   Khổ ${pw.toFixed(0)} × ${ph.toFixed(0)} mm   ·   ${ngay}`, W - 2 * M - 520), M, 122);
  c.textAlign = "right"; c.font = FONT(800, 44); c.fillText(fit(c, ma, 560), W - M, 62);
  c.font = FONT(500, 24); c.fillText("An Tâm Decor · Bóc Tách Lớp Biển", W - M, 122);
  let y = 170 + 30;
  // ---- hình biển đánh số ----
  const ox = M + (imgW - pw * sc) / 2, oy = y;
  const P = (q) => [ox + (q.X / G.SC - PB[0]) * sc, oy + (q.Y / G.SC - PB[1]) * sc];
  const path = (g) => { const p = new Path2D(); for (const r of g) { r.forEach((q, i) => { const [x, yy] = P(q); i ? p.lineTo(x, yy) : p.moveTo(x, yy); }); p.closePath(); } return p; };
  if (VD.nho.length) { c.fillStyle = "#fff"; c.fill(path(VD.g), "evenodd"); c.lineWidth = 5; c.strokeStyle = "#d97706"; c.stroke(path(VD.g)); }
  c.fillStyle = A.plateRgb || "#d9dcd8"; c.fill(path(A.plate), "evenodd"); c.lineWidth = 2; c.strokeStyle = "#888"; c.stroke(path(A.plate));
  for (const e of A.els) for (const p of e.parts) { c.fillStyle = R.toHex(p.rgb); c.fill(path(p.g), "evenodd"); }
  for (const e of A.els) { c.lineWidth = 2; c.strokeStyle = e.nhom === "bo" ? "rgba(120,120,120,.5)" : "rgba(16,96,48,.9)"; c.stroke(path(e.g)); }
  for (const e of A.els) {
    const x = ox + (e.b[0] - PB[0]) * sc, yy = oy + (e.b[1] - PB[1]) * sc, r = 19;
    c.beginPath(); c.arc(x, yy, r, 0, 7); c.fillStyle = e.nhom === "bo" ? "#8a8a8a" : GREEN; c.fill(); c.lineWidth = 3; c.strokeStyle = "#fff"; c.stroke();
    c.fillStyle = "#fff"; c.font = FONT(800, 20); c.textAlign = "center"; c.fillText(String(e.id), x, yy + 1);
  }
  if (tn) { const x = ox + (tn.b[2] - PB[0]) * sc - 22, yy = oy + ((tn.b[1] + tn.b[3]) / 2 - PB[1]) * sc; c.beginPath(); c.arc(x, yy, 19, 0, 7); c.fillStyle = "#4a8fe7"; c.fill(); c.lineWidth = 3; c.strokeStyle = "#fff"; c.stroke(); c.fillStyle = "#fff"; c.font = FONT(800, 20); c.textAlign = "center"; c.fillText("N", x, yy + 1); }
  if (nguon) { // chỗ đặt bộ ốp nguồn phía sau đế + khe luồn dây
    const f = N.khung(nguon.k, nguon.x, nguon.y), [kx, ky, kw, kh2] = N.BO[nguon.k].khe, X = (v) => ox + (v - PB[0]) * sc, Y = (v) => oy + (v - PB[1]) * sc;
    c.save(); c.strokeStyle = "#d97706"; c.lineWidth = 4; c.setLineDash([16, 9]); c.strokeRect(X(f[0]), Y(f[1]), (f[2] - f[0]) * sc, (f[3] - f[1]) * sc); c.setLineDash([]);
    c.lineWidth = 2; c.beginPath(); N.hinhU(nguon.k, nguon.x, nguon.y).forEach(([a, b], i) => (i ? c.lineTo(X(a), Y(b)) : c.moveTo(X(a), Y(b)))); c.closePath(); c.stroke();
    c.lineWidth = 3; c.strokeRect(X(nguon.x + kx), Y(nguon.y + ky), kw * sc, kh2 * sc);
    const t = `NGUỒN ${N.BO[nguon.k].ten} (phía sau)`; c.font = FONT(800, 20); const w = c.measureText(t).width + 20, my = Y(f[3]) - 34;
    c.fillStyle = "#d97706"; c.fillRect(X((f[0] + f[2]) / 2) - w / 2, my, w, 30); c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText(t, X((f[0] + f[2]) / 2), my + 16); c.restore();
  }
  y += imgH + 50;
  // ---- bảng chi tiết ----
  const h2 = (t) => { c.fillStyle = GREEN; c.font = FONT(800, 28); c.textAlign = "left"; c.fillText(t, M, y); y += 40; };
  h2("CHI TIẾT (tích ✓ khi cắt/làm xong)");
  const cols = [[M, 54, ""], [M + 54, 60, "#"], [M + 114, 470, "Chi tiết"], [M + 584, 210, "Nhóm"], [M + 794, 470, "Vật liệu"], [M + 1264, 250, "Đệm / chân"]];
  c.fillStyle = SOFT; c.fillRect(M, y - rowH / 2, W - 2 * M, rowH);
  c.fillStyle = MUT; c.font = FONT(700, fs - 2); c.textAlign = "left";
  for (const [x, , t] of cols) c.fillText(t, x + 8, y);
  y += rowH;
  for (const e of used) {
    const off = e.nhom === "bo";
    c.strokeStyle = LINE; c.lineWidth = 1; c.beginPath(); c.moveTo(M, y - rowH / 2); c.lineTo(W - M, y - rowH / 2); c.stroke();
    if (!off) box(c, M + 14, y - 13, 26);
    c.fillStyle = off ? "#9aa" : INK; c.font = FONT(800, fs); c.fillText(String(e.id), cols[1][0] + 8, y);
    c.font = FONT(600, fs); c.fillText(fit(c, (e.chinh && e.nhom === "noi" ? "★ " : "") + e.name, cols[2][1] - 16), cols[2][0] + 8, y);
    c.font = FONT(500, fs); c.fillText(NHOM[e.nhom] || e.nhom, cols[3][0] + 8, y);
    c.fillText(fit(c, e.nhom === "in" ? "In màu + lót trắng" : e.nhom === "am" ? `Cắt thủng · ${e.mat ? "ô " + e.mat : "lộ lớp dưới"}` : e.nhom === "lo" ? `Khoan Ø${+e.loD > 0 ? +e.loD : R.loCo(loai, S)}mm tại tâm` : e.mat === R.KO ? "Không cắt" : e.mat || "—", cols[4][1] - 16), cols[4][0] + 8, y);
    c.fillText(e.nhom === "am" ? "Giữ lõi" : e.nhom === "noi" && loai !== "re" && !R.coDemThat(e, loai, S) ? "Dán mặt nền" : e.dem && e.nhom !== "lo" ? `${loai === "led" ? "Chân" : "Đệm"} ${e.dem}mm${loai !== "re" && (e.nhom === "noi" || e.nhom === "panel") ? ` · nổi ${String(R.doNoi(e, A.els, loai, A.nenMat, S).v).replace(".", ",")}` : ""}` : "—", cols[5][0] + 8, y);
    y += rowH;
  }
  c.strokeStyle = LINE; c.beginPath(); c.moveTo(M, y - rowH / 2); c.lineTo(W - M, y - rowH / 2); c.stroke();
  y += 50;
  // ---- các bước theo máy ----
  h2("CÁC BƯỚC SẢN XUẤT");
  for (const [may, t] of steps) {
    box(c, M + 6, y - 14, 28);
    c.fillStyle = GREEN; c.font = FONT(800, 23); c.textAlign = "left"; c.fillText(may, M + 52, y);
    c.fillStyle = INK; c.font = FONT(500, 23); c.fillText(fit(c, t, W - 2 * M - 300), M + 300, y);
    y += stH;
  }
  y += 30;
  // ---- thứ tự lắp lớp ----
  h2("THỨ TỰ LẮP (từ dưới lên)");
  c.font = FONT(500, 23);
  lop.forEach((t, i) => { const col = i % 2, x = M + col * ((W - 2 * M) / 2); c.fillStyle = INK; c.fillText(fit(c, `${i + 1}. ${t}`, (W - 2 * M) / 2 - 20), x + 6, y + Math.floor(i / 2) * 40); });
  y += Math.ceil(lop.length / 2) * 40 + 30;
  // ---- lưu ý ----
  if (notes.length) {
    h2("LƯU Ý");
    c.font = FONT(500, 21); c.fillStyle = INK;
    for (const n of notes) { // xuống dòng tối đa 2 dòng
      const words = n.trim().split(" "); let line = "", lines = [];
      for (const w of words) { const t = line ? line + " " + w : w; if (c.measureText(t).width > W - 2 * M - 20) { lines.push(line); line = w; } else line = t; }
      lines.push(line); lines = lines.slice(0, 2);
      lines.forEach((l, k) => c.fillText((k ? "   " : "• ") + l, M + 6, y + k * 28)); y += 60;
    }
  }
  // ---- ký tên ----
  y = Math.max(y + 10, H - M - 150);
  const sig = ["Người bóc tách", "Thợ cắt", "Thợ lắp", "KCS"], sw = (W - 2 * M - 3 * 24) / 4;
  sig.forEach((t, i) => {
    const x = M + i * (sw + 24); c.strokeStyle = LINE; c.lineWidth = 2; c.strokeRect(x, y, sw, 140);
    c.fillStyle = MUT; c.font = FONT(700, 22); c.textAlign = "center"; c.fillText(t, x + sw / 2, y + 30);
    c.font = FONT(400, 18); c.fillText("Ký, ghi ngày", x + sw / 2, y + 122);
  });
  return await cv.convertToBlob({ type: "image/png" });
}

// Phiếu sản xuất biển vẫy cầm tay (A4 dọc 200dpi): ảnh in + đường cắt từng biển, bảng khổ cắt, các bước có ô tích.
export async function renderPhieuVay({ ma, kh, ngay, opt, sheets, dpiAnh, mat }) {
  const H = 2339, cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.textBaseline = "middle";
  c.fillStyle = GREEN; c.fillRect(0, 0, W, 170);
  c.fillStyle = "#fff"; c.font = FONT(800, 46); c.textAlign = "left"; c.fillText("PHIẾU SẢN XUẤT · BIỂN VẪY CẦM TAY", M, 62);
  c.font = FONT(500, 26); c.fillText(fit(c, `Khách: ${kh || "—"}   ·   ${sheets.length} biển   ·   ${mat} trắng   ·   ${ngay}`, W - 2 * M - 520), M, 122);
  c.textAlign = "right"; c.font = FONT(800, 44); c.fillText(fit(c, ma, 560), W - M, 62);
  c.font = FONT(500, 24); c.fillText("An Tâm Decor · Bóc Tách Lớp Biển", W - M, 122);
  let y = 200;
  // ---- ảnh từng biển (đường đỏ = đường cắt) ----
  const n = sheets.length, gap = 30, cw = (W - 2 * M - gap * (n - 1)) / n, ch = 820;
  for (const [i, s] of sheets.entries()) {
    const bm = await createImageBitmap(s.png), sc = Math.min(cw / bm.width, (ch - 50) / bm.height), w = bm.width * sc, h = bm.height * sc, x = M + i * (cw + gap);
    c.fillStyle = SOFT; c.fillRect(x, y, cw, ch);
    c.drawImage(bm, x + (cw - w) / 2, y + 40 + (ch - 50 - h) / 2, w, h);
    c.fillStyle = GREEN; c.font = FONT(800, 26); c.textAlign = "left"; c.fillText(`Biển ${i + 1} · ${s.w.toFixed(0)} × ${s.h.toFixed(0)} mm`, x + 14, y + 24);
  }
  y += ch + 50;
  const h2 = (t) => { c.fillStyle = GREEN; c.font = FONT(800, 28); c.textAlign = "left"; c.fillText(t, M, y); y += 44; };
  h2("QUY CÁCH");
  const vien = +opt.vien ? `${opt.vien}mm quanh phần in · màu ${opt.mauVien.toLowerCase() === "#ffffff" ? "trắng (không in)" : opt.mauVien}` : "Trùng mép phần in";
  const vienMuot = vien + (+opt.muot ? ` · làm mịn ${({ 4: "nhẹ", 8: "vừa", 15: "mạnh" })[+opt.muot] || opt.muot + "mm"}` : "");
  const rows = [["Vật liệu", `${mat} trắng`], ["Viền cắt", vienMuot], ["In UV", `CMYK, không lót trắng, ${opt.dpi}dpi, in tràn 1,5mm ra ngoài đường cắt`],
    ["Đường cắt", sheets.map((s, i) => `B${i + 1}: ${(s.chuVi / 1000).toFixed(2)} m`).join(" · ")]];
  if (dpiAnh && dpiAnh < 100) rows.push(["Lưu ý", `Ảnh gốc trong file chỉ ~${Math.round(dpiAnh)}dpi — in ra có thể hơi mờ, nên xin sale file ảnh nét hơn`]);
  for (const [k, v] of rows) { c.fillStyle = MUT; c.font = FONT(700, 23); c.fillText(k, M + 6, y); c.fillStyle = k === "Lưu ý" ? "#c2410c" : INK; c.font = FONT(500, 23); c.fillText(fit(c, v, W - 2 * M - 260), M + 250, y); y += 42; }
  y += 24;
  h2("CÁC BƯỚC SẢN XUẤT");
  const steps = [["In UV", `In ${n > 1 ? "từng file" : "file"} 04_IN_UV lên tấm ${mat}`], ["Cắt bế", "Mở file 05_CAT_FOMEX: khớp lớp KHUNG-FILE-IN với khung in, cắt theo lớp CAT (màu đỏ)"],
    ["Gắn cán", "Dán/bắt cán cầm mặt sau, giữa biển"], ["KCS", "Mép cắt không lộ trắng/lệch hình, màu in đúng, cán chắc"]];
  for (const [k, t] of steps) { box(c, M + 6, y - 14, 28); c.fillStyle = GREEN; c.font = FONT(800, 23); c.fillText(k, M + 52, y); c.fillStyle = INK; c.font = FONT(500, 23); c.fillText(fit(c, t, W - 2 * M - 300), M + 300, y); y += 44; }
  y = Math.max(y + 20, H - M - 150);
  const sig = ["Người bóc tách", "Thợ in", "Thợ cắt", "KCS"], sw = (W - 2 * M - 3 * 24) / 4;
  sig.forEach((t, i) => { const x = M + i * (sw + 24); c.strokeStyle = LINE; c.lineWidth = 2; c.strokeRect(x, y, sw, 140);
    c.fillStyle = MUT; c.font = FONT(700, 22); c.textAlign = "center"; c.fillText(t, x + sw / 2, y + 30); c.font = FONT(400, 18); c.fillText("Ký, ghi ngày", x + sw / 2, y + 122); });
  return await cv.convertToBlob({ type: "image/png" });
}

// Phiếu sản xuất QR code để bàn (A4 dọc 200dpi): ảnh thành phẩm (mặt + gương + đế), quy cách, file cắt/in, các bước có ô tích.
export async function renderPhieuQR({ ma, kh, ngay, o, M: MT, tp, faces, sheets, prints, ghi }) {
  const H = 2339, cv = new OffscreenCanvas(W, H), c = cv.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.textBaseline = "middle";
  c.fillStyle = GREEN; c.fillRect(0, 0, W, 170);
  c.fillStyle = "#fff"; c.font = FONT(800, 46); c.textAlign = "left"; c.fillText("PHIẾU SẢN XUẤT · QR CODE ĐỂ BÀN", M, 62);
  c.font = FONT(500, 26); c.fillText(fit(c, `Khách: ${kh || "—"}   ·   ${faces.length} mặt   ·   ${MT.ten}   ·   ${ngay}`, W - 2 * M - 520), M, 122);
  c.textAlign = "right"; c.font = FONT(800, 44); c.fillText(fit(c, ma, 560), W - M, 62);
  c.font = FONT(500, 24); c.fillText("An Tâm Decor · Bóc Tách Lớp Biển", W - M, 122);
  let y = 200;
  const bm = await createImageBitmap(tp), ch = 1150, sc = Math.min((W - 2 * M) / bm.width, ch / bm.height), w = bm.width * sc, h = bm.height * sc;
  c.fillStyle = SOFT; c.fillRect(M, y, W - 2 * M, ch + 20); c.drawImage(bm, M + (W - 2 * M - w) / 2, y + 10 + (ch - h) / 2, w, h);
  y += ch + 60;
  const h2 = (t) => { c.fillStyle = GREEN; c.font = FONT(800, 28); c.textAlign = "left"; c.fillText(t, M, y); y += 44; };
  h2("QUY CÁCH");
  const G2 = { vang: "gương vàng", bac: "gương bạc" };
  const gs = [...new Set(Object.values(o.guong).filter((x) => x !== "in"))].map((x) => G2[x]).join(" + ");
  const rows = [["Mặt", `${MT.ten} · in UV CMYK${MT.lot ? " + lót trắng dưới phần màu (nền trắng để trong, ô QR lót trắng cả ô)" : ", không lót trắng"}`],
    ["Lưỡi · đế", `Lưỡi ${o.luoi}mm ở đáy mặt · đế ${o.deW}×${o.deH}mm bo góc ${o.deR}mm, ${o.de === "chao" ? "mica cháo" : "mica trong"} 5mm, khe chính giữa`],
    ["Gương", (gs ? `Mica ${gs} 2mm (khung rỗng)` : "Không có") + (o.guongDe ? ` · đế thêm 1 lớp ${G2[o.guongDe]} 2mm khớp đế` : "")]];
  if (o.fomex) rows.push(["Tặng kèm", "Fomex 5mm cùng kích thước, in 100% chi tiết, đáy phẳng, không đế, dán băng dính 2 mặt phía sau"]);
  if (ghi) rows.push(["Ghi chú sale", ghi]);
  for (const [k, v] of rows) { c.fillStyle = MUT; c.font = FONT(700, 23); c.fillText(k, M + 6, y); c.fillStyle = INK; c.font = FONT(500, 23); c.fillText(fit(c, v, W - 2 * M - 260), M + 250, y); y += 42; }
  y += 24;
  h2("CÁC BƯỚC SẢN XUẤT");
  const cat = sheets.filter((s) => s.nhom === "01_LASER_MICA").map((s) => `${s.matTen}${s.n > 1 ? ` (${s.n} chi tiết)` : ""}`).join(" · ");
  const steps = [["Laser mica", fit(c, `Cắt ${cat}`, 1100)],
    ["In UV mặt", `In file viền đen định vị → đặt mặt mica khớp viền → in file màu${MT.lot ? " (có lót trắng)" : ""}`],
    ["Dán gương", gs ? "Bóc màng, dán khung/viền gương đúng vị trí như ảnh thành phẩm ở trên" : "Không có chi tiết gương"],
    ["Lắp đế", `${o.guongDe ? "Dán lớp gương lên đế, khe trùng nhau → " : ""}cắm lưỡi mặt vào khe đế (chặt tay, cần thì nhỏ keo)`]];
  if (o.fomex) steps.push(["Fomex tặng", "In file FOMEX-TANG → cắt khớp KHUNG-FILE-IN → dán băng dính 2 mặt phía sau"]);
  steps.push(["KCS", "Quét thử mã QR bằng điện thoại, màu in đúng, gương dán thẳng, mặt đứng vững trên đế"]);
  for (const [k, t] of steps) { box(c, M + 6, y - 14, 28); c.fillStyle = GREEN; c.font = FONT(800, 23); c.fillText(k, M + 52, y); c.fillStyle = INK; c.font = FONT(500, 23); c.fillText(fit(c, t, W - 2 * M - 300), M + 300, y); y += 44; }
  y = Math.max(y + 20, H - M - 150);
  const sig = ["Người bóc tách", "Thợ laser", "Thợ in", "KCS"], sw = (W - 2 * M - 3 * 24) / 4;
  sig.forEach((t, i) => { const x = M + i * (sw + 24); c.strokeStyle = LINE; c.lineWidth = 2; c.strokeRect(x, y, sw, 140);
    c.fillStyle = MUT; c.font = FONT(700, 22); c.textAlign = "center"; c.fillText(t, x + sw / 2, y + 30); c.font = FONT(400, 18); c.fillText("Ký, ghi ngày", x + sw / 2, y + 122); });
  return await cv.convertToBlob({ type: "image/png" });
}
