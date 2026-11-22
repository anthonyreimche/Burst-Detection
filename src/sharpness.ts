// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// What a frame's stored preview says about it: how sharp it is, how much of it
// is clipped, and a small signature for telling one scene from another. All of
// it reads 8-bit brightness at a fixed size, never the RAW.

/** The long edge the preview is shrunk to before measuring, so frames compare. */
export const MEASURE_EDGE = 256;

const BLOWN_AT = 250;
const CRUSHED_AT = 5;
const SIGNATURE_COLUMNS = 9;
const SIGNATURE_ROWS = 8;

/** A 64-bit difference hash as two 32-bit words. */
export type Signature = readonly [number, number];

export interface Analysis {
  /** Variance of the Laplacian of the brightness. */
  sharpness: number;
  clipHigh: number;
  clipLow: number;
  signature: Signature;
}

export function lumaOf(r: number, g: number, b: number): number {
  return Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
}

export function fitSize(width: number, height: number, longEdge: number): { width: number; height: number } {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function hamming(a: number, b: number): number {
  let bits = (a ^ b) >>> 0;
  let count = 0;
  while (bits) {
    bits &= bits - 1;
    count++;
  }
  return count;
}

export function signatureDistance(a: Signature, b: Signature): number {
  return hamming(a[0], b[0]) + hamming(a[1], b[1]);
}

function laplacianVariance(gray: Uint8Array, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;
  let sum = 0;
  let sumSquares = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const laplacian = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width];
      sum += laplacian;
      sumSquares += laplacian * laplacian;
      count++;
    }
  }
  const mean = sum / count;
  return Math.max(0, sumSquares / count - mean * mean);
}

function signatureOf(gray: Uint8Array, width: number, height: number): Signature {
  const cells = new Float64Array(SIGNATURE_COLUMNS * SIGNATURE_ROWS);
  const counts = new Float64Array(cells.length);
  for (let y = 0; y < height; y++) {
    const row = Math.min(SIGNATURE_ROWS - 1, Math.floor((y * SIGNATURE_ROWS) / height));
    for (let x = 0; x < width; x++) {
      const column = Math.min(SIGNATURE_COLUMNS - 1, Math.floor((x * SIGNATURE_COLUMNS) / width));
      const cell = row * SIGNATURE_COLUMNS + column;
      cells[cell] += gray[y * width + x];
      counts[cell]++;
    }
  }
  const words = [0, 0];
  for (let row = 0; row < SIGNATURE_ROWS; row++) {
    for (let column = 0; column < SIGNATURE_COLUMNS - 1; column++) {
      const left = row * SIGNATURE_COLUMNS + column;
      const brighter = cells[left] / (counts[left] || 1) < cells[left + 1] / (counts[left + 1] || 1);
      const bit = row * (SIGNATURE_COLUMNS - 1) + column;
      if (brighter) words[bit >= 32 ? 1 : 0] |= 1 << bit % 32;
    }
  }
  return [words[0] >>> 0, words[1] >>> 0];
}

export function analyzeGray(gray: Uint8Array, width: number, height: number): Analysis {
  let high = 0;
  let low = 0;
  for (let i = 0; i < gray.length; i++) {
    if (gray[i] >= BLOWN_AT) high++;
    else if (gray[i] <= CRUSHED_AT) low++;
  }
  return {
    sharpness: laplacianVariance(gray, width, height),
    clipHigh: high / gray.length,
    clipLow: low / gray.length,
    signature: signatureOf(gray, width, height),
  };
}
