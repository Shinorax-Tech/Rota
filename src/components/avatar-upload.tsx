"use client";

import * as React from "react";
import { type UploadAdapter, type UploadItem } from "@uploadcn/core";
import {
  Upload as UploadPrimitive,
  useUploadContext,
  useUploadSelector,
} from "@uploadcn/react";
import { cn } from "cn";
import { useCropQueue } from "@/components/ui/avatar-upload-utils/use-crop-queue";
import { ImageCropper } from "@/components/ui/avatar-upload-utils/image-cropper";
import {
  NativeButton,
  Upload,
  UploadTrigger,
} from "@/components/ui/avatar-upload-utils/upload";
import { CameraIcon, UserIcon, CircleAlertIcon } from "lucide-react";

interface AvatarUploadProps<TResult> {
  adapter?: UploadAdapter<TResult>;
  /** Current avatar URL, shown until a new one is uploaded. */
  src?: string | null;
  /** Output size in pixels (square). Default 512. */
  size?: number;
  /** Called with the upload result, or `null` when the avatar is removed. */
  onChange?: (item: UploadItem<TResult> | null) => void;
  name?: string;
  className?: string;
  /** Flat photo and other non-profile uses: what the round preview says to screen readers */
  previewLabel?: string;
  /** Shown in the circle when there's no photo yet */
  fallback?: React.ReactNode;
  cropTitle?: string;
  /** Output format of the crop. Default WebP. */
  outputType?: "image/webp" | "image/jpeg";
  /** Offer "Remove" for the photo that is already saved, not just a fresh upload */
  removable?: boolean;
  hint?: string;
}

function AvatarUpload<TResult = unknown>({
  adapter,
  src,
  size = 512,
  onChange,
  name,
  className,
  previewLabel = "Change profile photo",
  fallback,
  cropTitle = "Crop your photo",
  outputType = "image/webp",
  removable = false,
  hint = "JPG, PNG or WebP. Cropped to a square.",
}: AvatarUploadProps<TResult>) {
  const crops = useCropQueue();
  const { request } = crops;
  const transform = React.useCallback((file: File) => request(file), [request]);

  return (
    <Upload
      adapter={adapter}
      accept="image/*"
      maxSize={10 * 1000 * 1000}
      multiple={false}
      transform={transform}
      onSuccess={onChange}
      name={name}
      className={cn("w-auto flex-row items-center gap-4", className)}
    >
      <AvatarPreview fallbackSrc={src ?? null} label={previewLabel} fallback={fallback} />
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <UploadTrigger>
            <CameraIcon data-icon="inline-start" />
            {src ? "Change photo" : "Upload photo"}
          </UploadTrigger>
          <AvatarRemove saved={removable && !!src} onRemove={() => onChange?.(null)} />
        </div>
        <AvatarHint text={hint} />
      </div>
      <ImageCropper
        file={crops.current}
        cropShape="round"
        aspect={1}
        output={{
          maxWidth: size,
          maxHeight: size,
          type: outputType,
          quality: outputType === "image/jpeg" ? 0.85 : 0.9,
        }}
        onCrop={crops.complete}
        onCancel={crops.skip}
        title={cropTitle}
      />
    </Upload>
  );
}

function useAvatarItem() {
  const { uploader } = useUploadContext();
  return useUploadSelector(uploader, (state) => state.items.at(-1) ?? null);
}

function AvatarPreview({ fallbackSrc, label, fallback }: { fallbackSrc: string | null; label: string; fallback?: React.ReactNode }) {
  const item = useAvatarItem();
  const { openFileDialog } = useUploadContext();
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const uploading =
    item &&
    (item.status === "uploading" ||
      item.status === "queued" ||
      item.status === "validating");

  return (
    <button
      type="button"
      onClick={openFileDialog}
      aria-label={label}
      className="group/avatar relative size-20 shrink-0 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="absolute inset-1 flex items-center justify-center overflow-hidden rounded-full bg-muted text-muted-foreground">
        {item && item.status !== "rejected" && item.status !== "cancelled" ? (
          <UploadPrimitive.Item
            item={item}
            render={<span className="contents" />}
          >
            <UploadPrimitive.Preview
              thumbnailSize={256}
              className="size-full animate-in object-cover duration-300 fade-in-0 motion-reduce:animate-none"
            />
          </UploadPrimitive.Item>
        ) : fallbackSrc ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote avatar URL of unknown origin
          <img src={fallbackSrc} alt="" className="size-full object-cover" />
        ) : (
          (fallback ?? <UserIcon className="size-8" aria-hidden />)
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-background/60 opacity-0 transition-opacity group-hover/avatar:opacity-100 group-focus-visible/avatar:opacity-100">
          <CameraIcon className="size-5" aria-hidden />
        </span>
      </span>
      {item ? (
        <UploadPrimitive.Item
          item={item}
          render={<span className="contents" />}
        >
          <UploadPrimitive.Progress
            className={cn(
              "pointer-events-none absolute inset-0 transition-opacity",
              !uploading && "opacity-0",
            )}
            render={(props, state) => (
              <svg
                {...(props as React.ComponentProps<"svg">)}
                viewBox="0 0 100 100"
                aria-hidden={!uploading}
              >
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  strokeWidth="4"
                  className="stroke-muted"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - state.percent / 100)}
                  className="origin-center -rotate-90 stroke-primary transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none"
                />
              </svg>
            )}
          />
        </UploadPrimitive.Item>
      ) : null}
    </button>
  );
}

function AvatarRemove({ onRemove, saved }: { onRemove: () => void; saved: boolean }) {
  const item = useAvatarItem();
  const { uploader } = useUploadContext();
  if (!item && !saved) return null;
  return (
    <NativeButton
      variant="ghost"
      size="sm"
      onClick={() => {
        uploader.remove();
        onRemove();
      }}
    >
      Remove
    </NativeButton>
  );
}

function AvatarHint({ text }: { text: string }) {
  const item = useAvatarItem();
  if (item?.status === "error" || item?.status === "rejected") {
    return (
      <p className="inline-flex items-center gap-1 text-xs text-destructive">
        <CircleAlertIcon className="size-3" aria-hidden />
        {item.issues[0]?.message ?? item.error?.message}
      </p>
    );
  }
  return (
    <p className="text-xs text-muted-foreground">
      {text}
    </p>
  );
}

export { AvatarUpload, type AvatarUploadProps };

export default AvatarUpload;
