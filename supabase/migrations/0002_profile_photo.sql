-- Add dynamic profile photograph columns to site_profile
ALTER TABLE public.site_profile
  ADD COLUMN IF NOT EXISTS profile_photo_url text,
  ADD COLUMN IF NOT EXISTS profile_photo_storage_path text;

-- Seed initial profile photo URL (public asset fallback until replaced via admin)
UPDATE public.site_profile
SET profile_photo_url = COALESCE(profile_photo_url, '/images/divine-bassey.png')
WHERE id = 1;
