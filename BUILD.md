# Rota implementation plan

**Engineering plan · 16 December 2026 · Proposed for review**

Build the smallest complete household journey first. A signs in, creates a flat and invites E. E requests access. A approves. E sees only that flat, including after a cold start. Revoke E while the page is open and prove that every private surface closes. This is the first product milestone. The current [development probe](docs/architecture/probe.md) demonstrates some infrastructure, not this journey.

| Use this when… | Deliverable |
|---|---|
| Planning work, ownership and dependencies | This document |
| Designing endpoints, schemas, jobs, synchronization and failure handling | [Architecture and detailed design](docs/implementation/architecture.md) |
| Implementing a route, button, gesture, dialog or permission state | [Interaction contracts](docs/implementation/controls.md) |
| Writing failing tests, setting budgets, releasing or recovering | [Verification and operations](docs/implementation/verification.md) |

[PRD](PRD.md) defines launch scope. [Business rules](BUSINESS_RULES.md) define outcomes. [Permissions](PERMISSIONS.md) define authority. [TRD](TRD.md) defines technical constraints. [Design](design.md) defines presentation. [Acceptance criteria](ACCEPTANCE_CRITERIA.md) supply the 48 executable scenario specifications. Track contradictions in a decision record with affected cases, approver and review date. Block the disputed action until resolved. Proposed names, endpoint shapes, budgets, staffing and work packages below are planning decisions, not changes to those requirements.

## Boundary and starting point

- Ship Flutter for Android and iOS, one TypeScript Worker application with a browser-only operator portal, and a shared versioned contract. Four member destinations in order — Week, Calendar, Chores, Together. Personal payment cases work without a selected flat.
- Use the [archived client](legacy/vite-app/README.md) and [captures](screens/) as visual references. Exclude username/PIN access, member web, chat including storage and alerts, OCR, background location, offline writes, transfers of funds, FX, public directories, landlord tools and automated fairness optimization. No production data import or Supabase dual writes.
- Existing evidence covers synthetic D1 migration, Clerk-issued backend session, webhook creation, denied admin access, private R2 round trip, WebSocket notification, local tests and a debug APK. Missing evidence includes real mobile sign-in, privileged browser success, release builds, revocation timing, recovery, providers and staging. A passing probe test cannot close a product case.
- Keep the probe reproducible during development. Give product environments separate resources and a fresh migration chain. The prototype's flat, membership, note, file, operator flag, static Clerk configuration, test secrets and test users never enter product deployments. Replace the probe generator and memory-only session assumptions behind tested adapters. Preserve earlier migrations in their own chain. Reject a product migration target containing probe tables.

## Responsibility and handoffs

Teams below describe responsibilities. One engineer may fill several roles. Assign a named individual to each deliverable before starting it. The phase lead owns the integrated demonstration. Every change has a primary author and an independent reviewer.

| Team | Accountable work and output | Required review |
|---|---|---|
| Product (PM) | Scope, acceptance examples, rollout cohorts, support priorities, open questions, feature acceptance | Design and affected service lead |
| Design (UX) | Journeys, content, tokens, component states, accessible semantics, new screens missing from captures | Mobile or Web plus QA |
| Mobile (M) | Flutter shell, typed routes and state, device adapters, member controls, accessibility, store builds | UX and API |
| API and Identity (A) | OpenAPI, runtime schemas, Clerk verification, policies, membership, account lifecycle, revocation, files | Security and Data |
| Work (W) | Scheduling engine, jobs, swaps, calendar queries, scores and projection parity | Data and QA |
| Shared services (S) | Feed, shopping, board, reactions, presence, preferences and notification eligibility | A and Privacy |
| Ledger (L) | Money math, versions, journal, payments, private cases, reconciliation | Independent Data reviewer plus QA |
| Data and Platform (D) | Migrations, indexes, bindings, queues, realtime, deployment, budgets, rollback and incident response | A and relevant domain lead |
| Web and Support (O) | Browser operator app, case handling, scoped recovery, feedback, on-call playbooks | Security and PM |
| Security and Privacy (P) | Threat model, providers, data map, retention, secrets, escalation, evidence for qualified review | PM and designated legal reviewer where needed |
| Quality (Q) | Synthetic fixtures, red tests with authors, contract checks, permutations, failure drills, release evidence | Phase lead signs results, release lead owns go/no-go |

**Handoff rule.** PM and UX supply examples and states. Domain lead and A publish the contract diff, invariant, migration plan and negative cases. Q and engineers commit failing tests. M and O build against generated fixtures while server work proceeds. Integrate against real staging bindings before acceptance. D owns deployment and observation. P can block unresolved access or privacy exposure. Support receives symptoms, safe diagnostics, rollback and escalation contacts before enabling a feature.

## Delivery order

P0 → P1 → P2 → P3 → P4 → P5 → P6 → P7 → P8. These are acceptance dependencies. Independent prototypes, fixtures and mocks may run earlier. Work on delivery infrastructure, operator controls and accessibility starts in P0. Build the departure and personal-case boundaries in P2 before any money writes. Never enable a partial feature merely because its page renders.

### P0 · Prove the platform and isolate environments

**Lead D · A, M, O, P, Q · PRD §§8–10, TRD §§3–5, 14–18**

1. Inventory existing probe artifacts, capture a reproducible baseline, separate development, staging and production manifests, pin compilers and dependency locks, assign secret owners and rotate shared test credentials. Keep registration closed on product hosts.
2. Run each [decision gate](#decision-register) in an isolated spike. Test provider outages and rollback alongside success. Produce a separate signed result for each supported OS and browser.
3. Build the contract-validation pipeline, fixture accounts, multi-device runner, trusted clock and fault injection. Establish scoped staging deploy credentials and smoke checks. Reserve independent mobile signing identities.
4. Run the complete TRD §17 vertical proof on staging, including real push, opt-out and session invalidation. Document rejected approaches and measured limits.

**Exit** — reviewer links evidence for each dependency. No dependent production implementation starts on an unproven integration. **Fallback** — disable the experiment, keep the synthetic probe isolated and retain only sanitized evidence.

### P1 · Identity, app shell and operator boundary

**Lead A · M, UX, O, D, P, Q · PRD §§6.1, 6.13–14**

1. Define app configuration, supported versions, session bootstrap, profile, devices, public continuation and error envelopes. Add user mapping, tombstones, idempotency, audit and outbox foundations.
2. Implement Clerk adapters, key renewal, revocation checks, profile reconciliation and verified webhooks. Gate provider deletion. Expose privacy support even when product access is restricted.
3. Build design tokens, component gallery, route guards, account/flat state isolation, store links, startup recovery, safe telemetry and device preferences. Implement operator MFA and scoped read-only shell.
4. Test offline start, bad issuer, expired session, logout during upload, signing key rotation, missing account and delayed deletion. Mock subsequent screens internally only.

**Exit** — fresh sign-up, recovery, verified profile and logout on both platforms. A flat owner without platform permission cannot access operator APIs. **Fallback** — retain compatible session/bootstrap endpoints, suspend new registration and revoke affected sessions.

### P2 · Household lifecycle and first product milestone

**Lead A · M, O, D, P, Q · PRD §§6.1–2, 6.13–14**

1. Add flat, role, invitation, application, transfer, membership-period and block tables. Create household and owner atomically. Introduce membership version and revocation events.
2. Implement admission by link and six-character code, competing transitions, applicant outcomes and reviewer UI. Ship chooser, switch, request inbox, roster, invite sharing and tour together.
3. Implement settings, photos, ownership, departures, closure and deletion orchestration. Define hooks for future job invalidation, money cases and suppression. Add verified support cases for unavailable owners and external deletion.
4. Exercise real concurrent devices. Prove denial before admission, one owner after transfer and no cross-flat leak after removal. Re-run departure tests as each domain lands.

**Exit** — first journey above plus H01–H10 using all applicable domains. Cases involving later capabilities stay open until rerun. **Fallback** — pause new invitations and transfers, preserve leave, privacy, case access and existing safe reads.

### P3 · Scheduling, work and shared time

**Lead W · M, D, A, UX, Q · PRD §§6.3–6**

1. Test pure recurrence, turn choice, breaks, time-zone revisions, projection and close-of-week reconstruction with a fake clock. Then implement checkpoints, job history and bounded generation.
2. Add chore editor, preview, reorder, archive and break controls. Build Week and Calendar from one query model with previous overdue work clearly separated.
3. Implement one-offs, claim, help, completion, reopen and swaps. Tie reminder invalidation and departure replanning to the same version checks. Publish minimal events for subsequent feed and delivery.
4. Add frozen snapshots, credit and streaks. Compare a delayed worker with an on-time reference over DST, leap days, closed weeks and edited rosters.

**Exit** — W01–W11, H07 and H08 agree across two devices, history, projections and stored jobs. **Fallback** — stop generation and writes for the affected schedule version, retain locks and rebuild only unlocked dates after reconciliation.

### P4 · Together, shopping and household information

**Lead S · W, M, A, D, O, Q · PRD §§6.6–7, 6.9, 6.13**

1. Project authorized activity, scores and reactions. Implement stable cursor reads and reconnect recovery using P3 events. Allow reporting without exposing the whole flat to support.
2. Build shopping attribution, suggestions, buy and snapshot-based clearing. Test two-device changes while a clear dialog is open.
3. Build contacts, notes and masked Wi-Fi. Separate credential reveal from list responses. Test background masking, copy, revocation, error redaction and stale edit recovery.
4. Connect feedback, case intake and event preference hooks. Confirm excluded routes are absent.

**Exit** — S01–S03, R02 and R04 on product surfaces. **Fallback** — isolate failed projections, rebuild from retained source records, disable reveal on authorization uncertainty.

### P5 · Expenses, receipts and settlement

**Lead L · D, M, A, P, O, Q · PRD §6.8**

1. Approve versioned currency metadata and exact arithmetic bounds. Implement participant identity, allocation vectors and journal verification before write endpoints.
2. Add expense drafts, split previews, entry, correction, void and history. Introduce upload reservation, validation, private streaming and orphan recovery. Verify quota and six-way upload contention.
3. Implement deterministic suggestions, pending reservations, external reports, confirmation, rejection, withdrawal, disputes and joint reversal. Add the minimal former-member route and deletion reconciliation.
4. Run independent ledger recomputation and cross-device races, including rejoin and closure. Re-run B1 impact previews with balances. Enable posting only when full lifecycle and case access pass.

**Exit** — M01–M10, H07–H10, R02. Every currency and every transaction balances. **Fallback** — freeze posting and upload finalization on discrepancy, retain authorized case reads and support. Repair with approved compensating entries.

### P6 · Presence and delivery

**Lead S · M, D, A, P, O, Q · PRD §§6.11–12**

1. Build manual status, expiry, hide, device designation and location adapter. Verify no coordinates leave the phone. Test permission revocation, old devices and backgrounding.
2. Wire each event to channel-specific preferences and delivery policies. Implement token refresh, verified email, suppression, callbacks, reminders, deduplication and operator visibility.
3. Test real Android/iOS push delivery and taps, Resend verification and opt-out, provider timeout, stale reminders, departure during retry, and alert caps. Recheck all earlier event-producing features.

**Exit** — S03–S08, R01, R06. **Fallback** — disable each failing channel independently, expire stale jobs, preserve manual status and normal in-app work.

### P7 · Operator workflows, privacy and measurement

**Lead O · A, P, PM, D, Q · PRD §§6.13–14, 8, 11**

1. Complete people, flats, delivery, metrics, feedback, errors and cases. Apply permission scopes, evidence requirements and audit to each action. Re-use domain commands for every change.
2. Rehearse ownership recovery, support moves, privacy export, erasure, retention, operator lockout and account/session revocation. Test suppression against restored backups.
3. Enable only approved measurements. Recompute synthetic cohorts independently. Review all hidden/private fields, consent flows, incident escalation and accessible browser navigation.

**Exit** — R02–R04, R07 and R09. **Fallback** — remove elevated capabilities and pause analytics without disabling privacy intake or member access.

### P8 · Release qualification and rollout

**Lead D · Q, PM, P, all feature leads · PRD §§12–14, TRD §§13–18**

Run every acceptance case against the candidate, including the compatibility matrix, capacity, abuse, outage, restore, update and rollback drills. Review region, provider, eligibility, localization, store disclosures, release signatures, cost and support readiness. Provision clean production resources only after approval. Follow the [release runbook](docs/implementation/verification.md#release-and-recovery).

**Exit** — R05–R08 and every preceding case evidenced, unresolved launch gates zero, named release owner records decision. **Fallback** — halt cohorts, preserve compatible APIs, isolate affected features and verify recovery before resuming.

## Decision register

Each record needs evidence, chosen option, rejected alternatives, owner, approver, expiry/revisit condition and blocked work. All entries start open unless accepted evidence is attached. Resolve technical feasibility before dependent implementation and approve policy before real use.

| Gate | Owner | Evidence and blocking decision |
|---|---|---|
| G1 · PRD 13.1–2, TRD 17.1 | PM + A + P | Markets, age, identifiers, verification, MFA, provider deletion controls, secure persistence, maximum revocation delay and supported SDKs. Prove sign-in and recovery on both OSes before P1 implementation |
| G2 · TRD 17.2 | O + P | Select portal stack and hosting after accessible MFA, audit, origin and authorization spike. Proposed TypeScript browser app on Workers Static Assets |
| G3 · TRD 17.3–4 | D + W | Prove socket churn, reconnect, D1 constraints, competing batches, workload, restore, query limits and clock boundaries before accepting storage design |
| G4 · TRD 17.5 | A + P | Compare private Worker streams with temporary grants, revocation, file validation and cost. Require Worker receipt reads |
| G5 · TRD 17.6 | M + P | Foreground-only test, permission text, platform declarations and network capture before enabling automation |
| G6 · PRD 13.4, 13.6, TRD 17.7 | P + PM | Data inventory, provider regions and transfers, processors, retention by data class including backups, notices, erasure exceptions, consent and qualified review before public data |
| G7 · TRD 17.8 | S + D | Test FCM, APNs, Resend sender, bounces and unsubscribe. Keep Clerk identity mail separate unless approved |
| G8 · PRD 13.3, 13.5 | PM + L + UX | Supported currencies and exponents, languages, formatting, analytics consent, KPI definitions and targets before freezing UI or collecting metrics |
| G9 · PRD 13.7–8, TRD 17.9 | D + O + PM | Limits, recovery objectives, escalation duties, reminder timing, support targets, minimum versions and rollout halt thresholds |
| G10 · Interaction gaps | PM + UX + domain leads | Decide exact emoji set, shopping undo authority, invite expiry, reminder defaults, break edits, task limits and handling of corrections involving former payers. Deny unspecified mutations until agreed |

## First implementation queue

| Order | Owner | Reviewable change | First failing assertion |
|---|---|---|---|
| 01 | D + Q | Environment guard, reproducible probe commands and evidence record | Product CI rejects probe bindings or sample migrations |
| 02 | A + M | Clerk native sign-in, rotation, logout, deletion and revocation spike | A revoked identity cannot fetch the test record within the approved limit |
| 03 | O + P | Browser operator challenge and audit spike | Flat owner token alone cannot return a platform summary |
| 04 | D + S | Isolated staging, queue lease, push/email and restore experiments | Crash after commit eventually dispatches one eligible target |
| 05 | W + L + Q | Pure fixture packs and transaction feasibility | A conflicting conditional write commits no side effects |
| 06 | UX + M | Token gallery and accessible route prototypes | Large text leaves all four tab actions reachable |
| 07 | A + D | After relevant gates, product OpenAPI bootstrap and fresh schema | Duplicate mapping and delayed webhook create one identity |
| 08 | A + M + Q | Admission vertical slice through P2 | E cannot read until approved and loses access on removal |

Do not assign delivery dates before measuring the spikes and team capacity. Split each phase at the numbered integration points. Track gate status, test evidence and remaining risks separately from implementation progress.
