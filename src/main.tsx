import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Installable PWA + push reminders: register the service worker
// (also locally, so reminders can be tested on the work branch)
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
  window.addEventListener('load', async () => {
    const reg = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    // An installed app is often resumed rather than reopened: check for updates then too
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update()
    })
  })
}
