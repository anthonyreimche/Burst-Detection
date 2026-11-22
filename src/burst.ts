// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// Grouping: which frames are one burst. Pure functions over plain data; the
// scan in engine.ts feeds them and measures the pictures between steps.

/** One photo file with the facts grouping needs. */
export interface Shot {
  id: string;
  /** cameraKey of the photo's EXIF. */
  camera: string;
  timeMs: number;
  /** Folder and file name without extension, lower case: files of one shot share it. */
  stem: string;
  raw: boolean;
}

/** One exposure: the files of a shot (a RAW and its JPEG) as one frame led by `id`. */
export interface Frame {
  id: string;
  /** Every file of the frame, `id` first. */
  ids: string[];
  camera: string;
  timeMs: number;
  /** The shot's folder and file name: what frames of equal time are ordered by. */
  name: string;
}

/** Files with one name from one camera this close in time are one exposure. */
const COMPANION_WINDOW_MS = 2000;

const NATURAL = new Intl.Collator("en", { numeric: true });

/** Frames of one camera in shooting order: by time, then (a camera without sub-second time stamps a burst's frames alike) by file name with numbers counted as numbers. */
function inShootingOrder(a: Frame, b: Frame): number {
  return a.timeMs - b.timeMs || NATURAL.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function byCameraThenTime(a: Frame, b: Frame): number {
  return a.camera < b.camera ? -1 : a.camera > b.camera ? 1 : inShootingOrder(a, b);
}

export function collapseCompanions(shots: readonly Shot[]): Frame[] {
  const byName = new Map<string, Shot[]>();
  for (const shot of shots) {
    const key = `${shot.camera}\n${shot.stem}`;
    const group = byName.get(key);
    if (group) group.push(shot);
    else byName.set(key, [shot]);
  }

  const frames: Frame[] = [];
  for (const group of byName.values()) {
    group.sort((a, b) => a.timeMs - b.timeMs);
    let run: Shot[] = [];
    const close = () => {
      if (run.length === 0) return;
      const lead = run.find((s) => s.raw) ?? run[0];
      frames.push({ id: lead.id, ids: [lead.id, ...run.filter((s) => s !== lead).map((s) => s.id)], camera: lead.camera, timeMs: run[0].timeMs, name: lead.stem });
      run = [];
    };
    for (const shot of group) {
      if (run.length > 0 && shot.timeMs - run[0].timeMs > COMPANION_WINDOW_MS) close();
      run.push(shot);
    }
    close();
  }
  return frames.sort(byCameraThenTime);
}

export interface TimeOptions {
  /** The longest gap between one frame and the next that still joins them. */
  maxGapMs: number;
  minFrames: number;
}

/** Runs of frames from one camera, each within the gap of the one before. `frames` must be in collapseCompanions order. */
export function groupByTime(frames: readonly Frame[], { maxGapMs, minFrames }: TimeOptions): Frame[][] {
  const runs: Frame[][] = [];
  let run: Frame[] = [];
  for (const frame of frames) {
    const last = run[run.length - 1];
    if (last && (last.camera !== frame.camera || frame.timeMs - last.timeMs > maxGapMs)) {
      runs.push(run);
      run = [];
    }
    run.push(frame);
  }
  if (run.length > 0) runs.push(run);
  return runs.filter((r) => r.length >= minFrames).sort((a, b) => inShootingOrder(a[0], b[0]));
}

/** Cut a run between two neighbouring frames whose look differs by more than `maxDistance`; null means they can't be compared. */
export function splitAtSceneChanges(
  run: readonly Frame[],
  distance: (a: Frame, b: Frame) => number | null,
  maxDistance: number,
): Frame[][] {
  const parts: Frame[][] = [];
  let part: Frame[] = [];
  for (const frame of run) {
    const last = part[part.length - 1];
    if (last) {
      const apart = distance(last, frame);
      if (apart !== null && apart > maxDistance) {
        parts.push(part);
        part = [];
      }
    }
    part.push(frame);
  }
  if (part.length > 0) parts.push(part);
  return parts;
}

export interface LengthOptions {
  minFrames: number;
  /** A longer run is a time-lapse or a long session, not a burst. */
  maxFrames: number;
}

export function chooseBursts(runs: readonly Frame[][], { minFrames, maxFrames }: LengthOptions): Frame[][] {
  return runs.filter((r) => r.length >= minFrames && r.length <= maxFrames);
}
