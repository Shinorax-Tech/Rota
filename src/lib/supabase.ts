import type { UploadAdapter } from '@uploadcn/core'
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

/**
 * Every phone gets its own Supabase session (an anonymous sign-in, no email).
 * Logging in with username + PIN ties it to a Rota account, and the database
 * rules only show that account's flats. If anonymous sign-ins are off, the app
 * carries on with the public key as before.
 */
let starting: Promise<void> | null = null
export function ensureSession() {
  starting ??= (async () => {
    const { data } = await supabase.auth.getSession()
    if (!data.session) await supabase.auth.signInAnonymously()
  })()
    .catch(() => {})
    .finally(() => (starting = null))
  return starting
}

/** Calls a database function; `missing` when it isn't installed yet (lockdown.sql not run) */
export async function rpcOrMissing<T>(fn: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(fn, args)
  if (error && (error.code === 'PGRST202' || /could not find the function/i.test(error.message))) return { missing: true as const }
  return { missing: false as const, data: data as T, error }
}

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
  return supabase.auth.getSession().then(({ data }) => send(data.session?.access_token))
  function send(token?: string) {
    return new Promise<string>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', url)
      xhr.setRequestHeader('apikey', key)
      xhr.setRequestHeader('Authorization', `Bearer ${token ?? key}`)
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
}

/** uploadcn adapter for the AvatarUpload component: sends the cropped photo to Supabase */
export const avatarAdapter: UploadAdapter<string> = {
  name: 'supabase-avatars',
  upload: ({ file, signal, onProgress }) => uploadAvatar(file, (l, t) => onProgress(l, t), signal),
}
