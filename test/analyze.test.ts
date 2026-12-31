// Spec: a photo is measured from the preview stored in the project, read
// without making it resident, and the measurement is kept for the session so a
// second scan costs nothing. A photo with no preview, or one that won't decode,
// measures as null and is tried again next time. A photo whose file was saved
// again since is measured again; one that wasn't never is.

import { describe, expect, it } from "vitest";
import { createAnalyzer, type DecodedGray } from "../src/analyze";
import { previewContents } from "../src/contents";
import { initRuntime } from "../src/rt";
import { fakeApi, photo } from "./support/fake-api";

const blob = new Blob(["x"]);
const gray = (): DecodedGray => ({ gray: new Uint8Array(16 * 16).fill(128), width: 16, height: 16 });

describe("createAnalyzer", () => {
  it("reads the preview, measures it and remembers the result", async () => {
    let reads = 0;
    const analyze = createAnalyzer({ readPreview: async () => (reads++, blob), decode: async () => gray(), contentsOf: () => undefined });
    const first = await analyze({ id: "a" });
    const second = await analyze({ id: "a" });
    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(reads).toBe(1);
  });

  it("is null for a photo with no preview, and asks again next time", async () => {
    let reads = 0;
    const analyze = createAnalyzer({ readPreview: async () => (reads++, null), decode: async () => gray(), contentsOf: () => undefined });
    expect(await analyze({ id: "a" })).toBeNull();
    await analyze({ id: "a" });
    expect(reads).toBe(2);
  });

  it("is null when the preview will not decode", async () => {
    const analyze = createAnalyzer({
      readPreview: async () => blob,
      decode: async () => {
        throw new Error("bad jpeg");
      },
      contentsOf: () => undefined,
    });
    expect(await analyze({ id: "a" })).toBeNull();
  });

  it("measures a photo again once its file holds something else, and only that photo", async () => {
    const reads: string[] = [];
    const contents: Record<string, string | undefined> = {};
    const analyze = createAnalyzer({ readPreview: async (id) => (reads.push(id), blob), decode: async () => gray(), contentsOf: (p) => contents[p.id] });
    const all = async () => void (await Promise.all([analyze({ id: "a" }), analyze({ id: "b" })]));
    await all();
    contents.a = "c7028d94d949fde5.mybb2eqc";
    await all();
    await all();
    expect(reads).toEqual(["a", "b", "a"]);
  });

  it("can forget what it has measured", async () => {
    let reads = 0;
    const analyze = createAnalyzer({ readPreview: async () => (reads++, blob), decode: async () => gray(), contentsOf: () => undefined });
    await analyze({ id: "a" });
    analyze.clear();
    await analyze({ id: "a" });
    expect(reads).toBe(2);
  });
});

describe("which contents a photo's preview shows", () => {
  const SAVED = "c7028d94d949fde5.mybb2eqc";
  const start = (safelight?: "3.2.11") => {
    const rig = fakeApi([], { safelight });
    initRuntime(rig.api);
  };

  it("is what Safelight tells the contents apart by, and nothing for a file that never changed", () => {
    start();
    expect(previewContents(photo("a", 0))).toBeUndefined();
    expect(previewContents(photo("a", 0, { fileRevision: "c7028d94d949fde5" }))).toBeUndefined();
    expect(previewContents(photo("a", 0, { fileRevision: SAVED, fileModified: 1 }))).toBe(SAVED);
  });

  it("differs while an open has found the file changed but not read it, when the preview is still the old one", () => {
    start();
    const found = previewContents(photo("a", 0, { fileRevision: "size.f03k" }));
    expect(found).toBeDefined();
    expect(previewContents(photo("a", 0, { fileRevision: "size.f03k", fileModified: 1 }))).not.toBe(found);
  });

  it("is nothing on a Safelight that can't tell", () => {
    start("3.2.11");
    expect(previewContents(photo("a", 0, { fileRevision: SAVED, fileModified: 1 }))).toBeUndefined();
  });
});
