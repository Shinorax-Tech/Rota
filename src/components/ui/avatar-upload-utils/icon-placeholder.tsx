"use client"

import * as React from "react"
import {
  CircleAlertIcon,
  CircleCheckIcon,
  FileArchiveIcon,
  FileIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FlipHorizontal2Icon,
  ImageIcon,
  Loader2Icon,
  LoaderCircleIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  RotateCwIcon,
  ShieldCheckIcon,
  UploadIcon,
  VideoIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "lucide-react"

// Only the icons the uploader uses, so the whole icon set isn't bundled
const LucideIcons: Record<string, React.ComponentType<React.ComponentProps<"svg">>> = {
  CircleAlertIcon,
  CircleCheckIcon,
  FileArchiveIcon,
  FileIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FlipHorizontal2Icon,
  ImageIcon,
  Loader2Icon,
  LoaderCircleIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  RotateCwIcon,
  ShieldCheckIcon,
  UploadIcon,
  VideoIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
}

/**
 * Faithful adaptation of shadcn's IconPlaceholder mechanism for this sandbox.
 * The original `<IconPlaceholder lucide="..." tabler="..." .../>` is resolved
 * at `shadcn add` time by the CLI to whichever icon library the project uses.
 * Here we resolve the `lucide` name directly against lucide-react (the
 * default/first library) so every icon still renders as the real icon.
 */
interface IconPlaceholderProps extends React.ComponentProps<"svg"> {
  lucide?: string
  tabler?: string
  hugeicons?: string
  phosphor?: string
  remixicon?: string
}

function IconPlaceholder({
  lucide,
  tabler,
  hugeicons,
  phosphor,
  remixicon,
  ...props
}: IconPlaceholderProps) {
  const name = lucide
  if (!name) return null
  const Icon = LucideIcons[name]
  if (!Icon) return null
  return <Icon {...props} />
}

export { IconPlaceholder, type IconPlaceholderProps }
export default IconPlaceholder
