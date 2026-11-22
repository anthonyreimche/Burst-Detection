// Spec: a burst is a run of frames from one camera, each within the gap of the
// frame before it, at least minFrames long and no longer than maxFrames (a
// longer run is a time-lapse). A RAW and its same-name JPEG are one frame. A
// run splits where two neighbouring frames look too different (a scene change).

import { describe, expect, it } from "vitest";
import { chooseBursts, collapseCompanions, groupByTime, splitAtSceneChanges, type Frame, type Shot } from "../src/burst";

const shot = (id: string, timeMs: number, over: Partial<Shot> = {}): Shot => ({
  id,
  camera: "cam",
  timeMs,
  stem: `d/${id}`,
  raw: false,
  ...over,
});

const frame = (id: string, timeMs: number, camera = "cam"): Frame => ({ id, ids: [id], camera, timeMs, name: `d/${id}` });

describe("collapseCompanions", () => {
  it("makes a RAW and its same-name JPEG one frame led by the RAW", () => {
    const frames = collapseCompanions([
      shot("jpg", 1000, { stem: "d/IMG_1" }),
      shot("raw", 1000, { stem: "d/IMG_1", raw: true }),
    ]);
    expect(frames).toEqual([{ id: "raw", ids: ["raw", "jpg"], camera: "cam", timeMs: 1000, name: "d/IMG_1" }]);
  });

  it("keeps same-name files from different cameras or far apart in time as separate frames", () => {
    expect(collapseCompanions([shot("a", 0, { stem: "d/IMG_1" }), shot("b", 0, { stem: "d/IMG_1", camera: "other" })])).toHaveLength(2);
    expect(collapseCompanions([shot("a", 0, { stem: "d/IMG_1" }), shot("b", 60_000, { stem: "d/IMG_1" })])).toHaveLength(2);
  });

  it("orders frames by camera, then time, whatever order the shots come in", () => {
    const frames = collapseCompanions([shot("c", 300), shot("a", 100), shot("b", 200)]);
    expect(frames.map((f) => f.id)).toEqual(["a", "b", "c"]);
  });
});

describe("frames with equal times", () => {
  it("fall in file-name order, numbers counted as numbers, whatever the ids", () => {
    const frames = collapseCompanions([
      shot("z1", 5000, { stem: "d/img_10" }),
      shot("z2", 5000, { stem: "d/img_2" }),
      shot("z3", 5000, { stem: "d/img_1" }),
    ]);
    expect(frames.map((f) => f.name)).toEqual(["d/img_1", "d/img_2", "d/img_10"]);
  });
});

describe("groupByTime", () => {
  it("joins frames whose gap is within the limit, boundary included", () => {
    const frames = [frame("a", 0), frame("b", 1000), frame("c", 2000), frame("d", 3001)];
    expect(groupByTime(frames, { maxGapMs: 1000, minFrames: 2 }).map((g) => g.map((f) => f.id))).toEqual([["a", "b", "c"]]);
  });

  it("chains frame to frame, not from the first frame", () => {
    const frames = Array.from({ length: 10 }, (_, i) => frame(`f${i}`, i * 900));
    expect(groupByTime(frames, { maxGapMs: 1000, minFrames: 3 })).toHaveLength(1);
  });

  it("never joins two cameras, even at the same moment", () => {
    const frames = [frame("a1", 0, "A"), frame("a2", 100, "A"), frame("b1", 0, "B"), frame("b2", 100, "B")];
    const groups = groupByTime(frames, { maxGapMs: 1000, minFrames: 2 });
    expect(groups.map((g) => g.map((f) => f.id))).toEqual([["a1", "a2"], ["b1", "b2"]]);
  });

  it("drops runs shorter than the minimum", () => {
    const frames = [frame("a", 0), frame("b", 100), frame("c", 10_000)];
    expect(groupByTime(frames, { maxGapMs: 1000, minFrames: 3 })).toEqual([]);
  });

  it("lists runs by start time", () => {
    const frames = [frame("a", 5000, "A"), frame("b", 5100, "A"), frame("c", 0, "B"), frame("d", 100, "B")];
    expect(groupByTime(frames, { maxGapMs: 1000, minFrames: 2 }).map((g) => g[0].id)).toEqual(["c", "a"]);
  });
});

describe("splitAtSceneChanges", () => {
  const run = ["a", "b", "c", "d", "e", "f"].map((id, i) => frame(id, i * 100));

  it("splits where the look changes by more than the limit", () => {
    const distance = (a: Frame, b: Frame) => (a.id === "c" && b.id === "d" ? 40 : 3);
    expect(splitAtSceneChanges(run, distance, 20).map((g) => g.map((f) => f.id))).toEqual([["a", "b", "c"], ["d", "e", "f"]]);
  });

  it("keeps a run whole when every step is within the limit", () => {
    expect(splitAtSceneChanges(run, () => 20, 20)).toHaveLength(1);
  });

  it("does not split on a distance it cannot measure", () => {
    expect(splitAtSceneChanges(run, () => null, 5)).toHaveLength(1);
  });
});

describe("chooseBursts", () => {
  it("keeps runs between the minimum and maximum length", () => {
    const short = [frame("a", 0), frame("b", 100)];
    const fine = [frame("c", 0), frame("d", 1), frame("e", 2)];
    const long = Array.from({ length: 6 }, (_, i) => frame(`l${i}`, i));
    expect(chooseBursts([short, fine, long], { minFrames: 3, maxFrames: 5 })).toEqual([fine]);
  });
});
