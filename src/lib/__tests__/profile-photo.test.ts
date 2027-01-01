import { describe, expect, it } from "@/test-utils/test-runner";
import {
  MAX_PROFILE_PHOTO_BYTES,
  validateProfilePhotoFile,
} from "../profile-photo";

describe("validateProfilePhotoFile", () => {
  it("accepts JPEG, PNG, and WebP files within the size limit", () => {
    expect(
      validateProfilePhotoFile({ type: "image/jpeg", size: 1024 * 500 })
    ).toEqual({ valid: true, error: null });
    expect(
      validateProfilePhotoFile({ type: "image/png", size: 1024 * 1024 })
    ).toEqual({ valid: true, error: null });
    expect(
      validateProfilePhotoFile({ type: "image/webp", size: 2 * 1024 * 1024 })
    ).toEqual({ valid: true, error: null });
  });

  it("rejects unsupported file types such as SVG, GIF, or PDF", () => {
    const svg = validateProfilePhotoFile({
      type: "image/svg+xml",
      size: 1024,
    });
    expect(svg.valid).toBe(false);
    expect(svg.error).toContain("JPEG, PNG, or WebP");

    const pdf = validateProfilePhotoFile({
      type: "application/pdf",
      size: 1024,
    });
    expect(pdf.valid).toBe(false);
  });

  it("rejects empty files and files exceeding MAX_PROFILE_PHOTO_BYTES", () => {
    const empty = validateProfilePhotoFile({ type: "image/png", size: 0 });
    expect(empty.valid).toBe(false);

    const tooBig = validateProfilePhotoFile({
      type: "image/png",
      size: MAX_PROFILE_PHOTO_BYTES + 1,
    });
    expect(tooBig.valid).toBe(false);
    expect(tooBig.error).toContain("5 MB");
  });
});
