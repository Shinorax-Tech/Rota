// Runs before the page paints so dark mode never flashes white first.
// Choice: 'system' (default), 'light' or 'dark'; see src/lib/theme.ts
;(function () {
  try {
    var pick = localStorage.getItem('rota:theme') || 'system'
    var dark = pick === 'dark' || (pick === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
    var meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', dark ? '#0d0a14' : '#ffffff')
  } catch (e) {}
})()
