# Phase 0 Baseline Inventory & Environment Guard

**Date:** 2026-12-16 · **Scope:** [BUILD.md P0](../../BUILD.md#p0--prove-the-platform-and-isolate-environments)

## 1. Environment Separation

| Environment | Wrangler Manifest | Entry Point | Migrations Directory | Static Assets | Registration |
|---|---|---|---|---|---|
| Local / Dev Probe | `apps/worker/wrangler.toml` | `src/index.ts` | `src/db/migrations` (`0001_probe.sql`) | `./public` | Probe only (`rota-probe`) |
| Product Staging | `apps/worker/wrangler.product.toml` (`--env staging`) | `src/product/index.ts` | `src/db/product-migrations` (`0001_bootstrap.sql`) | `./public-product` | Closed (`REGISTRATION_OPEN="false"`) |
| Product Production | `apps/worker/wrangler.product.toml` (`--env production`) | `src/product/index.ts` | `src/db/product-migrations` (`0001_bootstrap.sql`) | `./public-product` | Closed (`REGISTRATION_OPEN="false"`) |

Enforced automatically by [check-env-guard.mjs](../../scripts/check-env-guard.mjs) and [product-ci.yml](../../.github/workflows/product-ci.yml):
- Rejects probe bindings (`rota-local`, `rota-dev`, `rota-probe`, `FlatRoom`, `CLERK_JWT_KEY`, `localhost`) in `wrangler.product.toml`.
- Rejects probe tables (`notes`, `outbox`, `audit`, `memberships`) and `app_users.operator` in `src/db/product-migrations/`.
- Verifies pinned toolchain files (`.node-version`, `.flutter-version`), lockfiles (`apps/worker/package-lock.json`, `apps/client/pubspec.lock`), exact Worker dependency versions, and zero committed secret patterns.

## 2. Secret Ownership Matrix (Non-Secret Inventory)

No secret values are stored in Git. All product secrets must be provisioned out-of-band via `wrangler secret put --config wrangler.product.toml --env <staging|production>`.

| Secret | Owner | Staging Scope | Production Scope | Rotation Trigger |
|---|---|---|---|---|
| `CLERK_WEBHOOK_SIGNING_SECRET` | Team A | Isolated staging Clerk app | Fresh production Clerk app | Suspected leak or quarterly |
| `UNSUBSCRIBE_SIGNING_SECRET` | Team S | Random 256-bit staging HMAC key | Independent 256-bit production key | Compromise or key schedule |
| `FCM_SERVICE_ACCOUNT_JSON` / APNs key | Team S + D | Staging Firebase/Apple project | Production Firebase/Apple project | Compromise or annual |
| `RESEND_API_KEY` | Team S + D | Staging verified test domain | Production verified sending domain | Compromise or quarterly |
| `CLOUDFLARE_API_TOKEN` (CI deploy) | Team D | Scoped to staging Worker/D1/R2/Queues | Protected release branch only | Employee/CI change or 90 days |

## 3. Contract & Fixture Pipeline

- **OpenAPI 3.1 Contract:** [openapi.yaml](../../packages/api-contract/openapi.yaml) validated and compiled by [generate-api-client.mjs](../../scripts/generate-api-client.mjs) into [contract.ts](../../packages/api-contract/generated/contract.ts) and [api_client.g.dart](../../apps/client/lib/core/api/api_client.g.dart). Drift causes CI failure (`--check`).
- **Probe Contract Preserved:** [probe.yaml](../../packages/api-contract/probe.yaml) continues validating `probe.g.dart` via `apps/worker/scripts/generate-client.mjs --check`.
- **Synthetic Fixtures & Trusted Clock:** [packages/test-fixtures/src/index.ts](../../packages/test-fixtures/src/index.ts) provides deterministic principals (`A`–`F`, `FORMER`, `BLOCKED`, `DELETED`, operator variants), `Asia/Kolkata`, `Europe/Berlin` DST gap/fold, `UTC`, synthetic 0/2/3-decimal currencies, `TrustedClock`, `runConcurrent`, and `createFaultInjector`.

## 4. Remaining External Work Before P0 Final Sign-off

1. Provision isolated Cloudflare staging D1 IDs (`PENDING_STAGING_D1_ID`), R2 bucket, Durable Object, Queues, and scoped staging deploy token.
2. Provision isolated staging Clerk instance (with MFA policy), Firebase FCM + Apple APNs credentials, and Resend verified domain.
3. Run the vertical proof on live staging and signed physical Android/iOS builds (and macOS CI iOS build) and record results in [register.md](../decisions/register.md).
