import BenchmarkApp from './spike/BenchmarkApp'

/**
 * Phase 1: the app root temporarily hosts the vision benchmark
 * harness. Replaced by the real Gambit Capture UI in Phase 2.
 * See docs/architecture.md ("src/spike is disposable").
 */
function App() {
  return <BenchmarkApp />
}

export default App
