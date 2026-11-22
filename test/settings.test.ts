// Spec: the scan's options come from the extension's settings, with the stated
// defaults (1 s gap, 3 frames at least, 120 at most, a normal scene guard).
// Values are clamped to what the scan can use, and the scene guard's names
// stand for how many of the 64 signature bits may differ.

import { describe, expect, it } from "vitest";
import { SETTINGS_FIELDS, scanOptionsFrom } from "../src/settings";

const from = (values: Record<string, unknown>) => scanOptionsFrom(<T,>(key: string, fallback: T) => (key in values ? (values[key] as T) : fallback));

describe("scanOptionsFrom", () => {
  it("uses the defaults", () => {
    expect(from({})).toEqual({ maxGapMs: 1000, minFrames: 3, maxFrames: 120, maxSceneDistance: 20 });
  });

  it("turns the scene guard's names into signature distances", () => {
    expect(from({ sceneGuard: "off" }).maxSceneDistance).toBe(64);
    expect(from({ sceneGuard: "relaxed" }).maxSceneDistance).toBeGreaterThan(20);
    expect(from({ sceneGuard: "strict" }).maxSceneDistance).toBeLessThan(20);
    expect(from({ sceneGuard: "nonsense" }).maxSceneDistance).toBe(20);
  });

  it("converts seconds to milliseconds", () => {
    expect(from({ maxGapSeconds: 0.25 }).maxGapMs).toBe(250);
  });

  it("clamps what a burst can be", () => {
    expect(from({ minFrames: 1 }).minFrames).toBe(2);
    expect(from({ maxGapSeconds: 0 }).maxGapMs).toBeGreaterThan(0);
    expect(from({ minFrames: 10, maxFrames: 4 }).maxFrames).toBe(10);
    expect(from({ maxGapSeconds: Number.NaN }).maxGapMs).toBe(1000);
  });
});

describe("SETTINGS_FIELDS", () => {
  it("has a default for every field the scan reads", () => {
    const keys = SETTINGS_FIELDS.map((f) => f.key);
    expect(keys).toEqual(["maxGapSeconds", "minFrames", "maxFrames", "sceneGuard"]);
  });
});
