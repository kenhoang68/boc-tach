# Bóc Tách Lớp Biển — An Tâm Decor

App web chạy 100% trên trình duyệt: thả file thiết kế .ai/.pdf, chọn loại biển, gán nhóm chi tiết, xuất gói .zip
(file cắt DXF đã xếp phôi, file in UV TIF CMYK + Spot trắng, phiếu bóc tách, ảnh mô phỏng).

- `site/` — mã nguồn (index.html, `app/` bộ máy + Web Worker, `lib/` mupdf/clipper/jszip kèm sẵn)
- `npm run dev` — chạy thử · `npm run build` — build ra `dist/` · `npm test` — test Node với file mẫu
- File mẫu test (không đưa lên git): `tests/fixtures/loan.ai`, `chinh.ai`, `in mau .tif`
- Đẩy lên nhánh `main` → GitHub Actions tự build và đăng GitHub Pages.
