// Mở mô hình AI phóng ảnh (Real-ESRGAN anime ×4, ~2,5MB) bằng onnxruntime-web — chỉ tải khi bấm "Làm nét ảnh".
// Có WebGPU (card màn hình) thì chạy GPU, không thì chạy CPU (chậm hơn).
let ai = null;
export async function moAI() {
  if (ai) return ai;
  const ort = await import("../lib/ort/ort.min.mjs");
  // ghi rõ từng file để bản build (Vite) mang theo
  ort.env.wasm.wasmPaths = { mjs: new URL("../lib/ort/ort-wasm-simd-threaded.jsep.mjs", import.meta.url).href, wasm: new URL("../lib/ort/ort-wasm-simd-threaded.jsep.wasm", import.meta.url).href };
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const model = new URL("../lib/ort/anime4x.onnx", import.meta.url).href;
  let s, ep = "webgpu";
  try { if (!self.navigator?.gpu) throw 0; s = await ort.InferenceSession.create(model, { executionProviders: ["webgpu"] }); }
  catch (e) { ep = "wasm"; s = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] }); }
  ai = { ep, chay: async (inp, w, h) => (await s.run({ input: new ort.Tensor("float32", inp, [1, 3, h, w]) })).output.data };
  return ai;
}
