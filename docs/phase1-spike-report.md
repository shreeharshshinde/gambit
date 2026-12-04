# Phase 1 Spike Report: `fenshot` & Browser Vision Evaluation

## 1. Dependency & License Audit
- **Package:** `fenshot` (version: TBD)
- **License (code + model weights):** TBD
- **Bundle Footprint:** Model `.onnx` (TBD MB) + `onnxruntime-web` `.wasm` (TBD MB)
- **Per-square confidence exposed?** Yes / No
- **Web Worker / OffscreenCanvas compatible?** Yes / No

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
