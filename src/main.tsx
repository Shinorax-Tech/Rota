import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { startErrorReports } from './lib/errors'
import { followSystemTheme } from './lib/theme'

followSystemTheme()

// Crashes on people's phones show up in the admin portal's Errors list
startErrorReports()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// After a new deploy, an app left open still points at the old files. If one of them
// is gone, load the new version instead of showing a blank screen (once a minute at most).
window.addEventListener('vite:preloadError', (e) => {
  const last = Number(sessionStorage.getItem('rota:reloaded-for-update') ?? 0)
  if (Date.now() - last < 60000) return
  e.preventDefault()
  sessionStorage.setItem('rota:reloaded-for-update', String(Date.now()))
  location.reload()
})

// Installable PWA + push reminders: register the service worker (also on localhost)
if ('serviceWorker' in navigator) {
  // When a new version of Rota is deployed, the new service worker takes over and the
  // page reloads once, so people see the update without closing the app twice
  const hadController = !!navigator.serviceWorker.controller
  let reloaded = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return
    reloaded = true
    location.reload()
  })
  // The service worker opens the saved copy of Rota straight away and checks for a newer
  // one. If there is one: switch now if Rota only just opened, otherwise the next time
  // it goes into the background, so nobody loses what they were typing
  const openedAt = Date.now()
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type !== 'rota:update' || reloaded) return
    if (Date.now() - openedAt < 5000) {
      reloaded = true
      location.reload()
      return
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && !reloaded) {
        reloaded = true
        location.reload()
      }
    })
  })
  window.addEventListener('load', async () => {
    const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    // An installed app is often resumed rather than reopened: check for updates then too
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update()
    })
  })
}
