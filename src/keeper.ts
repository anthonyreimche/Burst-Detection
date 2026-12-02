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

/** A frame as the suggestion weighs it: its score and the person's say on it. */
export interface Candidate {
  id: string;
  score: number;
  rating: number;
  flag: FlagStatus;
}

/** What decided a suggestion: the person's pick, their top rating, or the score alone. */
export type KeeperReason = "pick" | "rating" | "score";

/** A frame the person rejected is never suggested while another remains. Then their own say first (a pick, then the top rating), then the best score; earlier frames win ties. */
export function rankKeeper(frames: readonly Candidate[]): { id: string; reason: KeeperReason } {
  const kept = frames.filter((f) => f.flag !== "reject");
  const candidates = kept.length > 0 ? kept : frames;
  const picked = candidates.filter((f) => f.flag === "pick");
  const topRating = Math.max(0, ...candidates.map((f) => f.rating));
  const reason: KeeperReason = picked.length > 0 ? "pick" : topRating > 0 ? "rating" : "score";
  const pool = reason === "pick" ? picked : reason === "rating" ? candidates.filter((f) => f.rating === topRating) : candidates;
  let keeper = pool[0];
  for (const f of pool) if (f.score > keeper.score) keeper = f;
  return { id: keeper.id, reason };
}

export function pickKeeper(frames: readonly Candidate[]): string {
  return rankKeeper(frames).id;
}

export function chooseKeeper(frames: readonly Measured[]): string {
  const scores = frameScores(frames);
  return pickKeeper(frames.map((f) => ({ id: f.id, score: scores.get(f.id) ?? 0, rating: f.rating, flag: f.flag })));
}
