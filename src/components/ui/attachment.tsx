// 21st.dev "Attachment States" (uiable): a file row that shows where it is in its life:
// waiting, uploading, processing, failed or done, with matching icon, colours and actions.
// The registry entry shipped only the demo, so these parts are rebuilt to its API and look,
// in Rota's tokens: Attachment, AttachmentMedia, AttachmentContent, AttachmentTitle,
// AttachmentDescription, AttachmentActions and AttachmentAction.
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export type AttachmentState = "idle" | "uploading" | "processing" | "error" | "done";

const attachmentVariants = cva("group/attachment flex items-center gap-3 rounded-2xl border bg-background p-2.5 pr-2 transition-colors", {
  variants: {
    state: {
      idle: "border-dashed",
      uploading: "",
      processing: "",
      error: "border-destructive/40 bg-destructive/5",
      done: "",
    },
  },
  defaultVariants: { state: "done" },
});

const StateContext = React.createContext<AttachmentState>("done");

export function Attachment({ state = "done", className, ...props }: React.ComponentProps<"div"> & VariantProps<typeof attachmentVariants>) {
  return (
    <StateContext.Provider value={state ?? "done"}>
      <div data-slot="attachment" data-state={state} className={cn(attachmentVariants({ state }), className)} {...props} />
    </StateContext.Provider>
  );
}

/** The square on the left: an icon, or a thumbnail */
export function AttachmentMedia({ className, ...props }: React.ComponentProps<"div">) {
  const state = React.useContext(StateContext);
  return (
    <div
      data-slot="attachment-media"
      className={cn(
        "grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted text-muted-foreground",
        state === "error" && "bg-destructive/10 text-destructive",
        className,
      )}
      {...props}
    />
  );
}

export function AttachmentContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="attachment-content" className={cn("min-w-0 flex-1", className)} {...props} />;
}

export function AttachmentTitle({ className, ...props }: React.ComponentProps<"p">) {
  const state = React.useContext(StateContext);
  return (
    <p
      data-slot="attachment-title"
      className={cn("truncate text-sm font-medium", (state === "uploading" || state === "idle") && "text-muted-foreground", className)}
      {...props}
    />
  );
}

export function AttachmentDescription({ className, ...props }: React.ComponentProps<"p">) {
  const state = React.useContext(StateContext);
  return (
    <p data-slot="attachment-description" className={cn("truncate text-xs text-muted-foreground", state === "error" && "text-destructive", className)} {...props} />
  );
}

export function AttachmentActions({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="attachment-actions" className={cn("flex shrink-0 items-center gap-0.5", className)} {...props} />;
}

export function AttachmentAction({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      data-slot="attachment-action"
      className={cn(
        "grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40",
        className,
      )}
      {...props}
    />
  );
}
