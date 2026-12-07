// Thống kê bóc tách + tiến độ xưởng, tính từ nhánh tiến độ antam/boctach/tiendo (mỗi bước có {at, by}).
// ten = "" → cả xưởng; ten = "Minh" → chỉ việc của người đó (quyền "xem thống kê của mình").
import { catOf, keyOf } from "./tiendo.js";

const ts = (s) => (s && s.at ? Date.parse(s.at) : NaN);
const ngayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const tb = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function thongKe(td, orders = [], { tu, den = Date.now(), ten = "" } = {}) {
  const trong = (t) => t >= tu && t <= den, cua = (s) => !ten || (s && s.by === ten);
  const taoOf = new Map(orders.map((o) => [keyOf(o), Date.parse(o.createdAt || o.date)]));
  const kpi = { bt: 0, gui: 0, nhan: 0, file: 0, kcs: 0 }, gioBT = [], gioSX = [], nguoi = {}, ngay = {};
  const ng = (n) => (nguoi[n || "?"] ||= { ten: n || "?", bt: 0, gioBT: [], gui: 0, nhan: 0, file: 0, kcs: 0 });
  const nd = (t) => (ngay[ngayKey(t)] ||= { bt: 0, file: 0, kcs: 0 });
  for (const [k, t] of Object.entries(td || {})) {
    if (!t) continue;
    const s3 = ts(t.s3), s4 = ts(t.s4), s5 = ts(t.s5), s6 = ts(t.s6);
    if (trong(s3) && cua(t.s3)) {
      kpi.bt++; nd(s3).bt++; const p = ng(t.s3.by); p.bt++;
      const bd = ts(t.s2); if (bd <= s3) p.gioBT.push((s3 - bd) / 36e5);
      const tao = taoOf.get(k); if (tao <= s3) gioBT.push((s3 - tao) / 36e5);
    }
    if (trong(s4) && cua(t.s4)) { kpi.gui++; ng(t.s4.by).gui++; }
    if (trong(s5) && cua(t.s5)) { kpi.nhan++; ng(t.s5.by).nhan++; }
    if (trong(s6) && cua(t.s6)) { kpi.kcs++; nd(s6).kcs++; ng(t.s6.by).kcs++; if (s4 <= s6) gioSX.push((s6 - s4) / 36e5); }
    for (const f of catOf(t).files) { const a = ts(f.ok); if (trong(a) && cua(f.ok)) { kpi.file++; nd(a).file++; ng(f.ok.by).file++; } }
  }
  const ds = Object.values(nguoi).map((p) => ({ ...p, gioBT: tb(p.gioBT) })).sort((a, b) => b.bt + b.file - (a.bt + a.file) || a.ten.localeCompare(b.ten, "vi"));
  const days = []; for (let t = tu; t <= den; t += 864e5) { const k = ngayKey(t); days.push({ d: k, ...(ngay[k] || { bt: 0, file: 0, kcs: 0 }) }); }
  if (days.length && days.at(-1).d !== ngayKey(den)) days.push({ d: ngayKey(den), ...(ngay[ngayKey(den)] || { bt: 0, file: 0, kcs: 0 }) });
  return { kpi, gioBT: tb(gioBT), gioSX: tb(gioSX), nguoi: ds, ngay: days };
}
// đầu ngày (giờ máy) cách đây n ngày — "hôm nay" = n 0
export const dauNgay = (n, now = Date.now()) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d.getTime(); };
