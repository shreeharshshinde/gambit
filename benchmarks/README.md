# Benchmark Dataset

Test images for evaluating chess board recognition. **All raw images are local-only and gitignored** (repo bloat + copyright concerns). Only `manifest.json` is committed.

## Categories

- `digital/` — Screenshots from chess platforms (Chess.com, Lichess, etc.)
- `book_pdfs/` — Diagram crops extracted from chess books and PDFs
- `scans/` — Physical scans and photos of printed boards
- `edge_cases/` — Stress tests: partial boards, extreme perspective, low contrast, non-chess images (for false-positive checks)

## Collection Rules

1. Record every sample in `manifest.json` with a unique `id`, category, and ground-truth piece placement (board part of FEN).
2. Note the source and license status in `notes` for anything not your own material.
3. Include the expected board orientation when known.
4. Non-chess images (negative samples) go in `edge_cases/` with `groundTruthPlacement: null`.

## Results

Benchmark run outputs go to `benchmarks/results/` (gitignored, `*.json`). Summaries land in `docs/phase1-spike-report.md`.
