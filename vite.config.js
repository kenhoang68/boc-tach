// Build tĩnh cho GitHub Pages: đường dẫn tương đối, wasm MuPDF đi kèm site (không dùng CDN).
import { defineConfig } from "vite";
export default defineConfig({
  root: "site",
  base: "./",
  publicDir: false,
  build: { outDir: "../dist", emptyOutDir: true, target: "esnext", assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
  worker: { format: "es" },
});
