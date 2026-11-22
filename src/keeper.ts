// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The suggested keeper of a burst.

import type { FlagStatus } from "./safelight";

export interface Measured {
  id: string;
  /** Variance of the Laplacian; NaN when the preview couldn't be measured. */
  sharpness: number;
  /** Share of the frame at the top and at the bottom of the brightness range. */
  clipHigh: number;
  clipLow: number;
  rating: number;
  flag: FlagStatus;
}

/** Each blown pixel costs twice what a crushed one does: highlights don't come back. */
const HIGH_CLIP_WEIGHT = 4;
const LOW_CLIP_WEIGHT = 2;
/** However clipped a frame is, it keeps this share of its score, so it still ranks. */
const MAX_PENALTY = 0.9;

/** Sharpness relative to the burst's sharpest frame, less the clipping penalty. */
export function frameScores(frames: readonly Measured[]): Map<string, number> {
  const best = Math.max(0, ...frames.map((f) => (Number.isFinite(f.sharpness) ? f.sharpness : 0)));
  const scores = new Map<string, number>();
  for (const f of frames) {
    if (!Number.isFinite(f.sharpness)) {
      scores.set(f.id, 0);
      continue;
    }
    const relative = best > 0 ? f.sharpness / best : 1;
    const penalty = Math.min(MAX_PENALTY, HIGH_CLIP_WEIGHT * f.clipHigh + LOW_CLIP_WEIGHT * f.clipLow);
    scores.set(f.id, relative * (1 - penalty));
  }
  return scores;
}

/** A frame the person rejected is never suggested while another remains. Then their own say first (a pick, then the top rating), then the best score; earlier frames win ties. */
export function chooseKeeper(frames: readonly Measured[]): string {
  const kept = frames.filter((f) => f.flag !== "reject");
  const candidates = kept.length > 0 ? kept : frames;
  const picked = candidates.filter((f) => f.flag === "pick");
  const topRating = Math.max(0, ...candidates.map((f) => f.rating));
  const pool = picked.length > 0 ? picked : topRating > 0 ? candidates.filter((f) => f.rating === topRating) : candidates;
  const scores = frameScores(frames);
  let keeper = pool[0];
  for (const f of pool) if ((scores.get(f.id) ?? 0) > (scores.get(keeper.id) ?? 0)) keeper = f;
  return keeper.id;
}
