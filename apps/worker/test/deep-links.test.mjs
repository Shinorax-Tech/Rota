import test from 'node:test'
import assert from 'node:assert/strict'
import { handleDeepLinkRoutes } from '../src/product/deep-links.ts'

test('deep link associations fail closed when unconfigured and render valid payloads when configured', async () => {
  assert.equal(handleDeepLinkRoutes('/.well-known/assetlinks.json', {})?.status, 404)
  assert.equal(handleDeepLinkRoutes('/.well-known/apple-app-site-association', {})?.status, 404)

  const fingerprint = Array.from({ length: 32 }, () => 'AA').join(':')
  const assetLinks = handleDeepLinkRoutes('/.well-known/assetlinks.json', {
    ANDROID_APP_ID: 'com.rotatogether.app',
    ANDROID_SHA256_CERT_FINGERPRINTS: fingerprint
  })
  assert.equal(assetLinks?.status, 200)
  const assetJson = await assetLinks.json()
  assert.equal(assetJson[0].target.package_name, 'com.rotatogether.app')
  assert.deepEqual(assetJson[0].target.sha256_cert_fingerprints, [fingerprint])

  const aasa = handleDeepLinkRoutes('/.well-known/apple-app-site-association', {
    APPLE_APP_IDS: 'TEAM123456.com.rotatogether.app'
  })
  assert.equal(aasa?.status, 200)
  const aasaJson = await aasa.json()
  assert.deepEqual(aasaJson.applinks.details[0].appIDs, ['TEAM123456.com.rotatogether.app'])
  assert.deepEqual(aasaJson.applinks.details[0].components, [{ '/': '/invite/*' }])
})

test('invite route serves neutral continuation page without echoing token', async () => {
  const token = 'a'.repeat(64)
  const res = handleDeepLinkRoutes(`/invite/${token}`, {})
  assert.equal(res?.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
  const html = await res.text()
  assert.equal(html.includes(token), false)
  assert.equal(html.includes('No household details are shown here'), true)
  assert.equal(handleDeepLinkRoutes('/invite/not-a-valid-token', {}), null)
})
