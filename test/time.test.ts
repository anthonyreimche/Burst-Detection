// Spec: a photo's capture time is Safelight's reading of its EXIF
// (api.library.captureTimeMs); a photo without one is placed by its file date
// on the same clock. Two photos share a camera when make, model and serial agree, ignoring case
// and spacing; a missing serial doesn't separate two bodies of one model.

import { describe, expect, it } from "vitest";
import { cameraKey, wallClockMs } from "../src/time";
import { captureTimeMs } from "./support/capture-time";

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
