// Burst Detection, a Safelight extension (GPL-3.0-or-later).
//
// A photo's capture time and camera, read from the EXIF the catalogue holds.

import type { ExifData } from "./safelight";

const DATE_TIME = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;

/**
 * Milliseconds on one fixed clock, so only the difference between two photos
 * means anything: EXIF carries no time zone. Null for a photo without a usable
 * time.
 */
export function captureTimeMs(exif: Pick<ExifData, "dateTimeOriginal" | "subSecTimeOriginal">): number | null {
  const match = exif.dateTimeOriginal ? DATE_TIME.exec(exif.dateTimeOriginal.trim()) : null;
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const whole = Date.UTC(year, month - 1, day, hour, minute, second);
  const digits = (exif.subSecTimeOriginal ?? "").replace(/\D/g, "").slice(0, 3).padEnd(3, "0");
  return whole + Number(digits);
}

/** Make, model and serial, lower case and trimmed; empty when the photo names no camera. */
export function cameraKey(exif: Pick<ExifData, "cameraMake" | "cameraModel" | "bodySerial">): string {
  const parts = [exif.cameraMake, exif.cameraModel, exif.bodySerial].map((part) => (part ?? "").trim().toLowerCase());
  return parts.every((part) => part === "") ? "" : parts.join("|");
}

/** An epoch time on captureTimeMs's scale (its local clock reading, as if UTC), for a photo with no EXIF time. */
export function wallClockMs(epochMs: number): number {
  return epochMs - new Date(epochMs).getTimezoneOffset() * 60000;
}
