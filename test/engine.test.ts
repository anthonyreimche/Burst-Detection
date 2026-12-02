// Spec: scanning reads the catalogue's EXIF (never a file), groups frames by
// camera and time, and only then measures the previews of frames that could be
// in a burst, a few at a time, handing the thread back to the interface as it
// goes. Virtual copies and photos without a time are left out. A cancelled scan
// returns nothing.

import { describe, expect, it } from "vitest";
import { scanBursts, toShot, type EnginePhoto, type ScanDeps, type ScanOptions } from "../src/engine";
import { analyzeGray, type Analysis } from "../src/sharpness";
import { captureTimeMs as captureTime } from "./support/capture-time";

/** Core's rule, as api.library.isRawName answers it, for the names these tests use. */
const isRaw = (name: string): boolean => /[.](nef|arw)$/i.test(name);
const reads = { isRaw, captureTime };

const OPTIONS: ScanOptions = { maxGapMs: 1000, minFrames: 3, maxFrames: 100, maxSceneDistance: 20 };

function photo(id: string, seconds: number, over: Partial<EnginePhoto> = {}, exif: EnginePhoto["exif"] = {}): EnginePhoto {
  const base = Date.UTC(2026, 10, 21, 14, 0, 0) + seconds * 1000;
  const d = new Date(base);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return {
    id,
    filename: `${id}.jpg`,
    folder: "shoot",
    rating: 0,
    flag: "none",
    exif: {
      cameraMake: "Sony",
      cameraModel: "A7",
      dateTimeOriginal: `${d.getUTCFullYear()}:${pad(d.getUTCMonth() + 1)}:${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`,
      subSecTimeOriginal: pad(d.getUTCMilliseconds(), 3),
      ...exif,
    },
    ...over,
  };
}

function analysisOf(sharpness: number, scene = 0): Analysis {
  const gray = new Uint8Array(64 * 48).fill(128);
  const base = analyzeGray(gray, 64, 48);
  return { ...base, sharpness, signature: scene === 0 ? [0, 0] : [0xffffffff, 0xffffffff] };
}

function deps(photos: EnginePhoto[], sharpness: Record<string, number | null> = {}, scenes: Record<string, number> = {}) {
  const analyzed: string[] = [];
  let running = 0;
  let peak = 0;
  let yields = 0;
  const progress: [number, number][] = [];
  const d: ScanDeps = {
    photos,
    isRaw,
    captureTime,
    analyze: async (p) => {
      analyzed.push(p.id);
      running++;
      peak = Math.max(peak, running);
      await Promise.resolve();
      running--;
      const s = sharpness[p.id];
      return s === null ? null : analysisOf(s ?? 100, scenes[p.id] ?? 0);
    },
    yieldToUi: async () => void yields++,
    onProgress: (done, total) => void progress.push([done, total]),
    cancelled: () => false,
  };
  return { d, analyzed, peak: () => peak, yields: () => yields, progress };
}

describe("scanBursts", () => {
  it("finds a burst and suggests its sharpest frame", async () => {
    const photos = [photo("a", 0), photo("b", 0.2), photo("c", 0.4), photo("d", 0.6), photo("far", 60)];
    const rig = deps(photos, { a: 50, b: 80, c: 120, d: 70 });
    const bursts = (await scanBursts(rig.d, OPTIONS))!;
    expect(bursts).toHaveLength(1);
    expect(bursts[0].frames.map((f) => f.id)).toEqual(["a", "b", "c", "d"]);
    expect(bursts[0].keeperId).toBe("c");
    expect(bursts[0].id).toBe("a");
  });

  it("measures only the frames of candidate bursts", async () => {
    const photos = [photo("a", 0), photo("b", 0.2), photo("c", 0.4), photo("lone1", 30), photo("lone2", 90)];
    const rig = deps(photos);
    await scanBursts(rig.d, OPTIONS);
    expect([...rig.analyzed].sort()).toEqual(["a", "b", "c"]);
  });

  it("keeps cameras apart and leaves out virtual copies and photos without a time", async () => {
    const photos = [
      photo("a", 0),
      photo("b", 0.2, {}, { cameraModel: "A9" }),
      photo("c", 0.4),
      photo("copy", 0.5, { copyOf: "a" }),
      photo("notime", 0.6, {}, { dateTimeOriginal: undefined, subSecTimeOriginal: undefined }),
      photo("d", 0.7),
    ];
    const bursts = (await scanBursts(deps(photos).d, { ...OPTIONS, minFrames: 3 }))!;
    expect(bursts).toHaveLength(1);
    expect(bursts[0].frames.map((f) => f.id)).toEqual(["a", "c", "d"]);
  });

  it("splits a burst where the scene changes and drops a remainder that is too short", async () => {
    const photos = ["a", "b", "c", "d", "e"].map((id, i) => photo(id, i * 0.3));
    const rig = deps(photos, {}, { d: 1, e: 1 });
    const bursts = (await scanBursts(rig.d, OPTIONS))!;
    expect(bursts.map((b) => b.frames.map((f) => f.id))).toEqual([["a", "b", "c"]]);
    const loose = (await scanBursts(deps(photos, {}, { d: 1, e: 1 }).d, { ...OPTIONS, minFrames: 2 }))!;
    expect(loose.map((b) => b.frames.map((f) => f.id))).toEqual([["a", "b", "c"], ["d", "e"]]);
  });

  it("treats a RAW and its JPEG as one frame led by the RAW, measuring only the RAW", async () => {
    const photos = [
      photo("r1", 0, { filename: "IMG_1.ARW" }),
      photo("j1", 0, { filename: "IMG_1.JPG" }),
      photo("r2", 0.3, { filename: "IMG_2.ARW" }),
      photo("j2", 0.3, { filename: "IMG_2.JPG" }),
      photo("r3", 0.6, { filename: "IMG_3.ARW" }),
    ];
    const rig = deps(photos);
    const bursts = (await scanBursts(rig.d, OPTIONS))!;
    expect(bursts[0].frames.map((f) => f.ids)).toEqual([["r1", "j1"], ["r2", "j2"], ["r3"]]);
    expect(rig.analyzed.sort()).toEqual(["r1", "r2", "r3"]);
  });

  it("still groups frames whose preview can't be measured, suggesting the first", async () => {
    const photos = [photo("a", 0), photo("b", 0.2), photo("c", 0.4)];
    const bursts = (await scanBursts(deps(photos, { a: null, b: null, c: null }).d, OPTIONS))!;
    expect(bursts[0].keeperId).toBe("a");
  });

  it("respects a frame the person already picked", async () => {
    const photos = [photo("a", 0), photo("b", 0.2, { flag: "pick" }), photo("c", 0.4)];
    const bursts = (await scanBursts(deps(photos, { a: 500, b: 1, c: 1 }).d, OPTIONS))!;
    expect(bursts[0].keeperId).toBe("b");
  });

  it("respects a pick on the JPEG half of a RAW+JPEG frame", async () => {
    const photos = [
      photo("r1", 0, { filename: "IMG_1.ARW" }),
      photo("r2", 0.3, { filename: "IMG_2.ARW" }),
      photo("j2", 0.3, { filename: "IMG_2.JPG", flag: "pick" }),
      photo("r3", 0.6, { filename: "IMG_3.ARW" }),
    ];
    const bursts = (await scanBursts(deps(photos, { r1: 500, r2: 1, r3: 1 }).d, OPTIONS))!;
    expect(bursts[0].keeperId).toBe("r2");
  });

  it("measures a few previews at a time and reports progress", async () => {
    const photos = Array.from({ length: 40 }, (_, i) => photo(`p${i}`, i * 0.1));
    const rig = deps(photos);
    await scanBursts(rig.d, OPTIONS);
    expect(rig.peak()).toBeGreaterThan(1);
    expect(rig.peak()).toBeLessThanOrEqual(4);
    const last = rig.progress[rig.progress.length - 1];
    expect(last[0]).toBe(last[1]);
  });

  it("hands the thread back to the interface on a large catalogue", async () => {
    const photos = Array.from({ length: 20_000 }, (_, i) => photo(`p${i}`, i * 30));
    const rig = deps(photos);
    const bursts = await scanBursts(rig.d, OPTIONS);
    expect(bursts).toEqual([]);
    expect(rig.yields()).toBeGreaterThan(2);
    expect(rig.analyzed).toEqual([]);
  });

  it("returns nothing when cancelled", async () => {
    const photos = Array.from({ length: 12 }, (_, i) => photo(`p${i}`, i * 0.1));
    const rig = deps(photos);
    let calls = 0;
    rig.d.cancelled = () => ++calls > 3;
    expect(await scanBursts(rig.d, OPTIONS)).toBeNull();
  });
});

describe("toShot", () => {
  it("names the shot by folder and file name without extension, and knows a RAW", () => {
    const shot = toShot(photo("x", 0, { filename: "IMG_9.NEF", folder: "Trip/Day1" }), reads)!;
    expect(shot.stem).toBe("trip/day1/img_9");
    expect(shot.raw).toBe(true);
    expect(toShot(photo("y", 0, { filename: "IMG_9.JPG" }), reads)!.raw).toBe(false);
  });

  it("takes which files are RAW from the rule it is given, by the whole file name", () => {
    const asked: string[] = [];
    const rule = (name: string) => {
      asked.push(name);
      return name.endsWith(".XYZ");
    };
    expect(toShot(photo("x", 0, { filename: "IMG_9.XYZ" }), { isRaw: rule, captureTime })!.raw).toBe(true);
    expect(toShot(photo("y", 0, { filename: "IMG_9.NEF" }), { isRaw: rule, captureTime })!.raw).toBe(false);
    expect(asked).toEqual(["IMG_9.XYZ", "IMG_9.NEF"]);
  });

  it("is null for a virtual copy and for a photo with no time", () => {
    expect(toShot(photo("c", 0, { copyOf: "x" }), reads)).toBeNull();
    expect(toShot(photo("n", 0, {}, { dateTimeOriginal: undefined }), reads)).toBeNull();
  });
});
