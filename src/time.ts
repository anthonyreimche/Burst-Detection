// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// A photo's capture time and camera, read from the EXIF the catalogue holds.

import type { ExifData } from "./safelight";

/** Make, model and serial, lower case and trimmed; empty when the photo names no camera. */
export function cameraKey(exif: Pick<ExifData, "cameraMake" | "cameraModel" | "bodySerial">): string {
  const parts = [exif.cameraMake, exif.cameraModel, exif.bodySerial].map((part) => (part ?? "").trim().toLowerCase());
  return parts.every((part) => part === "") ? "" : parts.join("|");
}

/** An epoch time on api.library.captureTimeMs's scale (its local clock reading, as if UTC), for a photo with no EXIF time. */
export function wallClockMs(epochMs: number): number {
  return epochMs - new Date(epochMs).getTimezoneOffset() * 60000;
}
