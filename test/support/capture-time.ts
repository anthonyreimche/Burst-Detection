// What api.library.captureTimeMs answers, for the tests: the EXIF date-time read
// as one fixed clock (taken as UTC) plus up to three sub-second digits; null
// without a usable time. Core owns the real one and tests it.

import type { ExifData } from "../../src/safelight";

const DATE_TIME = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;

export function captureTimeMs(exif: Pick<ExifData, "dateTimeOriginal" | "subSecTimeOriginal">): number | null {
  const match = exif.dateTimeOriginal ? DATE_TIME.exec(exif.dateTimeOriginal.trim()) : null;
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  if (year < 1800 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const digits = (exif.subSecTimeOriginal ?? "").replace(/\D/g, "").slice(0, 3).padEnd(3, "0");
  return Date.UTC(year, month - 1, day, hour, minute, second) + Number(digits);
}
