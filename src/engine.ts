// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The scan. It groups the whole catalogue by EXIF alone, which is cheap, then
// measures the stored previews of just the frames that could be in a burst, a
// few at a time, and hands the thread back to the interface as it goes.

import { chooseBursts, collapseCompanions, groupByTime, splitAtSceneChanges, type Frame, type Shot } from "./burst";
import { chooseKeeper, frameScores, type Measured } from "./keeper";
import { frameSay } from "./model";
import type { CatalogPhoto } from "./safelight";
import { signatureDistance, type Analysis } from "./sharpness";
import { cameraKey } from "./time";

/** What the scan reads of a photo. */
export type EnginePhoto = Pick<CatalogPhoto, "id" | "filename" | "folder" | "rating" | "flag" | "exif"> & { copyOf?: string };

export interface ScanOptions {
  maxGapMs: number;
  minFrames: number;
  maxFrames: number;
  /** The most two neighbouring frames' signatures may differ by (of 64 bits) before the burst splits. */
  maxSceneDistance: number;
}

export interface ScanDeps {
  photos: readonly EnginePhoto[];
  /** Whether a file of this name is a RAW: Safelight's own rule (api.library.isRawName). */
  isRaw(filename: string): boolean;
  /** When a photo was taken: Safelight's reading of its EXIF (api.library.captureTimeMs). */
  captureTime(exif: EnginePhoto["exif"]): number | null;
  /** Measure one photo's stored preview; null when it has none or can't be read. */
  analyze(photo: EnginePhoto): Promise<Analysis | null>;
  yieldToUi(): Promise<void>;
  onProgress(done: number, total: number): void;
  cancelled(): boolean;
}

export interface BurstFrame {
  /** The frame's lead file, a RAW before its JPEG. */
  id: string;
  /** Every file of the frame, `id` first. */
  ids: string[];
  timeMs: number;
  score: number;
}

export interface Burst {
  /** The first frame's id: stable while the burst's first frame is. */
  id: string;
  frames: BurstFrame[];
  keeperId: string;
  startMs: number;
  endMs: number;
}

const SHOTS_PER_YIELD = 4000;
const MEASURES_PER_YIELD = 16;
const MEASURE_CONCURRENCY = 4;

function baseName(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot < 0 ? filename : filename.slice(0, dot);
}

/** The photo as grouping sees it; null for a virtual copy (its master is the shot) or a photo with no capture time. */
export function toShot(photo: EnginePhoto, reads: Pick<ScanDeps, "isRaw" | "captureTime">): Shot | null {
  if (photo.copyOf) return null;
  const timeMs = reads.captureTime(photo.exif);
  if (timeMs === null) return null;
  return {
    id: photo.id,
    camera: cameraKey(photo.exif),
    timeMs,
    stem: `${photo.folder}/${baseName(photo.filename)}`.toLowerCase(),
    raw: reads.isRaw(photo.filename),
  };
}

/** Run `work` over `items`, `limit` at a time, giving the interface a turn every `every` items. */
async function forEachLimited<T>(
  items: readonly T[],
  limit: number,
  every: number,
  deps: Pick<ScanDeps, "yieldToUi" | "cancelled">,
  work: (item: T) => Promise<void>,
): Promise<boolean> {
  let next = 0;
  let sinceYield = 0;
  const worker = async () => {
    while (next < items.length) {
      if (deps.cancelled()) return;
      const item = items[next++];
      await work(item);
      if (++sinceYield >= every) {
        sinceYield = 0;
        await deps.yieldToUi();
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return !deps.cancelled();
}

export async function scanBursts(deps: ScanDeps, options: ScanOptions): Promise<Burst[] | null> {
  const byId = new Map<string, EnginePhoto>();
  const shots: Shot[] = [];
  for (let i = 0; i < deps.photos.length; i++) {
    if (i > 0 && i % SHOTS_PER_YIELD === 0) {
      if (deps.cancelled()) return null;
      await deps.yieldToUi();
    }
    const photo = deps.photos[i];
    byId.set(photo.id, photo);
    const shot = toShot(photo, deps);
    if (shot) shots.push(shot);
  }
  if (deps.cancelled()) return null;

  const runs = groupByTime(collapseCompanions(shots), { maxGapMs: options.maxGapMs, minFrames: options.minFrames });
  const toMeasure = runs.flat();
  const analyses = new Map<string, Analysis | null>();
  let done = 0;
  deps.onProgress(0, toMeasure.length);
  const finished = await forEachLimited(toMeasure, MEASURE_CONCURRENCY, MEASURES_PER_YIELD, deps, async (frame) => {
    const photo = byId.get(frame.id);
    analyses.set(frame.id, photo ? await deps.analyze(photo) : null);
    deps.onProgress(++done, toMeasure.length);
  });
  if (!finished) return null;

  const distance = (a: Frame, b: Frame): number | null => {
    const left = analyses.get(a.id);
    const right = analyses.get(b.id);
    return left && right ? signatureDistance(left.signature, right.signature) : null;
  };
  const split = runs.flatMap((run) => splitAtSceneChanges(run, distance, options.maxSceneDistance));
  const kept = chooseBursts(split, { minFrames: options.minFrames, maxFrames: options.maxFrames });
  return kept.map((frames) => describeBurst(frames, byId, analyses));
}

function describeBurst(frames: Frame[], byId: ReadonlyMap<string, EnginePhoto>, analyses: ReadonlyMap<string, Analysis | null>): Burst {
  const measured: Measured[] = frames.map((frame) => {
    const say = frameSay(frame.ids, (id) => byId.get(id));
    const analysis = analyses.get(frame.id);
    return {
      id: frame.id,
      sharpness: analysis ? analysis.sharpness : Number.NaN,
      clipHigh: analysis?.clipHigh ?? 0,
      clipLow: analysis?.clipLow ?? 0,
      rating: say?.rating ?? 0,
      flag: say?.flag ?? "none",
    };
  });
  const scores = frameScores(measured);
  return {
    id: frames[0].id,
    frames: frames.map((frame) => ({ id: frame.id, ids: frame.ids, timeMs: frame.timeMs, score: scores.get(frame.id) ?? 0 })),
    keeperId: chooseKeeper(measured),
    startMs: frames[0].timeMs,
    endMs: frames[frames.length - 1].timeMs,
  };
}
