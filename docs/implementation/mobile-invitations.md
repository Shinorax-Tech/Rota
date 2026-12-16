# Mobile invitation setup

The product entry point is `apps/client/lib/product/main.dart`. Provide `CLERK_PUBLISHABLE_KEY`, `API_ORIGIN`, and `INVITATION_ORIGIN` at build time. The invitation origin must be an HTTPS origin without a path, query, or credentials. Invitation URLs use `/invite/<opaque-token>`. Opening one presents an access request after sign-in; it does not admit a user.

The checked-in runners use temporary development identifiers: Android `dev.rota.rota_probe` and iOS `dev.rota.rotaProbe`. They are not registered or intended for store release. Before verified links can work in an installed app, choose and register the invitation domain, final Android application ID and signing certificate fingerprints, Apple team and bundle IDs:

- Android: pass `-PROTA_APPLICATION_ID=<final-id>` and `-PROTA_INVITE_HOST=<your-domain>` to Gradle (wired into `apps/client/android/app/build.gradle.kts` and `AndroidManifest.xml`).
- iOS: set your final Bundle Identifier and Team ID in Xcode, copy `apps/client/ios/Runner/Runner.entitlements.example` to `Runner.entitlements`, and replace `invite.invalid` with your registered domain.
- Worker: configure `ANDROID_APP_ID`, `ANDROID_SHA256_CERT_FINGERPRINTS`, and `APPLE_APP_IDS` on the product Worker (`apps/worker/src/product/deep-links.ts` serves `/.well-known/assetlinks.json`, `/.well-known/apple-app-site-association`, and the neutral `/invite/<opaque-token>` continuation page without household details).

Test cold and warm opens, sign-in continuation, malformed and untrusted links, native sharing, expiration, approval, sign-out and restart on signed physical Android and iOS devices. Verify links against the actual domain association and signing identities. A debug build with a generated runner does not establish those release properties.

Clerk data uses platform secure storage in the product entry point. This remains a development implementation until the pinned Clerk beta, storage failure and revocation behavior, sign-out cleanup, backup/restore and the supported OS configurations have been verified on both platforms.
