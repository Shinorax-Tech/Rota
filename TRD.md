# Rota — Technical Requirements Document

> **Status** • Target architecture for public launch. Validate §17 before dependent work. Product decisions still open are listed in PRD §13.
>
> Follow the [PRD](./PRD.md), [business rules](./BUSINESS_RULES.md), [permission matrix](./PERMISSIONS.md), [design guide](./design.md) and [acceptance criteria](./ACCEPTANCE_CRITERIA.md).

## 1. Technical direction

Rota will use Flutter for the Android and iOS member apps, Clerk for identity, and a serverless application backend hosted on Cloudflare. A browser-based web client is provided for platform administration only; member-facing household workflows are mobile-only. Cloudflare should own the API, database, file storage, caching, realtime coordination, scheduled work, admin-portal hosting, and operational telemetry wherever its services fit. Clerk, FCM/APNs and Resend provide external identity and delivery services.

The backend should start as a **modular monolith**, not a set of independently deployed microservices. One versioned API Worker owns request validation, Clerk-token verification, application authorization, business rules, and all database access. Cloudflare services are added around that API where there is a clear need:

- **Flutter:** member-facing Android and iOS clients.
- **Admin portal:** browser-only platform operations interface; no member-facing web app or PWA.
- **Clerk:** managed user identity, sign-in/sign-up, account recovery, and authentication sessions.
- **Cloudflare Workers:** application API and static web asset delivery.
- **Cloudflare D1:** relational source of truth.
- **Cloudflare R2:** private user/flat file storage.
- **Cloudflare Durable Objects:** low-latency, per-flat realtime coordination.
- **Cloudflare Queues and Cron Triggers:** reliable asynchronous and scheduled work.
- **Cloudflare Workers Cache API / CDN:** static asset delivery and carefully selected public cache entries.
- **Cloudflare KV:** optional, non-authoritative cache/configuration data only.
- **Cloudflare Analytics Engine and Workers observability:** operational metrics and logs, with application-level error reporting in the platform.

The Flutter app must communicate with the backend through a documented API. It must not connect directly to D1, R2, Durable Objects, or other privileged Cloudflare bindings.

## 2. Scope and assumptions

### In scope

- Replace the current React/Vite user interface with Flutter.
- Replace Supabase database access, realtime, storage, server functions, and push orchestration with Cloudflare-managed runtime services where feasible.
- Use Clerk for authentication and identity lifecycle; keep flat membership, roles, and application profiles in Rota’s database.
- Preserve the product behaviors in the PRD, subject to security review and product decisions called out here.
- Ship member apps for Android and iOS and a separate browser-based platform-admin portal only.
- Design for public registration and use, with private-by-default household data, server-enforced tenant isolation, and anti-abuse controls.
- Exclude flat chat and receipt OCR from launch. Do not include their APIs, data models, storage, notifications, or client features in the initial release.
- Start with a new production environment and empty application database. There are no production users or account records to migrate.
- Keep operational dependencies and data boundaries explicit.

### Not assumed

- A one-step conversion or automatic translation of existing React components into Flutter.
- That every third-party platform dependency can be eliminated. Apple/Google operating systems, app distribution, native push providers, and developer toolchains remain outside Cloudflare.
- That current Supabase development/test accounts or data should be imported into production.
- That current application source and schemas can be migrated without redesign or review.
- That offline writes, background location tracking, or payment processing are required.

## 3. Proposed stack

| Layer | Proposed technology | Responsibility |
|---|---|---|
| Client | Flutter stable / Dart stable | Member-facing Android and iOS apps, local preferences, input validation, image preparation, and API access. Pin SDK versions in repository tooling. |
| Client state/navigation | Riverpod and `go_router` | Feature state, dependency injection, Clerk-session-aware routing, and navigation. Use stable package versions compatible with the pinned Flutter SDK. |
| Identity provider | Clerk | Managed sign-in/sign-up, account verification, recovery, and session lifecycle. Validate the supported Flutter mobile SDKs and the admin portal’s browser integration in the proof of concept. |
| API client | Generated Dart client from OpenAPI; Dio or the generator-supported HTTP transport | Typed API requests, response decoding, Clerk session-token attachment, cancellation, and consistent error mapping. |
| API and static hosting | Cloudflare Workers with TypeScript; Workers Static Assets for the admin portal | Versioned JSON API and browser-based platform-admin asset delivery. No Flutter web/member app target. |
| Worker framework | Hono, or native Worker routing if it proves simpler | Route composition, request/response helpers, and middleware. Keep business logic independent of the framework. |
| API contract | OpenAPI 3.1 YAML | Versioned contract shared by client and backend; generate the Dart client and validate server behavior against it. |
| Primary database | Cloudflare D1 (SQLite) | Normalized relational source of truth for users, flats, memberships, chores, assignments/completions, tasks, swaps, feed/reactions, shopping, expenses, preferences, and notifications. |
| Database access | Drizzle ORM with explicit SQL for critical/complex operations | Typed schema access, reviewed SQL migrations, and testable repositories. No ORM-generated production schema changes without review. |
| Realtime | Cloudflare Durable Objects with WebSocket support | Authenticated connection management and per-flat fan-out. D1 remains authoritative; object memory/storage is not the sole copy of product data. |
| File storage | Cloudflare R2 | Private flat-scoped receipts, avatars, and flat files. Access through authorized Worker routes or tightly scoped short-lived upload/download authorization. |
| Push delivery | Firebase Cloud Messaging (FCM) | Android and iOS push delivery. Configure Apple Push Notification service (APNs) credentials in Firebase for iOS; do not put provider credentials in mobile apps. |
| Email delivery | Resend | Rota event-notification email delivery from a verified sending domain. Clerk remains responsible for identity verification and recovery email unless a supported custom email integration is configured. |
| Asynchronous processing | Cloudflare Queues | Push and email delivery attempts, file post-processing, and other retryable jobs that should not block an API response. |
| Scheduled processing | Cloudflare Cron Triggers | Chore reminders, scheduled cleanup, and periodic maintenance tasks. Enqueue work rather than doing large fan-outs inside a cron invocation. |
| Cache | Cloudflare CDN and Workers Cache API; KV only where appropriate | Admin-portal assets and explicitly cacheable public/derived data. Private user and flat responses are not shared-cacheable by default. |
| Rate limiting | Cloudflare rate-limiting facilities plus application-level controls | Protect invite, join, upload-signing, and error-reporting endpoints. Clerk owns sign-in abuse controls; protect API and webhook routes independently. |
| Secrets | Worker secrets / environment bindings | Clerk webhook/signing credentials, FCM server credentials, Resend API key, and other server-only secrets. Never commit secrets or ship them in Flutter assets or public variables. |
| Observability | Workers Logs/metrics and Analytics Engine where suitable; first-party error reporting | Runtime diagnosis, service metrics, and privacy-conscious client error records. |
| CI/CD | GitHub Actions initially, deploying to Cloudflare; evaluate Cloudflare-native builds separately | Formatting, analysis, tests, builds, migration checks, and controlled environment deployment. GitHub remains source control, not a production runtime dependency. |

### 3.1 Why a modular monolith

Rota is a cohesive household application with shared business rules and a small deployment footprint. A single API Worker simplifies authorization, transactions, schema evolution, and deployment. Separate Workers or services should be introduced only when there is a measured operational, isolation, or scaling requirement.

Durable Objects and Queue consumers are separate Cloudflare execution contexts where the platform requires them; they are not permission to duplicate domain rules. Shared domain logic and API contracts should remain in versioned workspace packages.

### 3.2 Platform boundaries that cannot honestly be called Cloudflare-only

The application backend and app delivery can be Cloudflare-hosted, but the complete product cannot literally run only on Cloudflare:

- **Authentication:** Clerk is a managed third-party identity service. User sign-in, recovery, and session lifecycle depend on Clerk availability and configuration. This is an intentional exception to a Cloudflare-only runtime.
- **Native push:** iOS remote notifications require Apple Push Notification service (APNs); Android remote notifications typically require Firebase Cloud Messaging (FCM). A Cloudflare Worker can store preferences and enqueue/send provider requests, but is not a replacement for those delivery networks.
- **Email:** Rota event-notification email is sent through Resend. Sending-domain verification, deliverability, and unsubscribe/suppression handling are required; Clerk authentication email remains separate unless a supported custom email integration is configured.
- **Admin portal:** browser hosting is required only for platform administration; it is not a member-facing web or PWA target.
- **Mobile distribution and signing:** Apple App Store/TestFlight and Google Play, including their signing requirements, are outside Cloudflare.
- **Development and source control:** Flutter SDKs, Dart/Flutter packages, build runners, and source control may be hosted outside Cloudflare. They are build-time dependencies, not production backend services.
- **Receipt OCR:** explicitly excluded from launch. Any later OCR feature requires a separate product, privacy, and security decision.


## 4. System architecture

```text
 Flutter mobile apps                        Admin web portal
 (iOS / Android)                            (browser only)
       | Clerk SDK                               | Clerk SDK
       +------------------+----------------------+
                          |
                    Clerk identity
                          |
                 Clerk session token
                          |
       HTTPS API / WebSocket (bearer token)
                          |
                 Cloudflare edge
       Workers Static Assets + API Worker <--- signed Clerk webhooks
                          |
           +--------------+---------------+
           |              |               |
         D1             R2        Durable Objects
   source of truth   private files   per-flat realtime
           |              |               |
           +--------------+---------------+
                          |
                    Queues / Cron
                          |
                Firebase FCM / Resend
```

### Request flow

1. The user authenticates through Clerk using the supported Flutter integration. Flutter obtains a Clerk session token and sends it with an HTTPS request to the same-origin API (or the configured API hostname for native clients).
2. The API Worker validates the request, verifies the Clerk-issued session token, maps its verified subject to a Rota user, authorizes access to the requested flat/resource, applies rate limits, and executes a domain use case.
3. Commit authorization-dependent changes, expected versions, idempotency result and outbox rows atomically in D1. Prove conditional failure rolls back the whole operation before selecting a write pattern.
4. Return committed state. Dispatch the durable event to the flat Durable Object and enqueue eligible side effects under §18.
5. Durable Objects broadcast permitted updates to currently authorized flat connections. Clients refetch canonical resource state from the API when an event is missed or is insufficient.
6. Recover missed dispatches by polling pending rows. Consumers deduplicate on event, destination and channel.

### Admin web delivery

Build and deploy the platform-admin portal as browser assets with the Worker or an approved Cloudflare static-hosting service. This is not a Flutter member-app web build. Prefer same-origin API routing; keep every admin operation protected by server-side platform-admin authorization regardless of route visibility. Configure SPA navigation fallback without returning the app entry point for API paths or missing immutable assets. Use content-hashed assets and long-lived immutable cache headers; keep the HTML entry point short-lived/revalidated so deployments take effect promptly.

## 5. Cloudflare service responsibilities

### 5.1 Workers API

- Own all public API routes under `/api/v1`.
- Verify Clerk-issued tokens and map verified Clerk subjects to Rota users; do not issue a competing application login session.
- Enforce the permission matrix on each resource. Keep account, application, personal payment and platform operations separate from active household routes.
- Validate content type, request size, field bounds, and schema before domain logic.
- Own business rules such as rotation assignments, swaps, expense balance calculations, admin functions, and notification preferences.
- Never trust a client-supplied user ID, role, flat ID membership, or completion actor without checking the authenticated principal and current database state.
- Keep request handlers thin: parse, authenticate/authorize, invoke a use case, map result to response.
- Do not expose D1 binding access to route modules that do not need it.

### 5.2 D1 database

- D1 is the durable source of truth. Use normalized tables for shared entities; use JSON only for bounded, versioned extension data where relational constraints are not needed.
- Include `flat_id` or an equivalent tenant key in household-scoped data and enforce tenant boundaries in repository queries and foreign keys.
- Use composite foreign keys/unique constraints where practical to prevent cross-flat references.
- Store one non-null owner membership on each active flat, constrained to that flat. Derive owner powers from it. Support multiple delegated admins and one active membership per user per flat. Serialize transfer, closure and departure against current ownership.
- Store monetary amounts as integer minor units with an explicit currency code. Do not use floating-point currency.
- For each expense, persist the exact non-negative minor-unit allocation per participant and the ISO 4217 currency. Fixed-amount allocations must sum exactly to the expense total; percentage allocations must sum to 100% and use exact arithmetic with a documented, deterministic minor-unit rounding rule. Calculate balances and settlements independently per currency without implicit conversion.
- Store timestamps in UTC and recurrence dates/household local timezone explicitly; do not rely on a Worker’s implicit local timezone.
- Add indexes from observed query patterns (flat membership, due dates, activity pagination, notifications, and admin lookup). Avoid speculative indexes.
- Do not use D1 as a cache, file store, or unbounded event log.
- Use prepared/parameterized SQL. Never interpolate untrusted values into SQL.
- Keep migrations forward-only in production. Destructive schema changes require a staged expand/migrate/contract rollout and a tested backup/restore plan.
- Treat D1 platform limits, transaction semantics, query plans, and migration behavior as constraints to verify in a proof of concept before committing to the production schema.

### 5.3 Durable Objects and realtime

- Use a stable Durable Object identity per flat, with explicit room membership and authorization.
- Authenticate the WebSocket upgrade using a short-lived, audience-scoped token or a secure session mechanism; verify that the authenticated user remains a member of the target flat.
- Do not accept a client-provided flat ID as proof of membership.
- Broadcast only the minimum event needed (event type, resource ID, version/cursor); clients load authoritative content through the API.
- Keep D1 authoritative for all durable domain data; Durable Object memory is not the sole copy of product data.
- Track per-flat status, server update and expiry times, sharing choice, manual override and designated device version under B7. Enforce expiry at read time and broadcast invalidation. Never store coordinates or a status history.
- Handle reconnect, duplicate delivery, missed events, stale sockets, and client resynchronization.
- Avoid one global Durable Object for all flats; isolate connections/fan-out by flat to reduce contention and tenant leakage risk.

### 5.4 R2 files

- All buckets are private by default. Do not make receipts, avatars, or flat files publicly addressable unless a specific asset is intentionally public and reviewed.
- Object keys are generated by the server and include an opaque flat/user scope; clients cannot choose arbitrary keys or overwrite another user’s object.
- Authorize upload/download against current membership and resource ownership before issuing upload/download access.
- Use short-lived, narrowly scoped upload authorization, or stream through the Worker when presigned access cannot enforce the required constraints.
- Enforce maximum bytes, allowed content types, file count, and image/PDF policy on the server. Client-side checks are only UX.
- Strip image metadata and resize images before upload where practical; never assume client processing has happened without validating the resulting file.
- Delete orphaned objects through a reliable queued cleanup path. Database deletion and object deletion must be observable and retryable.
- Do not put long-lived R2 credentials or account secrets in the Flutter app.

### 5.5 Queues and scheduled work

- Queue messages are versioned, bounded, and contain identifiers rather than unnecessary personal data.
- Consumers must be idempotent and safe under at-least-once delivery. Retry transient errors; route poison messages to a dead-letter path with alerts.
- Avoid push or email notifications being sent before a corresponding domain change commits.
- Use Cron Triggers for recurring reminders and cleanup, then enqueue bounded tasks. Make time-zone and daylight-saving behavior explicit for each flat.
- Reminder calculation must use the same tested recurrence implementation as the API; do not maintain a separate hand-copied rotation algorithm in the notification worker.
- Record enough per-channel delivery state to distinguish queued, attempted, accepted by provider, suppressed, and permanently failed where providers expose those states. Do not claim a push was read or an email was read by its recipient.
- Send emails only to verified addresses, honor channel/category preferences and applicable consent/opt-out requirements, and include a clear preference/unsubscribe path. Keep sensitive household details out of notification payloads and email previews; prefer a minimal event summary and authenticated app link.

### 5.6 KV and caching

- KV is eventually consistent and must not be used as the authority for membership, permissions, balances, task completion, account lockout, or other correctness/security decisions.
- Use KV only for data that tolerates stale reads and can be rebuilt, such as non-sensitive configuration or a derived public lookup.
- Cache immutable admin assets by content hash. Keep native app resources in signed mobile releases.
- Authenticated API responses default to `Cache-Control: no-store`; never use a shared CDN cache for household data unless a specific route has a reviewed, correct tenant/user cache key and invalidation design.
- Cache invalidation must never be required for security revocation to take effect.

## 6. API and contract practices

- Use REST-style JSON endpoints under `/api/v1`, with consistent resource naming and HTTP semantics.
- Publish and maintain OpenAPI 3.1 as the client/server contract.
- Generate the Flutter API client and models from the contract in CI; do not hand-maintain a second client model set.
- Backend request validation and response serialization must be enforced at runtime; TypeScript types alone are not runtime validation.
- Use stable error envelopes, for example `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`. Avoid leaking stack traces, SQL, secrets, or internal identifiers in client responses.
- Use pagination with stable cursors for history/feed endpoints; do not return unbounded collections.
- Use idempotency keys for retry-prone create/payment-recording/upload-finalization operations.
- Use resource versions or `updated_at`/ETag preconditions for operations that can conflict across devices.
- Document which mutations emit realtime events and which may enqueue notifications.
- API-breaking changes require a new version or a compatibility period. Additive response fields should be tolerated by clients.
- Keep OpenAPI examples free of real personal or household information.

### Initial API domains

The route list is a design inventory, not a frozen endpoint specification:

- `/webhooks/clerk`: signed, idempotent Clerk identity lifecycle events (for example user creation, profile updates, and deletion).
- `/me`: authenticated application profile, preferences, devices, and notification configuration. Sign-in, recovery, and session operations stay with Clerk’s client integration; Rota does not expose a credential endpoint.
- /flats and scoped subresources for selection, role offers, transfers, breaks, presence, invite revocation, blocks, membership and settings.
- `/chores`, `/occurrences`, `/completions`, `/tasks`: recurring schedules, calculated assignments, one-off tasks, completion.
- `/swaps`: ask, accept, decline, cancel, and retrieve swap state.
- `/feed`, `/reactions`: activity and supported reactions.
- `/shopping`: shared list operations.
- /expenses and /settlements for ledger revisions, balances, reports, responses and reversals. /me/outstanding-payments exposes only the caller's cases and scoped actions after departure.
- `/info`: flat information board.
- `/files`: upload authorization, metadata, authorized retrieval, and deletion.
- `/notifications`: device registration, independent push/email preferences, and per-channel delivery status where meaningful.
- `/admin`: platform-admin operations, with stronger authorization and audit logging.
- /errors, /feedback and /reports for minimized client errors, feedback, abuse and dispute submissions.

## 7. Data model and tenant isolation

The relational model should be designed around a user belonging to one or more flats, with flat-scoped data linked to an explicit flat:

- `app_users` (unique Clerk subject mapping and Rota-owned profile fields)
- flats, flat_memberships, join_requests, invites, applicant_blocks, ownership_offers, member_breaks, presence_settings
- chores, chore_schedule_versions, chore_rotation_members, chore_occurrences, assignment_history, completions, one_off_tasks, weekly_snapshots
- `swaps`
- `activity_events`, `reactions`
- `shopping_items`
- ledger_participants, expenses, expense_versions, expense_shares, expense_files, settlements, settlement_events, ledger_entries
- `flat_info_items`
- `notification_preferences`, `push_subscriptions`, `notification_jobs` (channel, provider status, and email consent/suppression metadata as needed)
- client_error_reports, error_groups, admin_audit_log, support_cases, outbox_events, event_deliveries, idempotency_keys

The exact schema must be established through migrations and reviewed against recurrence, split calculations, account deletion, and data-retention requirements. `app_users` stores the Clerk subject as a unique external identity key; Clerk owns credentials and authentication sessions. Do not copy passwords, PINs, Clerk session tokens, or refresh tokens into D1. Prefer explicit relational columns over opaque JSON blobs for fields used in authorization, filtering, uniqueness, financial calculations, or reporting.

### Tenant-isolation requirements

1. Require current membership for household routes. Separate personal payment queries must bind the verified subject to a retained participant and the exact outstanding case, scope all joins by flat and return only B6 fields. Never accept a former membership for general reads. Audit privileged support exceptions.
2. Derive the acting user from verified session state, never from request JSON.
3. Require same-flat references and active membership for new assignments and expenses. Preserve scoped historical participant references across departure. Never cascade membership deletion into history.
4. Perform authorization and mutation in a way that avoids a check/use race where the platform/database operation permits it.
5. Include adversarial tests for cross-flat IDs, removed members, stale sessions, and unauthorized admin operations.
6. Never rely on UUID opacity as authorization.

## 8. Authentication and security requirements

### Clerk identity integration

- Clerk is the identity provider for sign-up, sign-in, credential policy, account recovery, and authentication session lifecycle. Rota does not implement a parallel password/PIN authentication service.
- The mobile client uses a Clerk-supported Flutter integration. Confirm its maintenance, Android/iOS coverage, token retrieval, and session behavior in the proof of concept. The admin portal uses a supported Clerk browser integration.
- After sign-in, the client obtains a Clerk session token and sends it to the API as a bearer credential over HTTPS. Never ship Clerk secret keys or store long-lived credentials in application-managed preferences.
- The Worker verifies the token using a Clerk-supported verifier or validated Clerk JWKS, checking signature, issuer, expiry, and the relevant authorized-party/audience claims. Cache public signing keys safely and support key rotation. Verification failures fail closed.
- The verified Clerk subject is mapped to a Rota `app_users` record. Rota continues to own flat membership, roles, chores, and other application authorization; Clerk identity or public metadata never grants flat/platform-admin permissions.
- Clerk webhooks update identity/profile mappings and process deletion events. Verify webhook signatures against the raw request body, make event handling idempotent, and tolerate retries/out-of-order delivery. Do not treat webhook delivery as the only way to ensure a signed-in user has an app profile; use a safe idempotent reconciliation path after token verification.
- Route user-initiated account deletion through Rota so active flat memberships can be checked before Clerk deletion. Disable or redirect any Clerk-hosted self-service deletion path that would bypass this check. If an external deletion event arrives, preserve membership and shared-record integrity while applying the documented deletion/erasure process.
- Configure credential strength, MFA/passkey availability, recovery, session duration, and account deletion behavior in Clerk for a public-facing product. Do not implement a parallel low-entropy PIN login.

### Session and authorization behavior

- Clerk owns session issuance, refresh, and sign-out. The Worker verifies Clerk-issued tokens and does not create a competing app session.
- Use Clerk’s supported secure session storage/transport for web and native clients. Do not put bearer tokens in browser local storage or ordinary app preferences; use platform-secure storage where the SDK requires client-side persistence.
- Define and document the maximum authorization-revocation delay for an already-issued token. JWT verification from cached public keys may remain valid until token expiry; use appropriately short session-token lifetimes and an explicit revocation check where immediate revocation is required.
- A revoked/expired session, unavailable/invalid signing key, or failed token verification must not fall back to an anonymous or cached privileged identity.
- Block self-service account deletion while the user has any active flat membership. Provide an actionable path to leave each flat; require owners to transfer ownership or close the flat first. Once memberships end, process deletion through Clerk and clean up or pseudonymize Rota-owned records according to the approved retention policy.
- Perform the final active-membership check at the deletion boundary and serialize it against membership changes so a concurrent join or leave cannot bypass the rule.
- Do not let the membership gate nullify applicable EU/EEA data-subject rights. Provide a separate, documented privacy-request process and retain shared records only where a lawful basis or legal obligation permits; obtain qualified legal review of the final flow.
- Use CSRF defenses if the selected Clerk web integration authenticates API requests with cookies. Bearer-token requests still require strict origin/CORS policy and XSS protections.
- Require MFA for platform operators. Audit sensitive reads and writes with actor, target, reason, time, request ID and outcome. Restrict audit access and prevent operator modification. Require fresh verified authentication for high-impact actions in the matrix. Test locked-out operator recovery before launch.

### General security

- Use HTTPS only and secure transport settings.
- Apply least privilege to Worker bindings, D1 access, R2 operations, Queue producers/consumers, and deployment credentials.
- Validate and normalize all user-controlled values; encode output according to its context.
- Configure Clerk’s authentication abuse controls and add Worker-side rate limits for API access, account/profile lookup, invites, join requests, upload authorization, webhook processing, error reporting, and other public endpoints.
- Restrict CORS to known origins; same-origin web requests are preferred.
- Protect against CSRF, XSS, SQL injection, IDOR, replay, brute force, mass assignment, and oversized payloads.
- Keep secrets in Cloudflare Worker secrets. Rotate them and document ownership/expiry.
- Do not log credentials, Clerk session tokens, cookies, webhook secrets, FCM credentials, Resend API keys, email addresses, full request bodies, or receipt content.
- Redact sensitive values on both client and server before any error report is stored.
- Add security tests for membership boundaries and privileged routes. Perform an independent security review before production cutover.
- Design for applicable EU/EEA data-protection requirements, including GDPR and ePrivacy rules where applicable. Before public launch, document purposes and lawful bases, data minimization, user notices, data-subject request handling, retention/deletion, subprocessors, international transfers, and breach-response ownership. Obtain qualified legal review; technical controls alone do not establish compliance.
- Select EU/EEA hosting/processing regions where supported. Document any necessary processing outside the EU/EEA and the safeguards relied upon.
- Define retention/deletion behavior for accounts, flats, financial data, receipts, logs, backups, and device tokens before public launch.
- Apply privacy-by-design and data minimization to the public profile and join flow. Public access to the app must not permit anonymous access to member directories or flat data.
- Track operating cost and set alerts, but prioritize security, privacy, reliability, and validated product requirements over cost optimization.

## 9. Flutter application architecture

Use feature-first organization with a clear separation between presentation, application orchestration, domain rules, and data sources. Do not mirror the backend folder tree or create abstractions that have no second implementation or test value.

### Proposed Flutter structure

```text
apps/
  client/                       # Flutter Android/iOS member apps
    pubspec.yaml
    analysis_options.yaml
    lib/
      main.dart
      bootstrap.dart
      app/
        app.dart
        router.dart
        theme/
        l10n/
      core/
        config/
        errors/
        http/
        auth/
        storage/
        realtime/
        widgets/
        utils/
      features/
        onboarding/
        auth/
        flats/
        week/
        calendar/
        chores/
        swaps/
        together/
        shopping/
        expenses/
        flat_info/
        presence/
        notifications/
        settings/
    test/
      core/
      features/
    integration_test/
  admin/                         # Browser-only platform-admin portal
```

Each feature may use the following shape when complexity warrants it:

```text
feature_name/
  presentation/    # pages, widgets, state/notifiers
  application/     # use-case orchestration and feature controllers
  domain/          # entities, value objects, pure business rules
  data/            # API DTO mapping and repository implementations
```

The Worker owns recurrence, rotation, eligibility, scoring, expense arithmetic and settlement planning. Flutter renders canonical results. Keep optional previews pure and compare them to shared fixtures with fixed clocks and exact amounts. Refresh after conflicts.

### Flutter conventions

- Use sound null safety and enable strict analyzer/lint settings.
- Format with `dart format`; require `flutter analyze` and tests to pass before merge.
- Use Riverpod providers for dependency injection and state. Providers should not become hidden service locators; dependencies must be explicit and test-overridable.
- Use `go_router` for typed/session-aware navigation. Routes must not be treated as authorization.
- Use immutable domain state. Prefer small explicit models; introduce code generation (for example JSON serialization/freezed) consistently rather than mixing generated and manual patterns without reason.
- Keep widgets focused on rendering and interaction. Put I/O and business decisions in controllers/use cases/repositories.
- Represent loading, success, empty, and error states explicitly. Do not swallow errors or return success-shaped defaults.
- Map API errors into typed client errors at the transport boundary; preserve request IDs for support diagnostics.
- Let the Clerk SDK own session-token lifecycle and storage. Do not copy tokens into feature state, app preferences, or logs.
- Use platform interfaces for behavior that genuinely differs between Android and iOS, such as permissions, secure storage, push registration, file selection, and location.
- Avoid platform-specific branching spread across features. Centralize it behind small interfaces.
- Accessibility is part of feature acceptance: semantics labels, sufficient contrast, and scalable text on mobile; focus/keyboard behavior and scalable layouts in the admin portal.
- Do not add a package for a trivial helper. Review maintenance, license, platform support, and release activity for dependencies.
- Add localization through Flutter localization infrastructure before expanding beyond the current English interface.

## 10. Backend project structure

```text
apps/
  client/                       # Flutter application
  worker/                       # Cloudflare Worker entry points and deployment config
    src/
      index.ts
      app.ts
      bindings.ts
      middleware/
      routes/
      modules/
        auth/
        flats/
        chores/
        tasks/
        swaps/
        shopping/
        expenses/
        files/
        notifications/
        admin/
        errors/
      realtime/
      queue/
      scheduled/
      db/
        schema.ts
        repositories/
        migrations/
      shared/
        errors/
        validation/
        ids/
    test/
    wrangler.toml
packages/
  api-contract/                  # OpenAPI source and generation configuration
  domain/                        # Shared TS domain rules only if truly shared/testable
  test-fixtures/                 # Synthetic fixtures; no real user data
docs/
  architecture/
  runbooks/
```

Keep D1 repositories and Cloudflare binding types at the infrastructure boundary. Domain/use-case modules should accept explicit dependencies rather than import global environment state. A Queue consumer and Cron handler should call the same use cases/repositories as the HTTP API.

## 11. TypeScript / Worker coding practices

- Enable TypeScript `strict` and the strongest practical compiler checks; avoid `any`, unsafe casts, and non-null assertions unless locally justified.
- Use a single agreed formatter/linter configuration and run it in CI. Keep auto-fixes out of production deployment steps.
- Validate all external input at runtime (HTTP, Queue messages, environment configuration, and WebSocket events).
- Type environment bindings and fail fast at startup/config validation when required bindings are missing.
- Route handlers must not contain large SQL strings, business calculations, or cross-domain workflows.
- Use explicit repository methods and parameterized D1 queries. Avoid generic repositories that obscure query behavior.
- Return typed domain results/errors; map them to HTTP status and the standard error envelope in one boundary layer.
- Use structured logs with a request/correlation ID, route, operation, latency, and outcome. Exclude secrets and private payloads.
- Make retries safe with idempotency keys and unique constraints.
- Keep `wrangler.toml` declarative and environment bindings explicit. Never use production bindings implicitly in local development.
- Do not deploy migrations automatically on every Worker boot. Run reviewed migration jobs as a release step with preflight and postflight checks.
- Add comments only for non-obvious constraints or invariants; names and types should explain normal behavior.

## 12. Repository and workspace structure

The target repository should become a monorepo with one root-level toolchain configuration and clear ownership:

```text
.
  apps/
    client/                       # Flutter
    worker/                       # Cloudflare Worker API/static host
  packages/
    api-contract/                 # OpenAPI contract and generated-client settings
    test-fixtures/
  docs/
    architecture/
    runbooks/
  scripts/
    generate-api-client.*
    validate-migrations.*
  .github/
    workflows/
  PRD.md
  TRD.md
  README.md
```

Do not move files simply to match this proposed tree. The existing React/Supabase app is a reference implementation, not a production-user migration source. Keep its status clearly identified during development and avoid maintaining two ambiguous target clients.

Repository requirements:

- Commit lockfiles for Flutter/Dart and TypeScript dependencies.
- Pin CI tool versions and document local setup.
- Keep generated files identifiable and reproducible. Do not hand-edit generated API clients.
- Keep secrets and environment-specific credentials out of Git; provide safe example configuration.
- Keep SQL migrations and seed data separate; seeds must be synthetic and non-sensitive.
- Document setup, local development, tests, deployment, rollback, and fresh production initialization in the README/runbooks.

## 13. Testing strategy

### Flutter

- **Unit tests** — Preview parity, validators, session state, scope switching and error mapping. Run authoritative domain fixtures on the Worker.
- **Widget tests:** each feature’s loading/empty/error/success states, form validation, and key user interactions.
- **Integration tests:** onboarding, join approval, task completion, swap, shopping, expense, and logout flows against a controlled test API/environment.
- Test accessibility semantics and layouts on supported Android and iOS devices/simulators.
- Use deterministic clocks and fixtures for date/time behavior.

### Worker and database

- **Unit tests:** pure domain rules and validators.
- **Worker integration tests:** route auth, authorization, status codes, schema validation, idempotency, and error mapping.
- **Clerk integration tests:** valid/invalid/expired token handling, subject-to-user mapping, signed webhook verification, duplicate/out-of-order webhook delivery, and account deletion behavior.
- **D1 integration tests:** run migrations against isolated local/test D1, then exercise constraints and repository queries.
- **Durable Object tests:** authorized join, cross-flat denial, reconnect, fan-out, stale membership, and missed-event recovery.
- **Queue tests:** duplicate delivery, retries, poison messages, and idempotent side effects.
- **Migration tests:** apply migrations from an empty DB and verify constraints, seed behavior, and upgrade safety. Do not design a production data-import path; there are no production users or account records to migrate.
- Test cross-flat access attempts for every flat-scoped resource, including file authorization and WebSocket subscriptions.
- Use synthetic data only. Do not copy production data into developer/test environments without an explicit approved anonymization process.

### Quality gates

Every pull request must pass:

1. Formatting checks for Dart and TypeScript.
2. Flutter static analysis and unit/widget tests.
3. Worker type checking and linting.
4. API contract validation and generated-client drift check.
5. Worker/domain tests and D1 migration tests.
6. Flutter Android/iOS build checks and admin-portal web build checks.
7. Dependency/license and secret scanning.

Production deployment additionally requires migration review, staging verification, and approval for security-sensitive changes.

## 14. Environments and deployment

Use isolated Cloudflare resources for development, staging, and production:

- Separate D1 databases, R2 buckets, Durable Object namespaces/classes where appropriate, Queues, KV namespaces, domains, and secrets.
- Local development uses Wrangler local bindings and synthetic data; it must not point at production by default.
- Staging exercises the release artifact and fresh-database setup against isolated synthetic data.
- Production deploys from a protected branch after tests and an explicit release gate.
- Use immutable versioned artifacts and retain the prior Worker version for rollback where platform deployment controls permit.
- Deploy Worker code and admin-portal assets as a compatible release; mobile clients may overlap supported API versions.
- Run additive database migrations before code that depends on them; remove old columns only after all deployed versions have stopped using them.
- Do not run irreversible data migrations as an unobserved background side effect of a normal code deploy.
- Keep Cloudflare account IDs and non-secret resource names in environment-specific config; keep API tokens and signing keys in secret storage with minimal scopes.

### Release order

1. Build Android/iOS Flutter artifacts, admin-portal assets, and Worker bundle; validate OpenAPI generation.
2. Preflight migrations and apply them in staging.
3. Deploy staging and run smoke/integration checks.
4. After staging passes and approval, apply compatible production migrations, deploy production Worker and admin assets, smoke test, then stage mobile releases under §18.
5. Verify health, API error rates, realtime connection behavior, queues, and scheduled work.
6. Perform contract/cleanup migrations in a later release after compatibility is confirmed.

## 15. Caching, performance, and reliability

- Cache admin-portal assets aggressively by content hash; never cache mutable HTML indefinitely.
- Default private API data to no-store. Cache only after measuring and designing correct identity/tenant variation and invalidation.
- Use cursor pagination for activity and expenses.
- Keep Worker CPU, D1 query count/latency, response size, and R2 transfer costs within documented platform limits; add load tests for likely hotspots before launch.
- Use bounded Queue batches and concurrency; avoid per-member unbounded fan-out in a request.
- API operations should have request timeouts, clear retryability rules, and cancellation where practical.
- Clients should retry only safe/idempotent operations with exponential backoff and jitter; do not retry permanent validation/auth errors.
- Realtime is an enhancement to delivery, not the source of truth. On reconnect/resume, the client refreshes canonical data using cursors or version markers.
- Define service objectives and alert thresholds before broad rollout; initial values are an open operational decision.

## 16. Fresh production launch

There are no existing production users or account records. Create a new Clerk application and an empty production D1 database; do not import development/test accounts, household data, receipts, or credentials from Supabase.

- Keep development and staging data synthetic and isolated from production.
- Create the initial production schema through reviewed, versioned migrations applied to an empty database.
- Validate fresh-account onboarding, flat creation/join approval, tenant isolation, file access, notification delivery, and account deletion constraints in staging before public sign-up opens.
- Keep the legacy Supabase project and credentials out of the new production runtime. After confirming no required production data or dependencies remain, remove/decommission the legacy environment and credentials through an approved operational process.
- Use backups and rollback for the new service’s releases; there is no legacy data cutover or dual-write phase.

## 17. Open decisions and proof-of-concept gates

Product scope decisions are recorded as requirements: Android/iOS member apps, web admin only, public use, no production-user migration, customizable expense shares/currencies, EU/EEA privacy-by-design, and chat/OCR excluded from launch. Resolve the following technical and operational gates before committing to dependent implementation:

1. **Clerk integration:** Confirm supported Android/iOS Flutter SDKs, admin-portal browser integration, token verification, webhook handling, account deletion controls, and session-revocation behavior.
2. **Admin portal implementation:** Select the web framework and hosting/deployment path; require server-side platform-admin authorization for every operation.
3. **Realtime:** Validate per-flat Durable Objects, reconnect/resynchronization behavior, fan-out limits, and failure handling for launch features.
4. **Database fit:** Validate D1 transaction/query limits, migration behavior, representative workload, and tested backup/restore procedures.
5. **R2 access:** Choose Worker-proxied file transfer versus short-lived direct upload/download authorization based on privacy, file-size, and validation requirements.
6. **Location:** Confirm that location-derived presence remains opt-in, foreground-only, and supported on the selected mobile platforms.
7. **EU/EEA processing:** Confirm provider regions, subprocessors, international transfers, retention schedule, and legal review before public launch.
8. **Provider setup:** Configure and verify Firebase FCM credentials and iOS APNs settings, plus the Resend sending domain/API key, sender identity, bounce handling, and unsubscribe/suppression flow. Confirm whether Clerk authentication emails should remain Clerk-managed or use a supported Resend integration.
9. **Operational targets:** Set availability, latency, recovery point/time, alert response, and support targets. Cost is secondary to security, privacy, and reliability, but usage and cost still require monitoring.

Before committing to dependent implementation, build a vertical proof of concept covering Clerk sign-in on Android/iOS, admin-portal authorization, Worker token verification and user mapping, one authenticated flat-scoped API read/write, Clerk webhook processing, D1 migrations from empty, private R2 upload/download, launch-feature realtime, FCM push delivery on Android and iOS, Resend email delivery and opt-out handling, and staging deployment. Use it to validate platform boundaries, security controls, privacy requirements, and reliability.

## 18. Implementation and release controls

### Scheduling and concurrency

- Store local due date, zone, schedule version, original and effective assignees, turn position, lock state and version on recurring occurrences. Enforce one live occurrence per flat, chore and local date. Reference the stable occurrence ID from swaps, reminders and completions. Keep a single active completion per job and append actor-attributed history.
- Materialize a rolling 90-day horizon in bounded, retryable batches. Extend on demand before mutating a later date. For more distant calendar reads project deterministically from the same versioned checkpoint. Rebuild only affected unlocked dates under B2. Never advance a mutable cursor on a read. Detect stale generation against roster and schedule versions.
- Serialize acceptance, completion, edits and departures with conditional version checks and uniqueness constraints. On conflict return 409 and canonical refresh instructions. Store weekly snapshots keyed by flat and local week with boundary-time reconstruction from assignment, completion and break history.
- Partition mobile state by account and flat. Cancel subscriptions, clear previous views and discard late responses on switch. Revalidate deep links, clear private caches on logout or removal, close revoked sockets and suppress stale queued jobs. Use Worker authorization for sensitive receipt reads requiring immediate revocation.

### Ledger and identity

- Use a stable participant per verified account and flat across membership periods. Keep versioned allocations and balanced immutable postings per currency under B5–B6. Use exact integer or rational arithmetic, enforce safe bounds across TypeScript, SQLite and Dart, and serialize large integers as decimal strings where necessary.
- Bind reports to creditor, debtor, currency, amount, current ledger version and idempotency key. Serialize reservations with new reports and edits. Check actor and pending state on confirmation, enforce one posting per settlement and one reversal per original. Write both sides atomically. Reject conflicting retries and return the original result for identical authorized retries.
- Departure revokes household privileges immediately even if cleanup is delayed. Route former users through a separate personal service with an allowlisted response schema. Never issue a household subscription or file grant through it. On deletion disconnect identity mappings, preserve policy-approved pseudonymous records and flag unresolved cases for support.

### Transactional outbox

Insert a versioned event ID, resource reference and delivery targets with the business write. Claim pending targets with expiring leases, publish after commit, then mark each target dispatched. A scheduled sweep reclaims abandoned work. Deduplicate queue processing and realtime updates by event ID and destination. Recheck membership, consent, suppression and resource version before sending. Use provider idempotency where available and reconcile ambiguous sends before retry. Track oldest pending age, retries, dead letters and replay outcomes. Purge delivered rows under retention policy.

### Capacity and mobile rollout

- Proposed staging limits for load tests, subject to launch review, are 20 members per flat, 5 active flats per account, 100 active chores per flat, 20 pending applicants per flat, 10 MiB per receipt, 500 MiB per flat, 90 days per calendar request and 30 nonessential alerts per person per channel per day. Keep the five-file product limit. Bound interval inputs and upload reservations server-side. Test at and above each limit, return actionable errors and preserve departure, deletion and support access.
- Before release record minimum supported OS and app versions, API compatibility window and update policy. Test current and prior supported clients. Use signed staged releases, monitored cohorts, server-side feature disables, maintenance and required-update screens, and a halt or rollback runbook. Keep compatible APIs during mobile recovery.
- Validate Android and iOS invite and notification links on installed, signed-out and fresh-install paths. Offer store links and manual code entry if continuation fails. Never expose household details on the landing page. Test restore of D1 and reconciliation with R2, outbox and provider delivery state before resuming jobs.
- Run the [launch scenarios](./ACCEPTANCE_CRITERIA.md) against synthetic staging data. Record platform, build, outcome and evidence. Resolve failures before enabling the affected features.
