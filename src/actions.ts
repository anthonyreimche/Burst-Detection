// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// What the person can do to a burst. Nothing here deletes a file: the
// strongest action flags the other frames reject, and "undo" puts every flag
// back as it was.

import type { Burst } from "./engine";
import { memberIds } from "./model";
import type { FlagStatus } from "./safelight";

/** The catalogue operations the actions need, so a test can stand in for Safelight. */
export interface ActionHost {
  flagOf(id: string): FlagStatus;
  applyFlag(ids: string[], flag: FlagStatus): Promise<void>;
  select(ids: string[]): void;
  setStack(ids: string[], cover: string): Promise<void>;
}

export interface Keep {
  burst: Burst;
  keeperId: string;
}

export interface Actions {
  keep(burst: Burst, keeperId: string): Promise<void>;
  /** Keep a frame of each burst, flagging every burst in two writes. */
  keepAll(keeps: readonly Keep[]): Promise<void>;
  undo(): Promise<void>;
  canUndo(): boolean;
  stack(burst: Burst, keeperId: string): Promise<void>;
  select(burst: Burst): void;
}

interface Applied {
  before: FlagStatus;
  applied: FlagStatus;
}

export function createActions(host: ActionHost): Actions {
  let last: Map<string, Applied> | null = null;

  const actions: Actions = {
    async keepAll(keeps) {
      const picks: string[] = [];
      const rejects: string[] = [];
      for (const { burst, keeperId } of keeps) {
        if (!burst.frames.some((frame) => frame.id === keeperId)) continue;
        for (const frame of burst.frames) (frame.id === keeperId ? picks : rejects).push(...frame.ids);
      }
      if (picks.length + rejects.length === 0) return;
      const record = new Map<string, Applied>();
      for (const id of picks) record.set(id, { before: host.flagOf(id), applied: "pick" });
      for (const id of rejects) record.set(id, { before: host.flagOf(id), applied: "reject" });
      last = record;
      if (picks.length > 0) await host.applyFlag(picks, "pick");
      if (rejects.length > 0) await host.applyFlag(rejects, "reject");
    },

    keep: (burst, keeperId) => actions.keepAll([{ burst, keeperId }]),

    async undo() {
      if (!last) return;
      const byFlag = new Map<FlagStatus, string[]>();
      for (const [id, { before, applied }] of last) {
        if (host.flagOf(id) === applied) byFlag.set(before, [...(byFlag.get(before) ?? []), id]);
      }
      for (const [status, ids] of byFlag) await host.applyFlag(ids, status);
      last = null;
    },

    canUndo: () => last !== null,

    stack: (burst, keeperId) => host.setStack(memberIds(burst), keeperId),

    select: (burst) => host.select(memberIds(burst)),
  };
  return actions;
}
