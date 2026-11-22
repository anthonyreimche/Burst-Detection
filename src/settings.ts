// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// The extension's settings and how the scan reads them.

import type { ScanOptions } from "./engine";
import type { SettingsField } from "./safelight";

const SCENE_GUARD_BITS: Record<string, number> = { off: 64, relaxed: 28, normal: 20, strict: 14 };

export const SETTINGS_FIELDS: SettingsField[] = [
  {
    key: "maxGapSeconds",
    label: "Longest gap between frames (seconds)",
    type: "number",
    default: 1,
    min: 0.1,
    max: 10,
    step: 0.1,
    hint: "A frame joins the burst when it was taken within this long of the frame before it.",
  },
  {
    key: "minFrames",
    label: "Fewest frames in a burst",
    type: "number",
    default: 3,
    min: 2,
    max: 50,
    step: 1,
  },
  {
    key: "maxFrames",
    label: "Most frames in a burst",
    type: "number",
    default: 120,
    min: 2,
    max: 1000,
    step: 1,
    hint: "A longer run is left alone: it is more likely a time-lapse than a burst.",
  },
  {
    key: "sceneGuard",
    label: "Split when the scene changes",
    type: "select",
    default: "normal",
    options: [
      { value: "off", label: "Never" },
      { value: "relaxed", label: "Relaxed: only a very different scene" },
      { value: "normal", label: "Normal" },
      { value: "strict", label: "Strict: any clear change" },
    ],
  },
];

type Get = <T>(key: string, fallback: T) => T;

function numberOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function scanOptionsFrom(get: Get): ScanOptions {
  const gapSeconds = numberOr(get("maxGapSeconds", 1), 1);
  const minFrames = Math.max(2, Math.round(numberOr(get("minFrames", 3), 3)));
  const maxFrames = Math.max(minFrames, Math.round(numberOr(get("maxFrames", 120), 120)));
  return {
    maxGapMs: Math.max(1, Math.round(gapSeconds * 1000)),
    minFrames,
    maxFrames,
    maxSceneDistance: SCENE_GUARD_BITS[get("sceneGuard", "normal")] ?? SCENE_GUARD_BITS.normal,
  };
}
