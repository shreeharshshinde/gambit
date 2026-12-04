import {
  createRecognizer,
  resolveOrientation,
  type Recognizer,
} from '@scoriiu/fenshot';
import type {
  BoardOrientation,
  RecognitionEngine,
  RecognitionResult,
  RecognitionSource,
} from '../types';

/**
 * `@scoriiu/fenshot` adapter — the only module in the codebase that
 * imports the concrete engine package. Swapping or adding an engine
 * (e.g. a future ONNX export of chessimg2pos) means implementing
 * `RecognitionEngine` elsewhere; no UI code changes.
 */

const MODEL_URL = '/models/chess-tiles-v2.onnx';
const WASM_PATHS = '/ort/';

export class FenshotAdapter implements RecognitionEngine {
  readonly name = 'fenshot';

  private recognizer: Recognizer | null = null;

  private getRecognizer(): Recognizer {
    // createRecognizer is synchronous and cheap; the heavy lifting
    // (wasm fetch + model compile) is deferred to the first recognize
    // call or to warmUp().
    this.recognizer ??= createRecognizer({
      modelUrl: MODEL_URL,
      wasmPaths: WASM_PATHS,
    });
    return this.recognizer;
  }

  warmUp(): void {
    try {
      this.getRecognizer().warmUp();
    } catch {
      // warmUp is advisory: a miss just costs first-scan latency.
    }
  }

  async recognize(source: RecognitionSource): Promise<RecognitionResult | null> {
    const recognizer = this.getRecognizer();
    const start = performance.now();
    const result = await recognizer.recognize(source);
    const durationMs = performance.now() - start;

    if (result === null) return null;

    // `recognize` may downscale large sources before detecting; corners
    // are measured in the (possibly downscaled) frame whose size is
    // reported in `result.frame`. Normalizing by the frame maps the
    // box back onto the original image, proportionally.
    const frame = result.frame;
    const x0 = frame ? result.corners.x0 / frame.width : 0;
    const y0 = frame ? result.corners.y0 / frame.height : 0;
    const x1 = frame ? result.corners.x1 / frame.width : 1;
    const y1 = frame ? result.corners.y1 / frame.height : 1;

    const resolved = resolveOrientation(result.placement);

    return {
      rawPlacement: result.placement,
      placement: resolved.placement,
      orientation: resolved.orientation,
      meanConfidence: result.meanConfidence,
      minConfidence: result.minConfidence,
      reliable: result.reliable,
      corners: {
        topLeft: { x: x0, y: y0 },
        topRight: { x: x1, y: y0 },
        bottomRight: { x: x1, y: y1 },
        bottomLeft: { x: x0, y: y1 },
      },
      durationMs,
    };
  }
}

export function createFenshotEngine(): RecognitionEngine {
  return new FenshotAdapter();
}

// Keep BoardOrientation referenced so the type re-export stays honest.
export type { BoardOrientation };
