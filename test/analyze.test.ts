// Spec: a photo is measured from the preview stored in the project, read
// without making it resident, and the measurement is kept for the session so a
// second scan costs nothing. A photo with no preview, or one that won't decode,
// measures as null and is tried again next time.

import { describe, expect, it } from "vitest";
import { createAnalyzer, type DecodedGray } from "../src/analyze";

const blob = new Blob(["x"]);
const gray = (): DecodedGray => ({ gray: new Uint8Array(16 * 16).fill(128), width: 16, height: 16 });

describe("createAnalyzer", () => {
  it("reads the preview, measures it and remembers the result", async () => {
    let reads = 0;
    const analyze = createAnalyzer({ readPreview: async () => (reads++, blob), decode: async () => gray() });
    const first = await analyze({ id: "a" });
    const second = await analyze({ id: "a" });
    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(reads).toBe(1);
  });

  it("is null for a photo with no preview, and asks again next time", async () => {
    let reads = 0;
    const analyze = createAnalyzer({ readPreview: async () => (reads++, null), decode: async () => gray() });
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
    });
    expect(await analyze({ id: "a" })).toBeNull();
  });

  it("can forget what it has measured", async () => {
    let reads = 0;
    const analyze = createAnalyzer({ readPreview: async () => (reads++, blob), decode: async () => gray() });
    await analyze({ id: "a" });
    analyze.clear();
    await analyze({ id: "a" });
    expect(reads).toBe(2);
  });
});
