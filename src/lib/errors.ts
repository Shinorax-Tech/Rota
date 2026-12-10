import { onSupabaseFailure, supabase } from './supabase'

/**
 * Error tracking: sends what breaks on someone's phone to the admin portal's Errors tab
 * (supabase/error-tracking.sql). Covers crashes, failed promises, screens that fail to draw
 * (React) and failed database calls. The server scrubs secrets again and rate-limits.
 */

export type ErrorKind = 'crash' | 'promise' | 'render' | 'network'

/** What the app is showing right now; set by the app as people move around */
const context: { flat?: string; tab?: string } = {}
export const setErrorContext = (next: Partial<typeof context>) => Object.assign(context, next)

declare const __APP_RELEASE__: string
const release = typeof __APP_RELEASE__ === 'string' ? __APP_RELEASE__ : 'dev'

/** A short device name, e.g. "iPhone · iOS 18.2 · Safari · installed" (never the full browser string) */
export function deviceName(ua = navigator.userAgent) {
  const os =
    /iPhone|iPad|iPod/.test(ua) ? `${ua.match(/iPad/) ? 'iPad' : 'iPhone'} · iOS ${(ua.match(/OS (\d+)[_.](\d+)/) ?? []).slice(1, 3).join('.')}`
    : /Android/.test(ua) ? `Android ${ua.match(/Android (\d+)/)?.[1] ?? ''}`.trim()
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'Mac'
    : /Linux/.test(ua) ? 'Linux'
    : 'Other'
  const browser =
    /Edg\//.test(ua) ? 'Edge'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome'
    : /Safari/.test(ua) ? 'Safari'
    : 'Browser'
  const installed = matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone
  return [os, browser, installed ? 'installed' : ''].filter(Boolean).join(' · ')
}

/** Removes things that shouldn't leave the phone: query strings, emails, tokens, PINs */
export function scrub(text: string) {
  return text
    .replace(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi, '<email>')
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, '<token>')
    .replace(/(sb_[a-z]+_[\w-]{10,}|sk-[\w-]{10,})/g, '<key>')
    .replace(/((?:pin|password|token|apikey|api_key|authorization|secret)["']?\s*[:=]\s*["']?)[^\s"',&}]+/gi, '$1<hidden>')
    .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/g, '$1')
}

const sent = new Set<string>()
let budget = 10 // per page load; the server has its own limits too

export function reportError(kind: ErrorKind, message: string, details?: string) {
  const msg = scrub(message || 'Unknown error').slice(0, 300)
  const key = `${kind}:${msg}`
  if (budget <= 0 || sent.has(key)) return
  sent.add(key)
  budget--
  const page = [location.pathname === '/' ? '' : location.pathname, context.tab].filter(Boolean).join(' · ') || '/'
  void supabase
    .rpc('report_error', {
      p_message: msg,
      p_source: details ? scrub(details).slice(0, 4000) : null,
      p_kind: kind,
      p_page: page,
      p_device: deviceName(),
      p_release: release,
      p_flat: context.flat ?? null,
    })
    .then(
      () => {},
      () => {},
    )
}

const describe = (e: unknown) => (e instanceof Error ? e.message : typeof e === 'string' ? e : JSON.stringify(e) ?? String(e))

/** Starts listening; call once before the app draws */
export function startErrorReports() {
  window.addEventListener('error', (e) => {
    if (!e.message) return // a resource that failed to load, not a crash
    if (/^Script error\.?$/.test(e.message)) return // from a browser extension or another site, nothing to see
    reportError('crash', e.message, e.error?.stack ?? `${e.filename}:${e.lineno}:${e.colno}`)
  })
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason
    if (r?.name === 'AbortError') return
    reportError('promise', describe(r), r instanceof Error ? r.stack : undefined)
  })
  onSupabaseFailure((f) => reportError('network', f.message, f.details))
}

/** For React's createRoot: a screen that failed to draw (componentStack says which one) */
export function reportRenderError(error: unknown, info: { componentStack?: string | null }) {
  const stack = error instanceof Error ? error.stack : undefined
  reportError('render', describe(error), [stack, info.componentStack?.trim()].filter(Boolean).join('\n\nComponents:\n'))
}
