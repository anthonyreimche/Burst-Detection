// Spec: every file of every burst frame is indexed by id with its frame's
// position, the burst's frame count and whether its frame is the keeper (the
// person's own choice overrides the suggestion). The Burst sort is by time, but
// a burst's frames sit together at the burst's start, in frame order, and a
// photo in no burst sorts by its own capture time. The suggestion follows the
// flags and ratings the frames hold now, not those they held at the scan.

import { describe, expect, it } from "vitest";
import type { Burst } from "../src/engine";
import { buildIndex, burstSortKeys, carryChoices, compareByBurst, effectiveKeeper, followSay, frameSay, memberIds, suggestKeeper, suggestion, type Say } from "../src/model";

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

describe("carryChoices", () => {
  it("keeps a chosen frame in the new burst that holds it, whatever that burst's id", () => {
    const before = [burst("a", 1000, [["a"], ["b"], ["c"]]), burst("x", 9000, [["x"], ["y"], ["z"]])];
    const after = [burst("b", 1100, [["b"], ["c"]]), burst("x", 9000, [["x"], ["y"], ["z"]])];
    expect(carryChoices(before, { a: "c", x: "y" }, after)).toEqual({ b: "c", x: "y" });
  });

  it("drops a choice whose frame is in no burst now", () => {
    const before = [burst("a", 1000, [["a"], ["b"], ["c"]])];
    expect(carryChoices(before, { a: "c" }, [burst("a", 1000, [["a"], ["b"]])])).toEqual({});
  });

  it("drops both choices when two bursts the person chose in become one", () => {
    const before = [burst("a", 1000, [["a"], ["b"]]), burst("c", 2000, [["c"], ["d"]])];
    expect(carryChoices(before, { a: "b", c: "d" }, [burst("a", 1000, [["a"], ["b"], ["c"], ["d"]])])).toEqual({});
  });
});

describe("suggestKeeper", () => {
  const scored = (scores: number[]): Burst => ({ ...burst("a", 1000, scores.map((_, i) => [`f${i}`])), frames: scores.map((score, i) => ({ id: `f${i}`, ids: [`f${i}`], timeMs: 1000 + i * 100, score })) });
  const say = (entries: Record<string, Partial<Say>>) => (id: string): Say | undefined => (id in entries ? { rating: 0, flag: "none", ...entries[id] } : undefined);

  it("is the best scored frame while nobody has a say", () => {
    expect(suggestKeeper(scored([0.4, 1, 0.7]), say({}))).toBe("f1");
  });

  it("follows a pick, then a rating, made after the scan", () => {
    const b = scored([0.4, 1, 0.7]);
    expect(suggestKeeper(b, say({ f0: { flag: "pick" } }))).toBe("f0");
    expect(suggestKeeper(b, say({ f2: { rating: 3 } }))).toBe("f2");
  });

  it("passes over a frame rejected after the scan", () => {
    expect(suggestKeeper(scored([0.4, 1, 0.7]), say({ f1: { flag: "reject" } }))).toBe("f2");
  });

  const paired = (): Burst => ({ ...scored([0.4, 1, 0.7]), frames: scored([0.4, 1, 0.7]).frames.map((frame) => ({ ...frame, ids: [frame.id, `${frame.id}-jpg`] })) });

  it("follows a pick or a rating on the JPEG half of a RAW+JPEG frame", () => {
    expect(suggestKeeper(paired(), say({ "f0-jpg": { flag: "pick" } }))).toBe("f0");
    expect(suggestKeeper(paired(), say({ f1: { rating: 3 }, "f2-jpg": { rating: 5 } }))).toBe("f2");
  });

  it("passes over a frame whose JPEG half was rejected", () => {
    expect(suggestKeeper(paired(), say({ "f1-jpg": { flag: "reject" } }))).toBe("f2");
  });

  it("says why it suggests a frame: a pick, then a rating, else the score", () => {
    expect(suggestion(paired(), say({})).reason).toBe("score");
    expect(suggestion(paired(), say({ "f0-jpg": { flag: "pick" } }))).toEqual({ id: "f0", reason: "pick" });
    expect(suggestion(paired(), say({ f2: { rating: 2 } }))).toEqual({ id: "f2", reason: "rating" });
  });
});

describe("frameSay", () => {
  const sayOf = (entries: Record<string, Say>) => (id: string): Say | undefined => entries[id];

  it("reads every file of the frame: a pick on either picks it, the higher rating counts", () => {
    expect(frameSay(["raw", "jpg"], sayOf({ raw: { rating: 2, flag: "none" }, jpg: { rating: 4, flag: "pick" } }))).toEqual({ rating: 4, flag: "pick" });
  });

  it("rejects the frame when a file is rejected and none is picked", () => {
    expect(frameSay(["raw", "jpg"], sayOf({ raw: { rating: 0, flag: "none" }, jpg: { rating: 0, flag: "reject" } }))?.flag).toBe("reject");
    expect(frameSay(["raw", "jpg"], sayOf({ raw: { rating: 0, flag: "pick" }, jpg: { rating: 0, flag: "reject" } }))?.flag).toBe("pick");
  });

  it("has no say for a frame none of whose files is in the catalogue", () => {
    expect(frameSay(["raw", "jpg"], sayOf({}))).toBeUndefined();
  });
});

describe("followSay", () => {
  const b = { ...burst("a", 1000, [["a"], ["b"], ["c"]], "a"), frames: [["a"], ["b"], ["c"]].map((ids, i) => ({ id: ids[0], ids, timeMs: 1000 + i * 100, score: 1 })) };

  it("hands back the same list when no suggestion moved", () => {
    const bursts = [b];
    expect(followSay(bursts, () => ({ rating: 0, flag: "none" }))).toBe(bursts);
  });

  it("moves the suggestion of a burst whose frames' flags changed", () => {
    const [moved] = followSay([b], (id) => ({ rating: 0, flag: id === "c" ? "pick" : "none" }));
    expect(moved.keeperId).toBe("c");
    expect(b.keeperId).toBe("a");
  });
});
