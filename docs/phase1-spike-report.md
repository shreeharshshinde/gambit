# Phase 1 Spike Report: `fenshot` & Browser Vision Evaluation

## 1. Dependency & License Audit
- **Package:** `@scoriiu/fenshot` (version: **0.1.6**, MIT)
- **License (code + model weights):** Code MIT (`node_modules/@scoriiu/fenshot/LICENSE`). Tile extraction is a port of `getChessTilesGray` from Elucidation/tensorflow_chessbot (MIT); model weights (`chess-tiles-v2.onnx`) ship inside the npm package under MIT. The classifier is trained on a synthetic corpus (lichess + chess.com piece sets/themes, procedural flat boards, book-diagram hatch boards) with screenshot degradations baked in.
- **Bundle Footprint:** Model `.onnx` **1,289,483 bytes (~1.3 MB)** + `onnxruntime-web` `ort-wasm-simd-threaded.wasm` **14,848,852 bytes (~14.2 MB)** (`ort-wasm-simd-threaded.mjs` 24,738 bytes). Assets synced to `public/models/` and `public/ort/` via `npm run sync-assets` (also runs as `postinstall`); both gitignored, verified served with **200 OK** by the Vite dev server.
- **Peer dep:** `onnxruntime-web` `>=1.17.0` (dev-tested at 1.26.0); installed **1.31.1**.
- **Per-square confidence exposed?** **Yes.** `RecognitionResult` carries `confidences: number[]` (per-tile argmax confidence, A1..H8 order, 13 classes `'1KQRBNPkqrbnp'`), plus `minConfidence` / `meanConfidence`. `BoardScanResult` adds `corners`, `reliable` (`minConfidence` < `CONFIDENCE_FLOOR = 0.7`), and `plausible` (exactly one king per side — detector false-positive guard for whole-page scans).
- **Web Worker / OffscreenCanvas compatible?** **Partially.** `recognizer.recognize()` internally rasterizes via `document.createElement("canvas")`, so the high-level API is main-thread-only. However `recognizeGray(gray, classify)` is platform-independent (no canvas, no ONNX), and `recognize` accepts `HTMLImageElement | ImageBitmap | File | Blob`. A worker path is feasible: rasterize with `OffscreenCanvas`, call `recognizeGray` with an injected tile classifier. Verdict deferred to Task 1.5 latency measurements.
- **Notable API details for the adapter:**
  - `createRecognizer({ modelUrl: '/models/chess-tiles-v2.onnx', wasmPaths: '/ort/' })` (or `{ mjs, wasm }` exact URLs for bundlers).
  - `recognize()` resolves `null` when no board-like structure is found.
  - `resolveOrientation(placement)` uses pawn-advance direction; ties (pawnless) keep the white-at-bottom read and leave the flip to the user.
  - `warmUp()` eagerly fetches + compiles wasm and model; idempotent, failures swallowed.

## 2. Benchmark Results
| Category | Samples | Board Detected (%) | Exact Board (%) | Mean Sq. Errors (on fails) | Orientation Acc (%) | Avg Latency (ms) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Digital Platforms | 0 | - | - | - | - | - |
| Book PDFs | 0 | - | - | - | - | - |
| Scans & Photos | 0 | - | - | - | - | - |
| Stress / Edge Cases | 0 | - | - | - | - | - |

- **Cold Start (`warmUp()`):** TBD ms
- **False Positives (non-chess images):** TBD

## 3. Failure-Mode Analysis & OpenCV.js Decision
- **Localization failures:** 
- **Perspective/contrast failures:** 
- **Piece classification failures:** 
- **OpenCV.js Verdict:** Include / Defer (rationale)

## 4. Go / No-Go Decision for Phase 2
- [ ] Recognition engine validated
- [ ] `RecognitionEngine` TypeScript contract finalized
