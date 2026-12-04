# Gambit

**Think deeper. Play smarter.**

Gambit is a local-first chess study and analysis platform designed to turn chess books, PDFs, and screenshots into interactive positions and study workflows.

## Current Milestone: Gambit Capture (v0.1)
- Paste (`Ctrl+V`), upload, or drag-and-drop chess diagram screenshots
- Client-side board detection and piece recognition to FEN
- Interactive manual correction and position metadata editing
- Chess.com-compatible PGN export

## Documentation
- [`docs/architecture.md`](docs/architecture.md) — codebase map, design decisions, and the reasoning behind them
- [`docs/phase1-spike-report.md`](docs/phase1-spike-report.md) — vision engine audit and benchmark results
- [`benchmarks/README.md`](benchmarks/README.md) — test dataset rules

## Status
- [ ] Phase 1: Vision engine spike & benchmark (`docs/phase1-spike-report.md`)
- [ ] Phase 2: Domain model, validation & interactive board editor
- [ ] Phase 3: Capture pipeline & manual crop fallback
- [ ] Phase 4: UX polish & error recovery
