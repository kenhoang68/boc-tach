// Build tĩnh cho GitHub Pages: đường dẫn tương đối, wasm MuPDF đi kèm site (không dùng CDN).
import { defineConfig } from "vite";
export default defineConfig({
  root: "site",
  base: "./",
  publicDir: false,
  build: { outDir: "../dist", emptyOutDir: true, target: "esnext", assetsInlineLimit: 0, chunkSizeWarningLimit: 4000,
    rollupOptions: { input: { main: "site/index.html", cauxe: "site/cauxe.html" } } }, // 2 sản phẩm: biển + cầu dắt xe
  worker: { format: "es" },
});
