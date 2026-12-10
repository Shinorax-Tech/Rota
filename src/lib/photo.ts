import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Private bucket for chat photos (supabase/chat-photos.sql) */
export const CHAT_PHOTOS = 'chat-photos'
/** Private bucket for the flat's own photo (supabase/flat-photo.sql) */
export const FLAT_PHOTOS = 'flat-photos'

/** Aim for about 200 KB; the bucket refuses anything over 1 MB */
const TARGET_BYTES = 200 * 1024
const MAX_SIDE = 1600

async function decode(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Some formats (and older Safari) only decode through an <img>
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', quality))

/** Shrink a photo to a JPEG of roughly 200 KB (longest side at most 1600 px), dropping location data */
export async function compressPhoto(file: Blob): Promise<Blob> {
  const img = await decode(file)
  let scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  for (let tries = 0; tries < 6; tries++) {
    canvas.width = Math.max(1, Math.round(img.width * scale))
    canvas.height = Math.max(1, Math.round(img.height * scale))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff' // transparent PNGs get a white background, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    for (const q of [0.82, 0.72, 0.62]) {
      const blob = await toJpeg(canvas, q)
      if (blob.size <= TARGET_BYTES) return blob
      if (q === 0.62 && tries === 5) return blob
    }
    scale *= 0.8
  }
  return toJpeg(canvas, 0.6)
}

// Signed links last an hour; keep them for 50 minutes so a phone doesn't fetch them twice
const cache = new Map<string, { url: string; until: number }>()

export async function photoUrl(path: string, bucket = CHAT_PHOTOS): Promise<string | null> {
  const key = `${bucket}:${path}`
  const hit = cache.get(key)
  if (hit && hit.until > Date.now()) return hit.url
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60)
  if (error || !data) return null
  cache.set(key, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 })
  return data.signedUrl
}

/** A viewable link for a photo in the private bucket (or a local preview while it uploads) */
export function usePhotoUrl(path: string | null | undefined, local?: string, bucket = CHAT_PHOTOS): string | null {
  const [url, setUrl] = useState<string | null>(local ?? (path ? (cache.get(`${bucket}:${path}`)?.url ?? null) : null))
  useEffect(() => {
    if (local) return setUrl(local)
    if (!path) return setUrl(null)
    let live = true
    void photoUrl(path, bucket).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [path, local, bucket])
  return url
}

/** The flat's photo, as a viewable link (null when it has none or it can't be read) */
export const useFlatPhoto = (path: string | null | undefined) => usePhotoUrl(path, undefined, FLAT_PHOTOS)
