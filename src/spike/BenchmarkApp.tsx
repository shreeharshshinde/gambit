import { useCallback, useMemo, useRef, useState } from 'react'
import { createFenshotEngine } from '../core/vision/adapters/fenshotAdapter'
import type { RecognitionEngine, RecognitionResult } from '../core/vision/types'
import {
  aggregateCategory,
  evaluateSample,
  type CategoryMetrics,
  type Manifest,
  type ManifestSample,
  type SampleEval,
} from './evaluator'

/**
 * Temporary Phase 1 benchmark harness. No styling libraries — plain
 * semantic HTML with minimal inline styles. Deleted after the spike
 * decision (see docs/architecture.md, D-series ledger).
 */

interface SampleRun extends SampleEval {
  sample: ManifestSample
  result: RecognitionResult | null
  error: string | null
  thumbnailUrl: string | null
}

const CATEGORY_LABELS: Record<string, string> = {
  digital: 'Digital Platforms',
  book_pdfs: 'Book PDFs',
  scans: 'Scans & Photos',
  edge_cases: 'Stress / Edge Cases',
}

export default function BenchmarkApp() {
  const [manifest, setManifest] = useState<Manifest | null>(null)
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [warming, setWarming] = useState(false)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [runs, setRuns] = useState<SampleRun[]>([])
  const [copied, setCopied] = useState(false)
  const [engineName, setEngineName] = useState('fenshot')
  const engineRef = useRef<RecognitionEngine | null>(null)

  const engine = () => {
    if (engineRef.current === null) {
      engineRef.current = createFenshotEngine()
      setEngineName(engineRef.current.name)
    }
    return engineRef.current
  }

  const loadManifest = useCallback(async () => {
    setManifestError(null)
    setRuns([])
    try {
      const res = await fetch('/benchmarks/manifest.json')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const m: Manifest = await res.json()
      setManifest(m)
    } catch (err) {
      setManifest(null)
      setManifestError(
        err instanceof Error ? err.message : 'Failed to load manifest',
      )
    }
  }, [])

  const warmUp = useCallback(async () => {
    const e = engine()
    e.warmUp() // fire-and-forget: async wasm + model fetch/compile
    setWarming(true)
    // The engine exposes no completion signal; settle for a fixed
    // window so the first recognize() in the run is warm.
    await new Promise((r) => setTimeout(r, 2000))
    setWarming(false)
  }, [])

  const runBenchmark = useCallback(async () => {
    if (!manifest || running) return
    setRunning(true)
    setProgress(0)
    const results: SampleRun[] = []

    for (let i = 0; i < manifest.samples.length; i++) {
      const sample = manifest.samples[i]
      let result: RecognitionResult | null = null
      let error: string | null = null
      let durationMs = 0

      try {
        const imgRes = await fetch(`/benchmarks/images/${sample.file}`)
        if (!imgRes.ok) throw new Error(`Image fetch failed: HTTP ${imgRes.status}`)
        const blob = await imgRes.blob()
        result = await engine().recognize(blob)
        durationMs = result?.durationMs ?? 0
      } catch (err) {
        error = err instanceof Error ? err.message : String(err)
      }

      const evaluation = evaluateSample(
        sample,
        result
          ? {
              placement: result.placement,
              rawPlacement: result.rawPlacement,
              orientation: result.orientation,
            }
          : null,
        durationMs,
      )

      results.push({
        ...evaluation,
        sample,
        result,
        error,
        thumbnailUrl: `/benchmarks/images/${sample.file}`,
      })
      setProgress(i + 1)
      // Let the browser paint progress between samples.
      await new Promise((r) => requestAnimationFrame(() => r(null)))
    }

    setRuns(results)
    setRunning(false)
  }, [manifest, running])

  const categoryRows: CategoryMetrics[] = useMemo(() => {
    const cats = ['digital', 'book_pdfs', 'scans', 'edge_cases']
    return cats.map((cat) =>
      aggregateCategory(
        cat,
        runs.filter((r) => r.sample.category === cat),
      ),
    )
  }, [runs])

  const failures = useMemo(
    () => runs.filter((r) => !r.exactBoard || r.error),
    [runs],
  )

  const copyReport = useCallback(async () => {
    const report = {
      generatedAt: new Date().toISOString(),
      engine: engineName,
      // Cold-start proxy: latency of the first sample in this run
      // (when the engine was not warmed up first).
      firstSampleMs: runs[0]?.durationMs ?? null,
      categories: categoryRows,
      samples: runs.map((r) => ({
        id: r.sample.id,
        category: r.sample.category,
        file: r.sample.file,
        expectedPlacement: r.sample.groundTruthPlacement,
        expectedOrientation: r.sample.expectedOrientation,
        predictedPlacement: r.result?.placement ?? null,
        detected: r.detected,
        exactBoard: r.exactBoard,
        squareErrors: r.squareErrors,
        recognitionErrors: r.recognitionErrors,
        orientationFlip: r.orientationFlip,
        orientationCorrect: r.orientationCorrect,
        minConfidence: r.result?.minConfidence ?? null,
        reliable: r.result?.reliable ?? null,
        durationMs: r.durationMs,
        error: r.error,
      })),
    }
    await navigator.clipboard.writeText(JSON.stringify(report, null, 2))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }, [categoryRows, runs, engineName])

  const hasRuns = runs.length > 0

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <h1>Gambit Vision Benchmark</h1>
      <p style={{ color: '#555' }}>
        Phase 1 spike harness — {manifest ? `${manifest.samples.length} samples in manifest` : 'manifest not loaded'}
      </p>

      <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
        <button type="button" onClick={loadManifest}>Load Manifest</button>
        <button
          type="button"
          onClick={warmUp}
          disabled={!manifest || warming}
        >
          {warming ? 'Warming… (~2s)' : 'Warm Up Engine'}
        </button>
        <button
          type="button"
          onClick={runBenchmark}
          disabled={!manifest || running}
        >
          {running ? `Running… ${progress}/${manifest?.samples.length ?? 0}` : 'Run Benchmark'}
        </button>
        {hasRuns && (
          <button type="button" onClick={copyReport}>
            {copied ? 'Copied!' : 'Copy Report JSON'}
          </button>
        )}
      </div>

      {manifestError && (
        <p style={{ color: '#b00' }}>Manifest error: {manifestError}</p>
      )}

      {hasRuns && (
        <section>
          <h2>Category Metrics</h2>
          <table style={{ borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr>
                {['Category', 'Samples', 'Detected %', 'Exact Board %', 'Mean Sq Err (fails)', 'Orientation %', 'Avg Latency (ms)'].map((h) => (
                  <th key={h} style={{ border: '1px solid #ccc', padding: '4px 10px', textAlign: h === 'Category' ? 'left' : 'right' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categoryRows.map((row) => (
                <tr key={row.category}>
                  <td style={{ border: '1px solid #ccc', padding: '4px 10px' }}>
                    {CATEGORY_LABELS[row.category] ?? row.category}
                  </td>
                  {[
                    row.samples,
                    fmtPct(row.detectionRate),
                    fmtPct(row.exactBoardRate),
                    row.meanSquareErrorsOnFails === null ? '—' : row.meanSquareErrorsOnFails.toFixed(2),
                    fmtPct(row.orientationRate),
                    row.avgLatencyMs.toFixed(1),
                  ].map((v, i) => (
                    <td key={i} style={{ border: '1px solid #ccc', padding: '4px 10px', textAlign: 'right' }}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {hasRuns && failures.length > 0 && (
        <section>
          <h2>Failure Inspector ({failures.length})</h2>
          {failures.map((r) => (
            <article
              key={r.sample.id}
              style={{ display: 'flex', gap: 16, padding: 12, borderTop: '1px solid #ddd' }}
            >
              <img
                src={r.thumbnailUrl ?? ''}
                alt={r.sample.id}
                width={140}
                style={{ border: '1px solid #ccc', objectFit: 'contain' }}
              />
              <div style={{ fontSize: 13, minWidth: 0 }}>
                <strong>{r.sample.id}</strong>{' '}
                <span style={{ color: '#777' }}>({r.sample.category})</span>
                {r.error && <div style={{ color: '#b00' }}>Error: {r.error}</div>}
                {r.sample.groundTruthPlacement === null ? (
                  <div>Non-chess image — expected clean rejection; {r.result ? 'engine falsely detected a board' : 'correctly rejected'}</div>
                ) : (
                  <>
                    <div>
                      Expected: <code>{r.sample.groundTruthPlacement}</code>
                    </div>
                    <div>
                      Predicted: <code>{r.result?.placement ?? 'null (no board)'}</code>
                    </div>
                    {r.orientationFlip && (
                      <div style={{ color: '#a60' }}>
                        Pure orientation flip — recognition perfect, orientation call wrong.
                      </div>
                    )}
                  </>
                )}
                <div>
                  {r.result
                    ? `minConfidence ${r.result.minConfidence.toFixed(3)} · reliable=${String(r.result.reliable)} · ${r.durationMs.toFixed(0)} ms`
                    : '—'}
              </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {hasRuns && failures.length === 0 && (
        <p style={{ color: 'green' }}>All samples passed. 🎯</p>
      )}
    </main>
  )
}

function fmtPct(v: number): string {
  return `${v.toFixed(1)}%`
}
