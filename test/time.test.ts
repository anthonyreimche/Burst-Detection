// Spec: a photo's capture time is its EXIF date-time read as one fixed clock
// (no time zone: only differences between photos matter), plus the sub-second
// digits as a decimal fraction. A photo with no usable EXIF time has none.
// Two photos share a camera when make, model and serial agree, ignoring case
// and spacing; a missing serial doesn't separate two bodies of one model.

import { describe, expect, it } from "vitest";
import { cameraKey, captureTimeMs, wallClockMs } from "../src/time";

describe("captureTimeMs", () => {
  it("reads the EXIF date and time", () => {
    const a = captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07" });
    const b = captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:08" });
    expect(a).not.toBeNull();
    expect(b! - a!).toBe(1000);
  });

  it("adds the sub-second digits as a fraction, whatever their length", () => {
    const base = captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07" })!;
    expect(captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07", subSecTimeOriginal: "5" })).toBe(base + 500);
    expect(captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07", subSecTimeOriginal: "05" })).toBe(base + 50);
    expect(captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07", subSecTimeOriginal: "125" })).toBe(base + 125);
    expect(captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07", subSecTimeOriginal: "1259" })).toBe(base + 125);
  });

  it("accepts dashes and a T between the date and time", () => {
    expect(captureTimeMs({ dateTimeOriginal: "2026-11-21T14:03:07" })).toBe(captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07" }));
  });

  it("is null when the time is missing or not a date", () => {
    expect(captureTimeMs({})).toBeNull();
    expect(captureTimeMs({ dateTimeOriginal: "" })).toBeNull();
    expect(captureTimeMs({ dateTimeOriginal: "0000:00:00 00:00:00" })).toBeNull();
    expect(captureTimeMs({ dateTimeOriginal: "yesterday" })).toBeNull();
    expect(captureTimeMs({ dateTimeOriginal: "2026:13:40 25:61:61" })).toBeNull();
  });

  it("ignores sub-second digits that are not digits", () => {
    const base = captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07" });
    expect(captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07", subSecTimeOriginal: "" })).toBe(base);
    expect(captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07", subSecTimeOriginal: "x" })).toBe(base);
  });
});

describe("cameraKey", () => {
  it("joins make, model and serial, ignoring case and spacing", () => {
    expect(cameraKey({ cameraMake: " SONY ", cameraModel: "ILCE-7M4", bodySerial: "123" })).toBe(
      cameraKey({ cameraMake: "Sony", cameraModel: "ilce-7m4", bodySerial: "123" }),
    );
  });

  it("tells two bodies of one model apart by serial", () => {
    expect(cameraKey({ cameraModel: "A", bodySerial: "1" })).not.toBe(cameraKey({ cameraModel: "A", bodySerial: "2" }));
  });

  it("is the empty key for a photo with no camera data", () => {
    expect(cameraKey({})).toBe("");
  });
});

describe("wallClockMs", () => {
  it("puts an epoch time on the EXIF scale: its local clock reading as if it were UTC", () => {
    const epoch = new Date(2026, 10, 21, 14, 3, 7, 250).getTime();
    expect(wallClockMs(epoch)).toBe(captureTimeMs({ dateTimeOriginal: "2026:11:21 14:03:07", subSecTimeOriginal: "25" }));
  });
});
