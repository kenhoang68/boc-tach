anime4x.onnx: Real-ESRGAN realesr-animevideov3 (xinntao/Real-ESRGAN v0.2.5.0, giấy phép BSD-3-Clause),
đổi từ .pth sang ONNX (opset 13): vào [1,3,h,w] RGB 0..1 → ra [1,3,4h,4w].
ort.*: onnxruntime-web 1.31.1 (MIT) — bản ort.min (WebGPU + WASM), tự lùi về WASM (CPU) nếu máy không có WebGPU.
