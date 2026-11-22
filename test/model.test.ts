// Spec: every file of every burst frame is indexed by id with its frame's
// position, the burst's frame count and whether its frame is the keeper (the
// person's own choice overrides the suggestion). The Burst sort is by time, but
// a burst's frames sit together at the burst's start, in frame order, and a
// photo in no burst sorts by its own capture time.

import { describe, expect, it } from "vitest";
import type { Burst } from "../src/engine";
import { buildIndex, burstSortKeys, compareByBurst, effectiveKeeper, memberIds } from "../src/model";

function burst(id: string, startMs: number, frameIds: string[][], keeperId = frameIds[0][0]): Burst {
  return {
    id,
    keeperId,
    startMs,
    endMs: startMs + frameIds.length * 100,
    frames: frameIds.map((ids, i) => ({ id: ids[0], ids, timeMs: startMs + i * 100, score: 1 })),
  };
}

const b1 = burst("a", 1000, [["a"], ["b", "b-jpg"], ["c"]], "b");

describe("effectiveKeeper", () => {
  it("is the suggestion until the person chooses another frame", () => {
    expect(effectiveKeeper(b1, {})).toBe("b");
    expect(effectiveKeeper(b1, { a: "c" })).toBe("c");
  });

  it("ignores a choice that is no longer one of the burst's frames", () => {
    expect(effectiveKeeper(b1, { a: "gone" })).toBe("b");
  });
});

describe("memberIds", () => {
  it("lists every file of every frame in frame order", () => {
    expect(memberIds(b1)).toEqual(["a", "b", "b-jpg", "c"]);
  });
});

describe("buildIndex", () => {
  const index = buildIndex([b1], {});

  it("indexes every file with its frame's position and the frame count", () => {
    expect(index.get("a")).toEqual({ burstId: "a", position: 1, count: 3, keeper: false });
    expect(index.get("b-jpg")).toEqual({ burstId: "a", position: 2, count: 3, keeper: true });
    expect(index.get("c")).toEqual({ burstId: "a", position: 3, count: 3, keeper: false });
  });

  it("leaves photos in no burst out", () => {
    expect(index.has("zzz")).toBe(false);
  });

  it("follows the person's choice of keeper", () => {
    const chosen = buildIndex([b1], { a: "a" });
    expect(chosen.get("a")?.keeper).toBe(true);
    expect(chosen.get("b")?.keeper).toBe(false);
  });
});

describe("compareByBurst", () => {
  const bursts = [burst("a", 1000, [["a"], ["b"], ["c"]]), burst("x", 5000, [["x"], ["y"], ["z"]])];
  const times: Record<string, number> = { a: 1000, b: 1100, c: 1200, x: 5000, y: 5100, z: 5200, early: 500, mid: 3000, same: 1100 };
  const compare = compareByBurst(burstSortKeys(bursts), (p: { id: string }) => times[p.id]);
  const sorted = (ids: string[]) => ids.map((id) => ({ id })).sort(compare).map((p) => p.id);

  it("puts a burst's frames together, in frame order, at the burst's start", () => {
    expect(sorted(["z", "mid", "b", "early", "x", "a", "y", "c"])).toEqual(["early", "a", "b", "c", "mid", "x", "y", "z"]);
  });

  it("sorts a photo that sits inside a burst's span after the burst, not between its frames", () => {
    expect(sorted(["c", "same", "a", "b"])).toEqual(["a", "b", "c", "same"]);
  });

  it("is a total order: equal times fall back to the id", () => {
    const tie = compareByBurst(new Map(), () => 1);
    expect([{ id: "q" }, { id: "p" }].sort(tie).map((p) => p.id)).toEqual(["p", "q"]);
  });
});
