import type { UploadAdapter } from '@uploadcn/core'
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I
export const newApartmentId = () => Array.from({ length: 6 }, () => ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)]).join('')

export const COLORS = ['#7c5cff', '#e08a00', '#db2777', '#2563eb', '#0d9488', '#65a30d']

/** Uploads an (already cropped) photo to the avatars bucket with progress; returns its public URL */
export function uploadAvatar(file: Blob, onProgress?: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<string> {
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${newId()}.${ext}`
  const url = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/avatars/${path}`
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.setRequestHeader('apikey', key)
    xhr.setRequestHeader('Authorization', `Bearer ${key}`)
    xhr.setRequestHeader('Content-Type', file.type || 'image/jpeg')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded, e.total)
    xhr.onload = () =>
      xhr.status < 300
        ? resolve(supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl)
        : reject(new Error('The photo could not be uploaded.'))
    xhr.onerror = () => reject(new Error('The photo could not be uploaded.'))
    signal?.addEventListener('abort', () => {
      xhr.abort()
      reject(new DOMException('Aborted', 'AbortError'))
    })
    xhr.send(file)
  })
}

/** uploadcn adapter for the AvatarUpload component: sends the cropped photo to Supabase */
export const avatarAdapter: UploadAdapter<string> = {
  name: 'supabase-avatars',
  upload: ({ file, signal, onProgress }) => uploadAvatar(file, (l, t) => onProgress(l, t), signal),
}
