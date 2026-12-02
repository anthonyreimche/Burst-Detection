// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// What the Library hooks read: which burst a photo is in, where a burst sorts,
// and which frame it suggests now. Pure, built from a scan's bursts.

import type { Burst } from "./engine";
import { rankKeeper, type KeeperReason } from "./keeper";
import type { CatalogPhoto } from "./safelight";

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

/** The person's say on a file: its rating and flag. */
export type Say = Pick<CatalogPhoto, "rating" | "flag">;

/** A frame's say, from every one of its files: a RAW and its JPEG are one frame,
 *  so the person may cull on either. A pick on any file picks the frame, else a
 *  reject on any rejects it, and the higher rating counts. Undefined when none
 *  of its files is in the catalogue. */
export function frameSay(ids: readonly string[], sayOf: (id: string) => Say | undefined): Say | undefined {
  const says = ids.map(sayOf).filter((say) => say !== undefined);
  if (says.length === 0) return undefined;
  const flag = says.some((say) => say.flag === "pick") ? "pick" : says.some((say) => say.flag === "reject") ? "reject" : "none";
  return { rating: Math.max(...says.map((say) => say.rating)), flag };
}

/** The frame a burst suggests from its measured scores and the flags and ratings
 *  its frames hold now, and what decided it. A frame gone from the catalogue has no say. */
export function suggestion(burst: Burst, sayOf: (id: string) => Say | undefined): { id: string; reason: KeeperReason } {
  return rankKeeper(
    burst.frames.map((frame) => {
      const say = frameSay(frame.ids, sayOf);
      return { id: frame.id, score: frame.score, rating: say?.rating ?? 0, flag: say?.flag ?? "none" };
    }),
  );
}

export function suggestKeeper(burst: Burst, sayOf: (id: string) => Say | undefined): string {
  return suggestion(burst, sayOf).id;
}

/** `bursts` with each suggestion brought up to date; the same list when none moved. */
export function followSay(bursts: Burst[], sayOf: (id: string) => Say | undefined): Burst[] {
  let moved = false;
  const next = bursts.map((burst) => {
    const keeperId = suggestKeeper(burst, sayOf);
    if (keeperId === burst.keeperId) return burst;
    moved = true;
    return { ...burst, keeperId };
  });
  return moved ? next : bursts;
}

/** The person's choices moved onto a new scan's bursts. A burst's id can change
 *  between scans, so a choice follows its frame. A new burst holding the frames
 *  of two choices keeps neither, since either could be the one meant. */
export function carryChoices(before: readonly Burst[], choices: KeeperChoices, after: readonly Burst[]): KeeperChoices {
  const chosen = new Set(
    before.flatMap((burst) => {
      const choice = choices[burst.id];
      return choice !== undefined && effectiveKeeper(burst, choices) === choice ? [choice] : [];
    }),
  );
  const carried: Record<string, string> = {};
  for (const burst of after) {
    const held = burst.frames.filter((frame) => chosen.has(frame.id));
    if (held.length === 1) carried[burst.id] = held[0].id;
  }
  return carried;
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
