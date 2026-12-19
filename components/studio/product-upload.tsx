"use client";

import { Check, ImageUp, LoaderCircle, RefreshCw, RotateCcw } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { ImageTile } from "@/components/ui/image-tile";
import { Pill } from "@/components/ui/pill";
import { cn } from "@/lib/cn";
import { UPLOAD_MAX_BYTES, UPLOAD_TYPES } from "@/lib/upload";

export type UploadStatus = "uploading" | "ready" | "failed";

/** Returns why a file can't be used, or null when it can. */
export function uploadProblem(file: File): string | null {
  if (!UPLOAD_TYPES.includes(file.type)) return "Use a JPG, PNG or WebP photo.";
  if (file.size > UPLOAD_MAX_BYTES) return "That photo is over 10 MB.";
  return null;
}

type ProductUploadProps = {
  /** An object URL of the picked photo, or null. */
  previewUrl: string | null;
  fileName?: string;
  /** Where the picked photo's upload is. */
  status?: UploadStatus;
  onRetry?: () => void;
  error?: string;
  onPick: (file: File) => void;
  inputRef: Ref<HTMLInputElement>;
  onChoose: () => void;
  className?: string;
};

/**
 * The product photo card. The file input has no name, so the photo is never
 * posted with the form: it goes from the browser straight to Cloudinary.
 */
export function ProductUpload({ previewUrl, fileName, status, onRetry, error, onPick, inputRef, onChoose, className }: ProductUploadProps) {
  return (
    <div className={cn("rounded-lg border-hairline border-line/25 bg-surface p-4", error && "border-danger", className)}>
      <input
        ref={inputRef}
        type="file"
        accept={UPLOAD_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onPick(file);
          event.target.value = "";
        }}
      />
      {previewUrl ? (
        <div className="flex items-center gap-4">
          <ImageTile src={previewUrl} alt="Your product photo" unoptimized className="size-20 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-body">{fileName}</p>
            <div role="status" className="mt-2">
              {status === "uploading" && (
                <Pill tone="subtle" size="sm" icon={LoaderCircle} className="[&_svg]:animate-spin motion-reduce:[&_svg]:animate-none">
                  Uploading
                </Pill>
              )}
              {status === "ready" && (
                <Pill tone="mint" size="sm" icon={Check}>
                  Uploaded
                </Pill>
              )}
            </div>
            {status === "failed" && (
              <Button variant="secondary" icon={RotateCcw} onClick={onRetry}>
                Try again
              </Button>
            )}
          </div>
          <IconButton icon={RefreshCw} label="Replace photo" onClick={onChoose} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-sm bg-mint">
            <ImageUp className="size-7" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 basis-40">
            <p className="font-display text-body">Upload product photo</p>
            <p className="mt-0.5 text-caption text-muted">JPG, PNG or WebP, up to 10 MB</p>
          </div>
          <Button variant="secondary" onClick={onChoose}>
            Choose file
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
