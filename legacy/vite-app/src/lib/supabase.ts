import type { UploadAdapter } from '@uploadcn/core'
import { createClient } from '@supabase/supabase-js'

export type SupabaseFailure = { message: string; details: string }
let failureListener: ((f: SupabaseFailure) => void) | null = null
/** Error tracking (lib/errors.ts) listens here for database calls that fail */
export const onSupabaseFailure = (fn: (f: SupabaseFailure) => void) => (failureListener = fn)

// Postgres / PostgREST codes that mean "the app asked for something wrong", not "you may not" or
// "that's a normal no": a missing column or table, bad input, a broken rule
const BUG_CODES = /^(42703|42P01|42883|42804|42601|22P02|22001|23502|23503|23514|PGRST1\d\d|PGRST204)$/

/** fetch for Supabase that tells error tracking about server errors, bugs and dropped connections */
async function trackedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
  const what = url.pathname.replace(/^\/(rest|storage|functions|auth)\/v1\//, '$1 ').replace(/^rest rpc\//, 'rpc ')
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
  const quiet = /report_error/.test(url.pathname) // never report a failed report
  try {
    const res = await fetch(input, init)
    if (!res.ok && !quiet && failureListener) {
      let body: { code?: string; message?: string; hint?: string; details?: string } = {}
      try {
        body = await res.clone().json()
      } catch {
        /* not JSON */
      }
      if (res.status >= 500 || (body.code && BUG_CODES.test(body.code)))
        failureListener({
          message: `${what} failed (${res.status}${body.code ? ` ${body.code}` : ''}): ${body.message ?? res.statusText}`,
          details: [`${method} ${url.pathname}`, body.details, body.hint].filter(Boolean).join('\n'),
        })
    }
    return res
  } catch (e) {
    // A dropped connection while online (offline is normal on a phone)
    if (!quiet && failureListener && navigator.onLine && !(e instanceof DOMException && e.name === 'AbortError'))
      failureListener({ message: `${what} could not be reached: ${e instanceof Error ? e.message : String(e)}`, details: `${method} ${url.pathname}` })
    throw e
  }
}

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  global: { fetch: trackedFetch },
})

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
