import { supabase } from './supabase'

/** Sends crashes to the admin portal's Errors list (a few per page load at most) */
export function startErrorReports() {
  const seen = new Set<string>()
  const report = (message: string, source?: string) => {
    if (seen.size >= 5 || seen.has(message)) return
    seen.add(message)
    void supabase
      .rpc('report_error', { p_message: message, p_source: source ?? null, p_url: location.pathname + location.search, p_ua: navigator.userAgent })
      .then(
        () => {},
        () => {},
      )
  }
  window.addEventListener('error', (e) => {
    if (!e.message) return // a resource that failed to load, not a crash
    report(e.message, e.error?.stack ?? `${e.filename}:${e.lineno}:${e.colno}`)
  })
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason
    report(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined)
  })
}
