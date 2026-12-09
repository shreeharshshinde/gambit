/**
 * FEN diff evaluator for the Phase 1 spike benchmark.
 *
 * Pure functions, no DOM — trivially unit-testable and shared by the
 * browser harness and any future Node-side regression script.
 */

/** A single manifest entry. */
export interface ManifestSample {
  id: string
  file: string
  category: 'digital' | 'book_pdfs' | 'scans' | 'edge_cases'
  /** Board-only FEN placement (ranks 8..1), or null for non-chess images. */
  groundTruthPlacement: string | null
  /** 'none' for non-chess images (orientation is meaningless). */
  expectedOrientation: 'white' | 'black' | 'none'
  notes?: string
}

export interface Manifest {
  version: string
  samples: ManifestSample[]
}

const EMPTY = '.'

/**
 * Expand a FEN placement string into a 64-element array, index 0 =
 * a8 (rank 8, file a), in reading order — matching FEN's rank-8-first
 * convention. Digits 1..8 become that many empty squares; anything
 * else (e.g. '/') throws.
 */
export function expandPlacement(placement: string): string[] {
  const squares: string[] = []
  for (const ch of placement) {
    if (ch === '/') continue
    if (ch >= '1' && ch <= '8') {
      for (let i = 0; i < Number(ch); i++) squares.push(EMPTY)
    } else if (isPieceChar(ch)) {
      squares.push(ch)
    } else {
      throw new Error(`Invalid FEN placement character: ${JSON.stringify(ch)}`)
    }
  }
  if (squares.length !== 64) {
    throw new Error(
      `FEN placement expands to ${squares.length} squares, expected 64: ${placement}`,
    )
  }
  return squares
}

function isPieceChar(ch: string): boolean {
  return 'KQRBNPkqrbnp'.includes(ch)
}

/**
 * Rotate a 64-square array 180 degrees: reverses both files and
 * ranks. Used to distinguish a piece-recognition error from a pure
 * orientation flip (engine read a black-at-bottom board as white).
 */
export function rotate180(squares: string[]): string[] {
  return [...squares].reverse()
}

/** Rotate a FEN placement string 180 degrees. */
export function rotatePlacement180(placement: string): string {
  return collapsePlacement(rotate180(expandPlacement(placement)))
}

/** Compress a 64-square array back into a FEN placement string. */
export function collapsePlacement(squares: string[]): string {
  const ranks: string[] = []
  for (let r = 0; r < 8; r++) {
    let rank = ''
    let empties = 0
    for (let f = 0; f < 8; f++) {
      const sq = squares[r * 8 + f]
      if (sq === EMPTY) {
        empties++
      } else {
        if (empties > 0) {
          rank += String(empties)
          empties = 0
        }
        rank += sq
      }
    }
    if (empties > 0) rank += String(empties)
    ranks.push(rank)
  }
  return ranks.join('/')
}

/** Square-level Hamming distance between two expanded boards (0..64). */
export function hamming(a: string[], b: string[]): number {
  let d = 0
  for (let i = 0; i < 64; i++) if (a[i] !== b[i]) d++
  return d
}

export interface SampleEval {
  /** Whether a board was detected at all (recognize() non-null). */
  detected: boolean
  /** The orientation-resolved read is a piece-perfect match for the
   * ground truth (for non-chess images: a clean null rejection). */
  exactBoard: boolean
  /** Errors of the FINAL (orientation-resolved) board vs truth,
   * 0..64. Null when nothing was detected. */
  squareErrors: number | null
  /** Orientation-invariant piece-recognition error: the white-at-bottom
   * raw read vs the better of truth / 180°-rotated truth. Distinguishes
   * "pieces wrong" from "orientation call wrong". Null when undetected. */
  recognitionErrors: number | null
  /** Pieces were read perfectly but the orientation-resolved board
   * still misses — i.e. a pure orientation failure, not recognition. */
  orientationFlip: boolean
  /** Orientation call matches the expected one. */
  orientationCorrect: boolean
  durationMs: number
}

/**
 * Compare a predicted read against ground truth.
 *
 * `rawPlacement` is the engine's white-at-bottom read; `placement` is
 * the orientation-resolved board the user would actually see. Piece
 * recognition is scored orientation-invariantly (min over the truth and
 * its 180° rotation) so a flipped board doesn't look like 32 wrong
 * pieces; `squareErrors` scores the final board as delivered.
 */
export function evaluateSample(
  sample: ManifestSample,
  prediction: {
    placement: string
    rawPlacement: string
    orientation: 'white' | 'black'
  } | null,
  durationMs: number,
): SampleEval {
  const truth = sample.groundTruthPlacement

  // Non-chess image: success is recognize() returning null.
  if (truth === null) {
    const cleanReject = prediction === null
    return {
      detected: !cleanReject,
      exactBoard: cleanReject,
      squareErrors: cleanReject ? 0 : null,
      recognitionErrors: cleanReject ? 0 : null,
      orientationFlip: false,
      orientationCorrect: cleanReject,
      durationMs,
    }
  }

  if (prediction === null) {
    return {
      detected: false,
      exactBoard: false,
      squareErrors: null,
      recognitionErrors: null,
      orientationFlip: false,
      orientationCorrect: false,
      durationMs,
    }
  }

  const truthSquares = expandPlacement(truth)
  const truthRotated = rotate180(truthSquares)
  const readSquares = expandPlacement(prediction.rawPlacement)
  const resolvedSquares = expandPlacement(prediction.placement)

  // Piece-recognition quality, blind to orientation.
  const recognitionErrors = Math.min(
    hamming(readSquares, truthSquares),
    hamming(readSquares, truthRotated),
  )

  // Final-board quality, as the user would see it.
  const squareErrors = hamming(resolvedSquares, truthSquares)

  return {
    detected: true,
    exactBoard: squareErrors === 0,
    squareErrors,
    recognitionErrors,
    orientationFlip: recognitionErrors === 0 && squareErrors > 0,
    orientationCorrect: prediction.orientation === sample.expectedOrientation,
    durationMs,
  }
}

/** Aggregate metrics for one bucket of samples. */
export interface CategoryMetrics {
  category: string
  samples: number
  /** Board detected at all (recognize() non-null). */
  detectionRate: number
  /** 0-error boards at the expected orientation. */
  exactBoardRate: number
  /** Mean square errors across failed boards (orientation-invariant). */
  meanSquareErrorsOnFails: number | null
  /** Orientation call matches expectedOrientation. */
  orientationRate: number
  avgLatencyMs: number
}

export function aggregateCategory(
  category: string,
  evals: SampleEval[],
): CategoryMetrics {
  const n = evals.length
  if (n === 0) {
    return {
      category,
      samples: 0,
      detectionRate: 0,
      exactBoardRate: 0,
      meanSquareErrorsOnFails: null,
      orientationRate: 0,
      avgLatencyMs: 0,
    }
  }
  const detected = evals.filter((e) => e.detected)
  const fails = evals.filter((e) => !e.exactBoard)
  const failErrors = fails
    .map((e) => e.recognitionErrors)
    .filter((v): v is number => v !== null)

  return {
    category,
    samples: n,
    detectionRate: pct(detected.length, n),
    exactBoardRate: pct(evals.filter((e) => e.exactBoard).length, n),
    meanSquareErrorsOnFails:
      failErrors.length > 0
        ? failErrors.reduce((a, b) => a + b, 0) / failErrors.length
        : null,
    orientationRate: pct(evals.filter((e) => e.orientationCorrect).length, n),
    avgLatencyMs: evals.reduce((a, e) => a + e.durationMs, 0) / n,
  }
}

function pct(part: number, total: number): number {
  return total === 0 ? 0 : (part / total) * 100
}
