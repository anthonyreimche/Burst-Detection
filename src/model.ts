// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// What the Library hooks read: which burst a photo is in, and where a burst
// sorts. Pure, built from a scan's bursts.

import type { Burst } from "./engine";

/** The frame the person chose to keep, by burst id. A burst with no entry keeps its suggested frame. */
export type KeeperChoices = Readonly<Record<string, string>>;

export interface BurstInfo {
  burstId: string;
  /** The frame's place in the burst, from 1. */
  position: number;
  /** Frames in the burst. */
  count: number;
  /** Whether this file belongs to the burst's kept frame. */
  keeper: boolean;
}

export function effectiveKeeper(burst: Burst, choices: KeeperChoices): string {
  const chosen = choices[burst.id];
  return chosen !== undefined && burst.frames.some((frame) => frame.id === chosen) ? chosen : burst.keeperId;
}

/** Every file of every frame, in frame order. */
export function memberIds(burst: Burst): string[] {
  return burst.frames.flatMap((frame) => frame.ids);
}

export function buildIndex(bursts: readonly Burst[], choices: KeeperChoices): Map<string, BurstInfo> {
  const index = new Map<string, BurstInfo>();
  for (const burst of bursts) {
    const keeper = effectiveKeeper(burst, choices);
    burst.frames.forEach((frame, i) => {
      for (const id of frame.ids) index.set(id, { burstId: burst.id, position: i + 1, count: burst.frames.length, keeper: frame.id === keeper });
    });
  }
  return index;
}

export interface SortKey {
  startMs: number;
  position: number;
}

export function burstSortKeys(bursts: readonly Burst[]): Map<string, SortKey> {
  const keys = new Map<string, SortKey>();
  for (const burst of bursts) {
    burst.frames.forEach((frame, i) => {
      for (const id of frame.ids) keys.set(id, { startMs: burst.startMs, position: i + 1 });
    });
  }
  return keys;
}

/** Ascending by time, with a burst's frames gathered at the burst's start and a lone photo at its own time. */
export function compareByBurst<T extends { id: string }>(keys: ReadonlyMap<string, SortKey>, timeOf: (item: T) => number) {
  const keyOf = (item: T): SortKey => keys.get(item.id) ?? { startMs: timeOf(item), position: 0 };
  return (a: T, b: T): number => {
    const left = keyOf(a);
    const right = keyOf(b);
    if (left.startMs !== right.startMs) return left.startMs - right.startMs;
    if (left.position !== right.position) return left.position - right.position;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  };
}
