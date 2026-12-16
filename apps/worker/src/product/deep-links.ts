export interface DeepLinkEnv {
  ANDROID_APP_ID?: string
  ANDROID_SHA256_CERT_FINGERPRINTS?: string
  APPLE_APP_IDS?: string
}

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer'
}

const INVITE_CONTINUATION_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Rota · Household invitation</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 34rem; margin: 3rem auto; padding: 0 1.25rem; line-height: 1.5; color: #1f1b24; }
    h1 { font-size: 1.5rem; margin-bottom: 0.75rem; }
    p { margin: 0.75rem 0; }
  </style>
</head>
<body>
  <main>
    <h1>Join a household on Rota</h1>
    <p>Open this link in the Rota app on Android or iOS to sign in and submit an access request.</p>
    <p>No household details are shown here. After you submit a request in the app, a household owner or admin must approve it.</p>
    <p>If Rota is not installed yet, install the app first and then open this invitation link again or paste it on the Join screen.</p>
  </main>
</body>
</html>
`

/** Serve verified app-link associations and neutral invite continuation pages without leaking household details. */
export function handleDeepLinkRoutes(pathname: string, env: DeepLinkEnv): Response | null {
  if (pathname === '/.well-known/assetlinks.json') {
    const appId = env.ANDROID_APP_ID?.trim()
    const fingerprints = (env.ANDROID_SHA256_CERT_FINGERPRINTS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/.test(s))
    if (!appId || fingerprints.length === 0) {
      return Response.json(
        { error: { code: 'NOT_CONFIGURED', message: 'Android App Links not configured.', requestId: crypto.randomUUID() } },
        { status: 404, headers: SECURITY_HEADERS }
      )
    }
    return Response.json(
      [
        {
          relation: ['delegate_permission/common.handle_all_urls'],
          target: {
            namespace: 'android_app',
            package_name: appId,
            sha256_cert_fingerprints: fingerprints
          }
        }
      ],
      { status: 200, headers: SECURITY_HEADERS }
    )
  }

  if (pathname === '/.well-known/apple-app-site-association') {
    const appIds = (env.APPLE_APP_IDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/.test(s))
    if (appIds.length === 0) {
      return Response.json(
        { error: { code: 'NOT_CONFIGURED', message: 'iOS Universal Links not configured.', requestId: crypto.randomUUID() } },
        { status: 404, headers: SECURITY_HEADERS }
      )
    }
    return Response.json(
      {
        applinks: {
          details: [
            {
              appIDs: appIds,
              components: [{ '/': '/invite/*' }]
            }
          ]
        }
      },
      { status: 200, headers: SECURITY_HEADERS }
    )
  }

  if (/^\/invite\/[0-9a-f]{64}$/.test(pathname)) {
    return new Response(INVITE_CONTINUATION_HTML, {
      status: 200,
      headers: {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'"
      }
    })
  }

  return null
}
