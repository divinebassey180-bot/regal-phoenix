"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Camera, Check, Trash2, User, X } from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { validateProfilePhotoFile } from "@/lib/profile-photo";
import {
  removeProfilePhotoAction,
  updateProfilePhotoAction,
} from "@/lib/actions/profile";

export function ProfilePhotoManager({
  initialPhotoUrl,
}: {
  initialPhotoUrl: string | null;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activePhotoUrl, setActivePhotoUrl] = useState<string | null>(
    initialPhotoUrl
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function clearPendingSelection() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPendingFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatus(null);
    setConfirmRemove(false);

    const validation = validateProfilePhotoFile(file);
    if (!validation.valid) {
      setError(validation.error);
      e.target.value = "";
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPendingFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleSavePhoto() {
    if (!pendingFile) return;
    setError(null);
    setStatus(null);
    setUploading(true);

    try {
      const supabase = createBrowserSupabaseClient();
      const ext =
        pendingFile.name.split(".").pop()?.toLowerCase() ||
        pendingFile.type.split("/")[1] ||
        "png";
      const storagePath = `profile/${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from("portfolio-media")
        .upload(storagePath, pendingFile, {
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Upload failed: ${uploadError.message}`);
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from("portfolio-media").getPublicUrl(storagePath);

      await updateProfilePhotoAction({
        profile_photo_url: publicUrl,
        profile_photo_storage_path: storagePath,
      });

      setActivePhotoUrl(publicUrl);
      clearPendingSelection();
      setStatus("Profile photograph updated across the public portfolio.");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update profile photograph. Your existing photo was preserved."
      );
    } finally {
      setUploading(false);
    }
  }

  function handleConfirmRemove() {
    setError(null);
    setStatus(null);
    setConfirmRemove(false);

    startTransition(async () => {
      try {
        await removeProfilePhotoAction();
        setActivePhotoUrl(null);
        clearPendingSelection();
        setStatus("Profile photograph removed.");
        router.refresh();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to remove profile photograph."
        );
      }
    });
  }

  const displayedUrl = previewUrl ?? activePhotoUrl;

  return (
    <section className="border border-[#242426] bg-[#242426]/20 p-6 space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xs font-medium tracking-[0.18em] text-[#B08D57] uppercase">
            Profile Photograph
          </h2>
          <p className="mt-1 text-xs text-[#D8D1C4]/75">
            Displayed in the navigation header across the public portfolio.
            Supports JPEG, PNG, and WebP up to 5 MB.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload new profile photograph"
        />

        <button
          type="button"
          disabled={uploading || isPending}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center justify-center gap-2 border border-[#B08D57]/50 bg-[#B08D57]/10 px-4 py-2.5 text-xs font-medium tracking-[0.14em] text-[#E6D5B8] uppercase transition-colors hover:bg-[#B08D57] hover:text-[#0B0B0C] disabled:opacity-50"
        >
          <Camera className="h-3.5 w-3.5" />
          Change Profile Photo
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {error}
        </div>
      )}

      {status && (
        <div
          role="status"
          className="border border-[#B08D57]/50 bg-[#B08D57]/10 px-4 py-3 text-xs text-[#E6D5B8]"
        >
          {status}
        </div>
      )}

      <div className="flex flex-col gap-6 border border-[#242426] bg-[#0B0B0C] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-5">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#B08D57]/40 bg-[#242426]">
            {displayedUrl ? (
              <Image
                src={displayedUrl}
                alt={previewUrl ? "New profile photo preview" : "Active profile photo"}
                fill
                unoptimized={Boolean(previewUrl)}
                sizes="80px"
                className="object-cover object-top"
              />
            ) : (
              <User className="h-8 w-8 text-[#D8D1C4]/40" />
            )}
          </div>

          <div>
            <p className="font-display text-sm font-medium text-[#F3EFE6]">
              {previewUrl
                ? "Preview Ready (Unsaved)"
                : activePhotoUrl
                  ? "Active Profile Photograph"
                  : "No Profile Photograph Set"}
            </p>
            <p className="mt-1 text-xs text-[#D8D1C4]/70">
              {previewUrl && pendingFile
                ? `${pendingFile.name} (${(pendingFile.size / 1024).toFixed(0)} KB)`
                : activePhotoUrl
                  ? "Visible in the public navigation header."
                  : "Upload a JPEG, PNG, or WebP photograph to display in the header."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {previewUrl ? (
            <>
              <button
                type="button"
                disabled={uploading}
                onClick={handleSavePhoto}
                className="inline-flex items-center gap-1.5 border border-[#B08D57] bg-[#B08D57] px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#0B0B0C] uppercase transition-colors hover:bg-[#92713D] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Save Photo"}
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={clearPendingSelection}
                className="inline-flex items-center gap-1.5 border border-[#242426] px-4 py-2 text-xs tracking-[0.14em] text-[#D8D1C4] uppercase transition-colors hover:border-[#B08D57]/50 hover:text-[#F3EFE6] disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            </>
          ) : activePhotoUrl ? (
            confirmRemove ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleConfirmRemove}
                  className="border border-red-500 bg-red-600 px-3.5 py-2 text-xs font-semibold tracking-[0.12em] text-white uppercase disabled:opacity-50"
                >
                  {isPending ? "Removing..." : "Confirm Remove"}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setConfirmRemove(false)}
                  className="border border-[#242426] px-3.5 py-2 text-xs tracking-[0.12em] text-[#D8D1C4] uppercase"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmRemove(true)}
                className="inline-flex items-center gap-1.5 border border-[#242426] px-4 py-2 text-xs tracking-[0.12em] text-[#D8D1C4] uppercase transition-colors hover:border-red-500/50 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove Photo
              </button>
            )
          ) : null}
        </div>
      </div>
    </section>
  );
}
