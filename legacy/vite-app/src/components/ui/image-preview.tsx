"use client";

// 21st.dev "Image Preview" (Spectrum UI): a thumbnail that opens a full-screen
// lightbox. Adapted for Vite (plain <img> instead of next/image) and for Rota's chat:
// the thumbnail keeps its size while the photo loads, and the lightbox fills the phone.
import { useState } from "react";
import { X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import { cn } from "@/lib/utils";

interface ImagePreviewProps {
  /** Null while the link is still being fetched */
  src: string | null;
  alt?: string;
  className?: string;
}

export default function ImagePreview({ src, alt = "Photo", className }: ImagePreviewProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        disabled={!src}
        aria-label="Open photo"
        onClick={() => setIsOpen(true)}
        className={cn(
          "block cursor-pointer overflow-hidden rounded-xl bg-muted transition-opacity hover:opacity-90 disabled:cursor-default",
          className,
        )}
      >
        {src ? (
          <img src={src} alt={alt} draggable={false} className="size-full object-cover" />
        ) : (
          <span className="block size-full animate-pulse" />
        )}
      </button>

      <DialogPrimitive.Root open={isOpen} onOpenChange={setIsOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
          <DialogPrimitive.Content
            className="fixed inset-0 z-50 grid place-items-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] outline-none"
            onClick={() => setIsOpen(false)}
          >
            <DialogPrimitive.Title className="sr-only">{alt}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Tap anywhere to close.</DialogPrimitive.Description>
            <DialogPrimitive.Close
              className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 z-10 rounded-full bg-black/50 p-2 text-white hover:bg-black/75 focus:outline-none"
            >
              <X className="h-6 w-6" />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
            {src && <img src={src} alt={alt} className="max-h-full max-w-full rounded-lg object-contain" />}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}
