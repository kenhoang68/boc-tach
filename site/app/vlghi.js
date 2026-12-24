// Đọc vật liệu từ ghi chú sale: "NỀN ALU TRẮNG SỮA MÃ EV2003", "số mica đỏ, chữ mica đen"…
// Chỉ tự chọn khi nói rõ phần nào + vật liệu gì và khớp đúng 1 tấm; còn lại trả về "chua" để người bóc tách tự xem.
import { matList, nenList, tenTam } from "./rules.js";

const norm = (s) => String(s || "").normalize("NFC").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
const PHAN = { nen: "nen", bien: "nen", so: "so", chu: "chu", vien: "khac", khung: "khac", de: "khac", hinh: "khac", logo: "khac", chibi: "khac", lot: "khac", dem: "khac", chan: "khac", tim: "khac", cay: "khac", hoa: "khac", nha: "khac", icon: "khac" };
const MAU = new Set(["trang", "sua", "den", "do", "vang", "xanh", "bac", "dong", "guong", "xuoc", "hong", "cam", "nau", "ghi", "xam", "kem", "chao", "trong"]);
// màu + bề mặt trong 1 cụm: "vàng gương" = "gương vàng"
function mauCua(ws) {
  const m = new Set();
  ws.forEach((w, i) => { if (w === "la" || w === "duong") { if (ws[i - 1] === "xanh") m.add(w); } else if (w === "trong") { if (ws[i - 1] === "mica") m.add(w); } else if (MAU.has(w)) m.add(w); });
  return m;
}
const hoCua = (ws) => (ws.some((w) => /^inox/.test(w)) ? "inox" : ws.includes("alu") ? "alu" : ws.includes("mica") ? "mica" : "");
const tach = (s) => norm(s).replace(/[()/:"“”]/g, " ").replace(/(\d)\s*(?:mm|ly|li)\b/g, "$1mm").split(/\s+/).filter(Boolean);

// 1 ghi chú → các ý: { phan:[…], ho, mau:Set, ma, day, uv, goc }
export function docY(ds) {
  const ra = [];
  for (const dong of ds || []) for (const goc of String(dong).split(/[;,.](?=\s|$)|\n|\s[-–]\s/).map((x) => x.trim()).filter(Boolean)) {
    const ws = tach(goc), ys = []; let c = { phan: [], ws: [] };
    const coVL = () => hoCua(c.ws) || mauCua(c.ws).size;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i];
      if (w === "bien" && ws[i + 1] === "so") { if (coVL()) { ys.push(c); c = { phan: [], ws: [] }; } c.phan.push("nen"); i += ws[i + 2] === "nha" ? 2 : 1; continue; } // "biển số nhà …" là cả tấm biển
      if (w === "so" && ws[i + 1] === "nha") { ws.splice(i + 1, 1); }
      const p = PHAN[w];
      if (!p) { c.ws.push(w); continue; }
      if (!coVL()) c.phan.push(p);
      else if (!c.phan.length && /^(lam|cho)$/.test(ws[i - 1])) c.phan.push(p); // "alu trắng sữa làm nền"
      else { ys.push(c); c = { phan: [p], ws: [] }; }
    }
    ys.push(c);
    for (const y of ys) ra.push({ phan: [...new Set(y.phan)], ho: hoCua(y.ws), mau: mauCua(y.ws), ma: (y.ws.join(" ").match(/\b[a-z]{1,3}-?\d{3,6}\b/) || [""])[0].toUpperCase(), day: (y.ws.join(" ").match(/(\d+(?:\.\d)?mm)\b/) || ["", ""])[1], uv: /\b(in|uv|decal)\b/.test(y.ws.join(" ")), ko: ws.some((w) => w === "khong" || w === "ko"), goc });
  }
  return ra;
}
// chọn đúng 1 tấm trong danh sách: khớp đủ màu; hơn 1 loại màu cùng khớp → coi như chưa rõ
function chonTam(y, ho, ds, day) {
  const c = ds.filter((t) => !/\+ in UV|⊕/.test(t)).map((t) => { const ws = tach(t); return { t, ho: hoCua(ws), mau: mauCua(ws), day: (t.match(/\d+(?:\.\d+)?mm/) || [""])[0] }; })
    .filter((x) => x.ho === ho && y.mau.size && [...y.mau].every((m) => x.mau.has(m)) && (!y.day || x.day === y.day));
  const dung = c.filter((x) => x.mau.size === y.mau.size), con = dung.length ? dung : c;
  if (!con.length && y.day && ho === "mica" && /^[235]mm$/.test(y.day)) { const t = chonTam({ ...y, day: "" }, ho, ds, day); return t.replace(/\d+(?:\.\d+)?mm/, y.day); } // đúng màu, sale ghi độ dày khác
  if (new Set(con.map((x) => [...x.mau].sort().join())).size !== 1) return "";
  return (con.find((x) => x.day === day) || con[0]).t;
}

// gán vào biển đang mở (sau khi app gán mặc định). Trả { ap: ["Nền → …"], chua: ["câu chưa tự làm được"] }
export function apVatLieu(A, loai, kho, khoTam, ghi) {
  const ap = [], chua = new Set(), ys = docY(ghi), day = loai === "re" || loai === "led" ? "2mm" : "3mm";
  const lien = (y) => /\b(mica|alu|inox\d*|decal|fomex|in|uv|noi|son|van go)\b/.test(tach(y.goc).join(" "));
  const nens = [];
  for (const y of ys) {
    const vl = y.ho || y.mau.size || y.ma; let xong = false;
    if (y.ko) { if (vl || lien(y)) chua.add(y.goc); continue; }
    const laNen = y.phan.includes("nen") || (!y.phan.length && (y.ho === "alu" || y.ho === "inox"));
    if (laNen) {
      if (!y.mau.size && !y.ma) { if (lien(y) && !y.ho) chua.add(y.goc); continue; } // "nền alu": đủ để chọn loại biển, không nói màu
      const ho = y.ho || (loai === "trung_inox" || loai === "led" ? "inox" : "alu"), hop = loai === "led" ? ho !== "mica" : ho === (loai === "trung_inox" ? "inox" : "alu");
      const theoMa = y.ma && (khoTam || []).find((t) => norm(t).replace(/[\s-]/g, "").includes(norm(y.ma).replace(/-/g, "")));
      let t = theoMa ? tenTam(theoMa) : ""; if (!t || !norm(t).startsWith(ho)) t = chonTam(y, ho, nenList(khoTam), "");
      if (hop && t) { nens.push({ t, y }); xong = true; }
    } else if (y.phan.length && y.phan.every((p) => p === "so" || p === "chu") && y.ho) {
      const t = y.uv ? (y.ho === "mica" && [...y.mau].every((m) => m === "trang") ? `Mica trắng ${y.day || day} + in UV` : "") : chonTam(y, y.ho, matList(kho, loai, khoTam), y.ho === "mica" ? day : "");
      if (t) {
        const so = y.phan.includes("so"), chu = y.phan.includes("chu"); let n = 0;
        for (const e of A.els) if ((so && e.isNumber) || (chu && e.kind === "text" && !e.isNumber)) { e.nhom = "noi"; e.mat = t; if (loai !== "re" && !e.dem) e.dem = "3"; n++; }
        if (n) { ap.push(`${so && chu ? "Số và chữ" : so ? "Số nhà" : "Chữ"} → ${t}`); xong = true; }
      }
    }
    if (!xong && (vl || lien(y))) chua.add(y.goc);
  }
  if (new Set(nens.map((n) => n.t)).size === 1) { A.nenMat = nens[0].t; ap.unshift(`Nền → ${nens[0].t}${nens[0].y.ma ? ` (mã ${nens[0].y.ma})` : ""}`); }
  else for (const n of nens) chua.add(n.y.goc); // 2 nền khác nhau: không tự quyết
  return { ap, chua: [...chua] };
}
