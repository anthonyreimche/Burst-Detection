// Spec: the suggested keeper of a burst is, in order of say: a frame the person
// already flagged pick; else the highest rated frame when any is rated; else
// the frame with the best score. A score is the sharpness relative to the
// burst's sharpest frame, less a penalty for blown highlights (heavier) and
// crushed shadows. Ties go to the earlier frame. A frame that couldn't be
// measured scores zero.

import { describe, expect, it } from "vitest";
import { chooseKeeper, frameScores, type Measured } from "../src/keeper";

const m = (id: string, over: Partial<Measured> = {}): Measured => ({
  id,
  sharpness: 100,
  clipHigh: 0,
  clipLow: 0,
  rating: 0,
  flag: "none",
  ...over,
});

describe("frameScores", () => {
  it("scores the sharpest clean frame 1 and others by their share of it", () => {
    const scores = frameScores([m("a", { sharpness: 50 }), m("b", { sharpness: 100 })]);
    expect(scores.get("b")).toBeCloseTo(1, 5);
    expect(scores.get("a")).toBeCloseTo(0.5, 5);
  });

  it("penalizes blown highlights more than crushed shadows", () => {
    const scores = frameScores([m("clean"), m("blown", { clipHigh: 0.1 }), m("crushed", { clipLow: 0.1 })]);
    expect(scores.get("blown")!).toBeLessThan(scores.get("crushed")!);
    expect(scores.get("crushed")!).toBeLessThan(scores.get("clean")!);
  });

  it("never lets the penalty zero a frame out", () => {
    expect(frameScores([m("a", { clipHigh: 1, clipLow: 1 })]).get("a")!).toBeGreaterThan(0);
  });

  it("scores an unmeasured frame zero, and a burst of flat frames equally", () => {
    expect(frameScores([m("a"), m("x", { sharpness: Number.NaN })]).get("x")).toBe(0);
    const flat = frameScores([m("a", { sharpness: 0 }), m("b", { sharpness: 0 })]);
    expect(flat.get("a")).toBe(flat.get("b"));
  });
});

describe("chooseKeeper", () => {
  it("picks the sharpest frame", () => {
    expect(chooseKeeper([m("a", { sharpness: 40 }), m("b", { sharpness: 90 }), m("c", { sharpness: 60 })])).toBe("b");
  });

  it("prefers a slightly softer frame with its highlights intact", () => {
    expect(chooseKeeper([m("a", { sharpness: 100, clipHigh: 0.3 }), m("b", { sharpness: 90 })])).toBe("b");
  });

  it("honours a pick flag over a sharper frame", () => {
    expect(chooseKeeper([m("a", { sharpness: 100 }), m("b", { sharpness: 10, flag: "pick" })])).toBe("b");
  });

  it("chooses the sharper of two picks", () => {
    expect(chooseKeeper([m("a", { sharpness: 10, flag: "pick" }), m("b", { sharpness: 70, flag: "pick" })])).toBe("b");
  });

  it("honours the highest rating when nothing is picked", () => {
    expect(chooseKeeper([m("a", { sharpness: 100 }), m("b", { sharpness: 10, rating: 4 }), m("c", { rating: 2 })])).toBe("b");
  });

  it("never suggests a rejected frame while another frame is not rejected", () => {
    expect(chooseKeeper([m("a", { sharpness: 100, flag: "reject" }), m("b", { sharpness: 10 })])).toBe("b");
    expect(chooseKeeper([m("a", { sharpness: 10, flag: "reject" }), m("b", { sharpness: 50, flag: "reject" })])).toBe("b");
  });

  it("goes to the earlier frame on a tie", () => {
    expect(chooseKeeper([m("a"), m("b")])).toBe("a");
  });

  it("falls back to the first frame when none could be measured", () => {
    expect(chooseKeeper([m("a", { sharpness: Number.NaN }), m("b", { sharpness: Number.NaN })])).toBe("a");
  });
});
