export const ALLOWED_PROFILE_PHOTO_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
] as const;

export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateProfilePhotoFile(file: {
  type: string;
  size: number;
}): { valid: boolean; error: string | null } {
  const mime = file.type.toLowerCase();
  if (
    !ALLOWED_PROFILE_PHOTO_TYPES.includes(
      mime as (typeof ALLOWED_PROFILE_PHOTO_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      error: "Please select a JPEG, PNG, or WebP image.",
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: "The selected file is empty.",
    };
  }

  if (file.size > MAX_PROFILE_PHOTO_BYTES) {
    return {
      valid: false,
      error: "Image must be 5 MB or smaller.",
    };
  }

  return { valid: true, error: null };
}
