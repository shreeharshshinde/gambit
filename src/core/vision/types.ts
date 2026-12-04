/**
 * Modular vision contract for Gambit Capture.
 *
 * UI and pipeline code must depend only on these types and the
 * `RecognitionEngine` interface — never on a concrete engine package
 * (`@scoriiu/fenshot` is imported exclusively inside
 * `src/core/vision/adapters/`).
 */

/** Board-relative corner coordinates (axis-aligned bounding box, 0..1). */
export interface BoardCorners {
  topLeft: { x: number; y: number };
  topRight: { x: number; y: number };
  bottomRight: { x: number; y: number };
  bottomLeft: { x: number; y: number };
}

/** Which side of the screen plays the white pieces. */
export type BoardOrientation = 'white' | 'black';

/** Result of a successful board recognition. */
export interface RecognitionResult {
  /** FEN piece-placement field (ranks 8..1), as the engine read it,
   * always normalized as if white were at the bottom. */
  rawPlacement: string;
  /** Placement after orientation resolution (180° rotation applied
   * when the engine determined black is at the bottom). */
  placement: string;
  orientation: BoardOrientation;
  meanConfidence: number;
  minConfidence: number;
  /** False when the engine considers the read untrustworthy
   * (e.g. `minConfidence` below its confidence floor). */
  reliable: boolean;
  corners: BoardCorners;
  /** Wall-clock duration of the recognize call, in milliseconds. */
  durationMs: number;
}

export type RecognitionSource = Blob | File | ImageBitmap | HTMLImageElement;

/** Engine-agnostic recognition engine. */
export interface RecognitionEngine {
  /** Human-readable identifier, for benchmark reporting. */
  readonly name: string;
  /** Eagerly fetch + compile model/runtime so the first scan is
   * near-instant. Idempotent; failures may be swallowed by the
   * implementation (a warmup miss just costs first-scan latency). */
  warmUp(): void;
  /** Scan an image for a chessboard. Resolves `null` when no
   * board-like structure is found. */
  recognize(source: RecognitionSource): Promise<RecognitionResult | null>;
}
