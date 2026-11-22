// Spec: sharpness is the variance of the Laplacian of the brightness, measured
// on the preview shrunk to a fixed size, so frames of one scene compare. A
// blurred copy scores below its original; a flat frame scores zero. Clipping is
// the share of pixels at the very top (blown) and very bottom (crushed) of the
// brightness range. A signature is a 64-bit difference hash used to tell two
// scenes apart.

import { describe, expect, it } from "vitest";
import { analyzeGray, fitSize, hamming, lumaOf, signatureDistance } from "../src/sharpness";

const W = 64;
const H = 48;

function image(fn: (x: number, y: number) => number, w = W, h = H): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = Math.max(0, Math.min(255, Math.round(fn(x, y))));
  return out;
}

function boxBlur(gray: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  return image((x, y) => {
    let sum = 0;
    let n = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const px = Math.min(w - 1, Math.max(0, x + dx));
        const py = Math.min(h - 1, Math.max(0, y + dy));
        sum += gray[py * w + px];
        n++;
      }
    }
    return sum / n;
  }, w, h);
}

const stripes = (x: number) => (Math.floor(x / 4) % 2 ? 200 : 60);

describe("analyzeGray sharpness", () => {
  it("is zero for a flat frame", () => {
    expect(analyzeGray(image(() => 128), W, H).sharpness).toBe(0);
  });

  it("scores a blurred copy below the original", () => {
    const sharp = image((x) => stripes(x));
    const soft = boxBlur(sharp, W, H, 2);
    expect(analyzeGray(soft, W, H).sharpness).toBeLessThan(analyzeGray(sharp, W, H).sharpness);
  });

  it("scores more edges above fewer", () => {
    const some = image((x) => (x < 32 ? 60 : 200));
    const many = image((x) => stripes(x));
    expect(analyzeGray(many, W, H).sharpness).toBeGreaterThan(analyzeGray(some, W, H).sharpness);
  });

  it("measures an image too small for the filter as zero", () => {
    expect(analyzeGray(new Uint8Array(4), 2, 2).sharpness).toBe(0);
  });
});

describe("analyzeGray clipping", () => {
  it("counts blown and crushed pixels as fractions of the frame", () => {
    const a = analyzeGray(image((x) => (x < 16 ? 255 : x < 32 ? 0 : 128)), W, H);
    expect(a.clipHigh).toBeCloseTo(0.25, 5);
    expect(a.clipLow).toBeCloseTo(0.25, 5);
  });

  it("is zero for a mid-grey frame", () => {
    const a = analyzeGray(image(() => 128), W, H);
    expect(a.clipHigh).toBe(0);
    expect(a.clipLow).toBe(0);
  });
});

describe("signature", () => {
  const scene = image((x, y) => 40 + x * 2 + (y > 24 ? 60 : 0));
  const other = image((x, y) => 220 - x * 2 - (y > 24 ? 90 : 0) + ((x * 7 + y * 13) % 5) * 12);

  it("is the same for the same frame and close for a lightly changed one", () => {
    const a = analyzeGray(scene, W, H).signature;
    const b = analyzeGray(image((x, y) => 45 + x * 2 + (y > 24 ? 60 : 0)), W, H).signature;
    expect(signatureDistance(a, a)).toBe(0);
    expect(signatureDistance(a, b)).toBeLessThan(8);
  });

  it("is far for a different scene", () => {
    expect(signatureDistance(analyzeGray(scene, W, H).signature, analyzeGray(other, W, H).signature)).toBeGreaterThan(20);
  });
});

describe("helpers", () => {
  it("hamming counts differing bits of 32-bit words", () => {
    expect(hamming(0b1011, 0b0001)).toBe(2);
    expect(hamming(0xffffffff, 0)).toBe(32);
    expect(hamming(0x80000000, 0)).toBe(1);
  });

  it("fitSize shrinks the long edge to the limit and never enlarges", () => {
    expect(fitSize(768, 512, 256)).toEqual({ width: 256, height: 171 });
    expect(fitSize(512, 768, 256)).toEqual({ width: 171, height: 256 });
    expect(fitSize(100, 80, 256)).toEqual({ width: 100, height: 80 });
  });

  it("lumaOf weights green most", () => {
    expect(lumaOf(0, 255, 0)).toBeGreaterThan(lumaOf(255, 0, 0));
    expect(lumaOf(255, 255, 255)).toBe(255);
    expect(lumaOf(0, 0, 0)).toBe(0);
  });
});
