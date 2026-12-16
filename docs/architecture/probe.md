# Rota architecture probe

This is a disposable test of [TRD §17](../../TRD.md#17-open-decisions-and-proof-of-concept-gates). The synthetic note is a small substitute for household state. It has no chat UI or production table counterpart. Use only synthetic accounts and content.

## Local validation on 16 December 2026

| Area | Evidence | Still to prove |
|---|---|---|
| Identity | Locally signed RS256 sessions, issuer, audience, origin, expiry, stable subject mapping and signed Clerk webhook verification including deletion replay | Real Clerk sessions, refresh, revocation, key rotation and hosted deletion policy |
| Access | Flat isolation, recent MFA plus operator flag, successful access audit | Browser sign-in and real second-factor claims |
| Writes | SQLite rollback and retry tests plus a clean local D1 migration, scoped reads and writes in workerd | Hosted D1 limits, restore and staging migrations |
| Files and events | Local workerd with private R2 round trip, Durable Object WebSocket upgrade, missed event recovery, access denial and socket closure on the next broadcast after removal | Hosted behavior, expiry timing, idle socket cleanup and scale |
| Delivery | Injected responses for push and email eligibility, opt-out and error classification | Queue consumer, delivery deduplication, real FCM/APNs and Resend adapters, unsubscribe endpoint and device receipt |
| Mobile | Flutter 3.50.3, Dart 3.14.3, generated client, resolved lockfile, clean analysis, two passing widget tests and a verified Android debug APK | iOS, live sign-in, secure persistence and real devices |
| Release | Wrangler dry run with DB, ROOMS and FILES bindings | CI execution, separate staging bindings, deployment and rollback |

Nine tests use Node SQLite and simulated bindings. A separate integration test ran the Worker bundle on workerd through Miniflare. Both suites, TypeScript and the generated-client check passed locally. The [CI workflow](../../.github/workflows/architecture-probe.yml) still needs an independent run.

The Android debug build of `dev.rota.rota_probe` version 0.1.0 targets API 36 with minimum API 24. APK Signature Scheme v2 verified and the Linux and Windows copies had matching SHA-256 checksums. The passkeys_doctor 1.7.1 Android plugin emitted a deprecated API warning during compilation. No device installation or provider sign-in was tested.

### Development deployment verified on 2026-12-16

Wrangler environment `dev` uses the separate `rota-dev` Worker, D1 database and private R2 bucket. Worker version `2ee9bc39-d54a-464d-8644-63ffb58f1e0a` passed the [health check](https://rota-dev.tlinsy-india.workers.dev/api/v1/health). Migration `0001_probe.sql` ran against an empty application schema. Keep local migrations on `rota-local`.

The existing Clerk development endpoint now sends user creation, update and deletion events to `/webhooks/clerk`. A synthetic user appeared in D1 before any authenticated request. A Clerk backend-issued development session with audience `rota-probe` passed the membership check. The live test verified note retry and readback, matching WebSocket notification, private R2 byte equality, and denial of admin and unrelated flat access. The test session was revoked. Clerk does not require MFA globally. Successful MFA operator access and interactive device sign-in remain unverified.

For a configured Android debug build, run `wsl.exe -d Ubuntu -u rota --exec bash scripts/validate-wsl.sh android --dev`. This includes only `CLERK_PUBLISHABLE_KEY`, `API_ORIGIN` and `PROBE_FLAT` from `apps/client/.env.local`. The default build remains unconfigured. Only use synthetic data in this environment.

### Windows and Ubuntu

Windows Application Control still blocks the Windows binaries. Leave protections enabled and use the local WSL 2 Ubuntu environment. From PowerShell at the repository root run

```powershell
wsl.exe -d Ubuntu -u rota --exec bash scripts/validate-wsl.sh worker
wsl.exe -d Ubuntu -u rota --exec bash scripts/validate-wsl.sh android
```

The [script](../../scripts/validate-wsl.sh) expects the Ubuntu build user's SDKs under ~/sdk, OpenJDK 21, Android platforms 35 and 36, Build Tools 36.0.0, CMake 3.22.1 with Ninja and NDK 28.2.13676358. Install shared SDK packages once before running builds. Concurrent first-time Gradle downloads can leave an incomplete CMake installation.

Each invocation works in a fresh Linux directory printed at startup and retains that directory for diagnosis. The Android check copies the development runner into that directory and copies a verified debug APK into apps/client/build/app/outputs/flutter-apk. No provider credentials are copied. Without test configuration the APK displays the setup message. Use the manual Flutter steps below for a configured build.

## Reproduce from a checkout

Use Node 26.13.1. From the repository root in PowerShell run

```powershell
Set-Location apps/worker
npm.cmd ci
npm.cmd test
npm.cmd run test:runtime
```

The first suite runs TypeScript, compares the generated Dart source to the [OpenAPI contract](../../packages/api-contract/probe.yaml) and runs the isolated tests. After intentional contract edits run `npm.cmd run generate` and inspect the result. The generator covers just the two mobile operations. The separate runtime test bundles the Worker and boots disposable Miniflare bindings. It needs no cloud account. Never substitute the SQLite suite for a passing runtime check.

For an interactive Worker on a compatible host, run `npm.cmd run migrate` then `npm.cmd run dev`. Visit `http://localhost:8787/api/v1/health`. The admin shell at `/admin/` is public static content. Data access goes through the protected endpoint. Unconfigured identity fails closed. Local Wrangler data persists under .wrangler, separate from test fixtures.

## Optional Clerk test instance

1. Copy .dev.vars.example to .dev.vars in apps/worker. Use a development issuer, its RSA public key in SPKI PEM format, a webhook signing secret and the exact browser origin. Configure the test instance's session claims to include the matching audience. Never put a private signing key or webhook secret in a client. A pinned verification key is for this experiment only.
2. For the browser, create ignored public/admin/clerk.local.json containing just the public test values `{"publishableKey":"pk_test_…","frontendApi":"your-instance.clerk.accounts.dev"}`. Serve from the same origin. Only the test Clerk domain pattern is accepted. Require MFA and verify the session's second-factor age claim with the real instance.
3. For disposable local D1 only, replace the synthetic placeholder below with a test user's verified Clerk subject. Run from apps/worker. The test operator grant must be explicitly provisioned separately from membership.

```powershell
npx.cmd wrangler d1 execute rota-local --local --command "INSERT OR IGNORE INTO app_users(subject) VALUES ('user_fixture'); INSERT OR IGNORE INTO flats VALUES ('probe'); INSERT OR IGNORE INTO memberships VALUES ('probe','user_fixture');"
npx.cmd wrangler d1 execute rota-local --local --command "UPDATE app_users SET operator=1 WHERE subject='user_fixture';"
```

4. Verify both the denied ordinary account and the MFA operator. POST signed Clerk events to /webhooks/clerk in a separately approved test environment. Deletion disables the subject. The prototype retains a tombstone and does not implement the full privacy workflow.

## Flutter on a compatible host

Use Flutter 3.50.3. From apps/client on a compatible host, use the checked-in development runners:

```powershell
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=CLERK_PUBLISHABLE_KEY=pk_test_REPLACE --dart-define=API_ORIGIN=https://REPLACE.invalid --dart-define=PROBE_FLAT=probe
```

Use an HTTPS test origin reachable by the device. On an unconfigured build the app displays a setup message. The probe keeps Clerk session data in memory and requests a new login after process restart. The [Clerk Flutter package](https://pub.dev/packages/clerk_flutter/versions/0.0.18-beta) is pinned to a beta release. Validate support, native configuration and session persistence before adopting it.

## Exit criteria

Require evidence of a real sign-in and private write/read on Android and iOS, an isolated operator access check, signed webhooks, a D1 migration from empty, private R2 transfer, realtime reconnect, push on both platforms and email delivery followed by a suppressed retry after opt-out. Record environment, revision and outcome without credentials or user data. Validate the other §17 gates including location, privacy and operations before dependent release work.

No staging resources are provisioned here. Do not deploy the local configuration. Before a staging rollout create isolated bindings, configure secrets through provider tooling, add abuse limits, verify session revocation and key rotation, and test backups and rollback. Roll back a failed staging release to its prior compatible Worker while preserving evidence and stopping any affected delivery consumers. Keep the legacy Supabase environment separate.
