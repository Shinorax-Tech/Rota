import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { photoUrl } from './photo'
import type { ExpenseFile } from './types'

/** Private bucket for receipts and bills (db/receipts.sql) */
export const RECEIPTS = 'receipts'
/** The bucket's own limit */
export const MAX_FILE_BYTES = 5 * 1024 * 1024
export const MAX_FILES = 5
export const RECEIPT_ACCEPT = 'image/*,application/pdf'

/** Receipts need to stay readable, so they are kept bigger than chat photos */
const MAX_SIDE = 2200
const TARGET = 900 * 1024

async function shrink(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(async () => {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(url)
    }
  })
  let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  let out: Blob | null = null
  for (let tries = 0; tries < 5; tries++) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    out = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85))
    if (out && out.size <= TARGET) return out
    scale *= 0.8
  }
  if (!out) throw new Error('encode failed')
  return out
}

/** What a picked file becomes before upload: photos are shrunk to a JPEG (dropping location data), PDFs stay as they are */
export async function prepareReceipt(file: File): Promise<{ blob: Blob; kind: ExpenseFile['kind']; error?: string }> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_FILE_BYTES) return { blob: file, kind: 'pdf', error: 'That PDF is over 5 MB.' }
    return { blob: file.type === 'application/pdf' ? file : new Blob([file], { type: 'application/pdf' }), kind: 'pdf' }
  }
  if (!file.type.startsWith('image/') && !/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name)) return { blob: file, kind: 'image', error: 'Only photos and PDFs can be attached.' }
  try {
    return { blob: await shrink(file), kind: 'image' }
  } catch {
    return { blob: file, kind: 'image', error: 'That photo couldn’t be opened. Try a screenshot or a PDF.' }
  }
}

/** Upload to the flat's folder. Returns the stored file, or an error message. */
export async function uploadReceipt(flat: string, blob: Blob, kind: ExpenseFile['kind'], name: string, addedBy: string): Promise<ExpenseFile | string> {
  const path = `${flat}/${crypto.randomUUID()}.${kind === 'pdf' ? 'pdf' : 'jpg'}`
  const { error } = await supabase.storage.from(RECEIPTS).upload(path, blob, { contentType: kind === 'pdf' ? 'application/pdf' : 'image/jpeg' })
  if (error) {
    if (/bucket not found/i.test(error.message)) return 'Receipts need the latest Rota update in the database. Ask the app admin to run receipts.sql.'
    return navigator.onLine ? 'The file couldn’t be uploaded. Try again in a moment.' : 'You’re offline. Try again when you’re back online.'
  }
  return { path, kind, name: name.slice(0, 80) || (kind === 'pdf' ? 'Bill.pdf' : 'Receipt.jpg'), size: blob.size, addedBy }
}

export async function deleteReceipts(paths: string[]) {
  if (paths.length) await supabase.storage.from(RECEIPTS).remove(paths)
}

/** A link to look at a stored receipt (valid for an hour) */
export const receiptUrl = (path: string) => photoUrl(path, RECEIPTS)

export function useReceiptUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!path) return
    let live = true
    void receiptUrl(path).then((u) => live && setUrl(u))
    return () => {
      live = false
    }
  }, [path])
  return path ? url : null
}

export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)
