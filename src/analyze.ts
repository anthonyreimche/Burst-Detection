// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// Measuring a photo from the preview stored in the project: never the RAW.

import { MEASURE_EDGE, analyzeGray, fitSize, lumaOf, type Analysis } from "./sharpness";

export interface DecodedGray {
  gray: Uint8Array;
  width: number;
  height: number;
}

export interface AnalyzerDeps<P> {
  readPreview(photoId: string): Promise<Blob | null>;
  decode(blob: Blob): Promise<DecodedGray>;
  /** Names what a photo's preview shows, and changes with it (previewContents). */
  contentsOf(photo: P): string | undefined;
}

export interface Analyzer<P> {
  (photo: P): Promise<Analysis | null>;
  clear(): void;
}

interface Measurement {
  contents: string | undefined;
  analysis: Analysis;
}

/** Decode a preview to brightness at MEASURE_EDGE on its long edge. */
export async function decodeToGray(blob: Blob): Promise<DecodedGray> {
  const bitmap = await createImageBitmap(blob);
  try {
    const { width, height } = fitSize(bitmap.width, bitmap.height, MEASURE_EDGE);
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No 2D canvas to measure on.");
    context.drawImage(bitmap, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < gray.length; i++) gray[i] = lumaOf(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    return { gray, width, height };
  } finally {
    bitmap.close();
  }
}

export function createAnalyzer<P extends { id: string }>({ readPreview, decode, contentsOf }: AnalyzerDeps<P>): Analyzer<P> {
  const measured = new Map<string, Measurement>();
  const analyze = async (photo: P): Promise<Analysis | null> => {
    const contents = contentsOf(photo);
    const known = measured.get(photo.id);
    if (known && known.contents === contents) return known.analysis;
    const preview = await readPreview(photo.id);
    if (!preview) return null;
    try {
      const { gray, width, height } = await decode(preview);
      const analysis = analyzeGray(gray, width, height);
      measured.set(photo.id, { contents, analysis });
      return analysis;
    } catch {
      return null;
    }
  };
  return Object.assign(analyze, { clear: () => measured.clear() });
}
