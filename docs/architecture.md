# Gambit Architecture & Decisions Log

A plain-language map of the codebase and the reasoning behind its
structure, so anyone (including future you) can orient quickly. This
document records *what* exists and *why* it is that way, in the order
the decisions were made.

---

## 1. Foundation (pre-Phase 1 baseline)

**What:** Vite 8 + React 19 + TypeScript scaffold, `.nvmrc` pinned to
`v22.22.2` (current LTS), directory skeleton for Phase 1, COOP/COEP
dev-server headers, asset-and-copyright-aware `.gitignore`.

**Why:**
- Vite + React + TS is the boring, fast default for a client-side
  tool; no exotic build machinery to fight during a spike.
- `.nvmrc` keeps the toolchain identical across machines and CI.
- UI styling dependencies (`tailwindcss`, `shadcn/ui`,
  `react-chessboard`) are deliberately **deferred to Phase 2** so the
  Phase 1 spike stays uncluttered and fast to install.
- `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy`
  headers are set in `vite.config.ts` from day one because
  multi-threaded WASM (`onnxruntime-web`) needs `SharedArrayBuffer`,
  which requires a cross-origin-isolated page. Setting them later
  would have produced a confusing "works after random change" bug.
- `benchmarks/images/**` is **local-only** (gitignored): the raw test
  images are both large binaries and, for book scans, potentially
  copyrighted. Only the ground-truth `manifest.json` is committed.

## 2. Static vision assets pipeline (Phase 1, Task 1.1)

**What:** `npm run sync-assets` (also a `postinstall` hook) copies
`node_modules/@scoriiu/fenshot/model/chess-tiles-v2.onnx` into
`public/models/` and `onnxruntime-web`'s
`ort-wasm-simd-threaded.{mjs,wasm}` into `public/ort/`. Both
directories are gitignored except `.gitkeep` placeholders.

**Why:**
- The browser must fetch the ONNX model and WASM runtime as plain
  static files — they must be under `public/` for Vite to serve them
  at stable URLs (`/models/…`, `/ort/…`).
- Committing 16 MB of binaries to Git bloats every clone forever;
  a copy-from-`node_modules` script means a fresh `npm install`
  always produces matching, correct-version assets. `postinstall`
  makes this automatic.
- Serving sizes at commit time: model **1,289,483 B (~1.3 MB)**,
  WASM **14,848,852 B (~14.2 MB)**, loader **24,738 B**. (The WASM is
  heavier than the 8–10 MB guess — relevant when comparing against
  OpenCV.js's footprint in the Phase 1 verdict.)
- `vite.config.ts` also excludes `onnxruntime-web` from
  `optimizeDeps` so the dev server pre-bundler does not mangle the
  package's dynamic WASM loading.

## 3. The vision contract (Phase 1, Task 1.2)

**What:**
- `src/core/vision/types.ts` — the engine-agnostic contract:
  `RecognitionEngine` (name, `warmUp()`, `recognize(source)`) and
  `RecognitionResult` (`rawPlacement`, `placement`,
  `orientation`, `meanConfidence`, `minConfidence`, `reliable`,
  `corners`, `durationMs`).
- `src/core/vision/adapters/fenshotAdapter.ts` — the **only** module
  allowed to import `@scoriiu/fenshot`.

**Why:**
- **Adapter seam.** `fenshot` is a spike candidate, not a religion.
  If it underperforms on vintage book fonts, a secondary engine (an
  ONNX export of `chessimg2pos`, say) can be added as another
  `RecognitionEngine` implementation with zero UI changes. UI code
  imports only `types.ts`.
- **Two placements, one result.** `rawPlacement` is how the engine
  read the board (always as if white were at the bottom); `placement`
  is after `resolveOrientation()` (180° rotation when black is at
  the bottom). Keeping both lets the benchmark score *piece
  recognition* (compare raw or its rotation) and *orientation
  detection* separately instead of conflating them.
- **Normalized corners.** fenshot reports corners in the coordinate
  space of a possibly-downscaled detection frame; the adapter divides
  by `result.frame` so `corners` are always 0..1 fractions of the
  source image. The type models four corner *points* even though this
  engine emits an axis-aligned box — headroom for a future
  perspective-warping engine without a breaking contract change.
- **`durationMs` on every result** so latency is measured where it
  happens (main-thread timing, `performance.now()`), feeding the
  Web-Worker verdict in Task 1.5.
- **Known engine limits (from the 1.1 audit):** `recognize()` uses
  `document.createElement("canvas")` internally, so the high-level API
  is main-thread-only; the canvas-free `recognizeGray()` core makes a
  worker path feasible via `OffscreenCanvas` if needed. Per-tile
  confidences ARE exposed (`confidences: number[]`). `resolveOrientation`
  keys off pawn-advance direction, so pawnless positions are
  genuinely undecidable from pixels — it falls back to the
  white-at-bottom read and the UI offers a flip toggle.

## 4. Directory map

```text
benchmarks/
  images/{digital,book_pdfs,scans,edge_cases}/  # local-only test images
  manifest.json        # committed ground truth (id, file, FEN, orientation)
  results/             # local run outputs (gitignored *.json)
docs/
  phase1-spike-report.md   # audit + benchmark results + Go/No-Go
  architecture.md         # this document
public/
  models/  chess-tiles-v2.onnx      # synced from node_modules (gitignored)
  ort/     ort-wasm-simd-threaded.* # synced from node_modules (gitignored)
src/
  core/vision/
    types.ts                       # the contract (import this everywhere)
    adapters/fenshotAdapter.ts     # the only fenshot import
  spike/                           # temporary Phase 1 benchmark harness
```

## 5. Conventions going forward

- Never import a concrete vision package outside
  `src/core/vision/adapters/`.
- Never commit binaries or benchmark images; everything reproducible
  comes from `npm install` (`postinstall` → `sync-assets`).
- Keep `src/spike/` disposable: it is scaffolding for the Phase 1
  decision, not a product surface.
- TypeScript strictness: `tsc -b` must pass; note the root
  `tsconfig.json` is a project-references shell, so check with
  `tsc -p tsconfig.app.json --noEmit` for a fast standalone check.

## 6. Decision ledger

| # | Decision | Rationale (short) | Revisit when |
| --- | --- | --- | --- |
| D1 | Defer UI deps to Phase 2 | lean spike, fast install | Phase 2 starts |
| D2 | Assets copied via `postinstall`, not committed | clone size, version sync | asset set grows |
| D3 | COOP/COEP headers from day one | SharedArrayBuffer for threaded WASM | — |
| D4 | Adapter seam around every engine | engine swap without UI changes | a 2nd engine exists |
| D5 | Raw + resolved placement in result | separate recognition vs orientation scoring | — |
| D6 | Corners normalized 0..1, four points | engine-agnostic geometry | perspective engine lands |
| D7 | fenshot on main thread for now | pending latency data (Task 1.4/1.5) | avg inference > ~200 ms or OpenCV.js added |

*(Entries D5–D7 will be finalized or superseded in
`docs/phase1-spike-report.md` after the benchmark runs.)*
