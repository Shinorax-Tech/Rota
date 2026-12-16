# Verification, capacity and release

[Build plan](../../BUILD.md) · [Architecture](architecture.md) · [Control IDs](controls.md) · [Scenario specifications](../../ACCEPTANCE_CRITERIA.md)

This is a test plan. **No product acceptance case is marked passed.** The linked scenario supplies the complete given, action and expected result. The table below assigns an owner and one additional assertion to catch regressions. Earlier phases use fakes for missing integrations and must rerun the test on the release candidate.

## Test-driven delivery

1. **Red.** Before a handler or widget, commit the smallest failing example with case/control ID, synthetic seed, clock, expected authorization, resulting rows and expected event count. Confirm it fails for the intended missing behavior. For a bug, reproduce it before patching.
2. **Green.** Implement the minimum pure rule and guard. Add D1 tests using real migrations and separate concurrent callers. Prove both the response and the durable state. Generate transport models, connect the UI and exercise retry, cancel and accessible feedback.
3. **Refactor.** Remove duplication behind named domain operations, rerun adjacent permission and history cases, compare query plans and rebuild generated outputs. Keep before/after evidence. Never loosen a test to make CI pass.
4. **Integrate.** Run against workerd with D1, rooms and private files, then staging with real Clerk, push and email test destinations, a browser and both mobile OSes. Inject dropped replies, timeouts, suspension and out-of-order events. Repeat after deploy and before enabling flags.

**Fixture pack.** Reset between cases. A owns Alpha, B is its delegated admin, C and D ordinary, C owns Beta, E applies. Add unrelated signed-in F, signed-out caller, former member, blocked applicant, deleted account, operator with missing/expired MFA, wrong scope and verified operator. Use two installations, conflicting versions and one delayed response. Include UTC, Asia/Kolkata, Europe/Berlin gap/fold, ordinary February, leap February, month ends and Monday 00:00. Pin timezone data. Use synthetic currencies with 0, 2 and 3 decimals and deterministic ID ties.

**Permission generator.** Expand every [permission row](../../PERMISSIONS.md) across applicable principals and state. For each operation check visible/hidden/disabled, direct API, swapped parent and child IDs, prior period after rejoin, expired grant, role revoked during confirmation and identical retry after revocation. Denial must leave domain rows, files, jobs and outbound effects unchanged. Allow only required security audit. Include personal route field allowlists, file ranges, sockets and replay workers.

**Example red test W07.** Prepare open job J assigned to D at version 3. Hold C and B after both reads, release both commits, repeat with opposite order. Assert exactly one success, one conflict, one completion actor, D excused, one history transition, one logical activity and a single changed count. Replay winner with same key and then with different input. Expect original success then rejection. Reopen as actor, unrelated member and administrator on reset fixtures. Replay against a removed winner and expect denial.

### Layers and ownership

| Layer | Test in isolation | Gate |
|---|---|---|
| Pure domain · W/L/S | Generated calendars vs simple reference, exact allocations vs rational oracle, transition tables, suppression precedence | Preserve seeds and reduce failing sequences to a fixture |
| Repository · D/A | Empty and prior-schema migrations, foreign keys, guarded batches, partial indexes, rollback, cursor pagination, hot queries | Production-like D1 staging confirms behavior beyond local SQLite |
| Contract · A/M/O | Schema examples, unknown fields, stable enums/fallback, request/response validation, generated client drift, error mapping | Current and prior supported clients pass against candidate |
| Flutter · M/UX | Provider overrides, route guards, widget semantics, layout goldens, every control ID and state | Small and reference screens, large text, RTL if supported, light/dark, reduced motion, TalkBack and VoiceOver |
| Browser · O/P | Keyboard-only navigation, focus restore, expired session, cross-origin denials, direct capability checks, reason and audit | Verify successful MFA and lockout recovery with restricted accounts |
| Integration · Q/D | Scheduled jobs, Worker, R2, WebSocket reconnect, provider callbacks, dead letters, rollback and restore | Fault injection at each durable boundary |
| Device · M/Q | Installed, cold start, foreground/background, fresh install, deep links, push opens, denied permissions, offline/resume | Physical signed Android and iOS builds, oldest and current supported OS. Simulator evidence alone insufficient |

### Acceptance trace

Owners below are the primary engineering reviewers. Q owns the replay. X01–X10 apply across all surfaces. A range of control IDs includes both ends. W denotes a work acceptance scenario, K denotes a Week, Calendar or Chores control. The gate shown is the latest phase needed for the integrated case, with a final replay in P8.

| Case | Gate and owner | Controls | Additional observable assertion |
|---|---|---|---|
| H01 | P2 A | A01–A03, J02–J04 | Restart during installation yields no private preview or duplicated application |
| H02 | P2 A | J04, J06 | Competing terminal commands produce at most one membership and one outcome |
| H03 | P2 A | J05–J08 | Old credential generation cannot win against rotation even with a pending request |
| H04 | P2 M | X03–X04, X08 | Delayed Alpha image, API response and room event never render in Beta |
| H05 | P2 A | J09–J13, J16 | Role in Beta grants zero extra Alpha actions |
| H06 | P2 A | J13–J15 | Owner count stays one throughout acceptance and repeated requests |
| H07 | P6 A | J12, K08–K11, L16 | Revocation wins even while cleanup and notification queues are paused |
| H08 | P6 A | J16, L16 | Closing invalidates pending joins and room grants, case projection remains |
| H09 | P5 A | A07–A09, J06 | Join/deletion contention leaves no enabled identity with inconsistent membership |
| H10 | P7 A | O10–O11 | Late create after deletion cannot resurrect a principal or erase journal history |
| W01 | P3 W | K01, K04–K05 | Reopen and missed turns leave next checkpoint unchanged |
| W02 | P3 W | K06, K17, K20 | Empty scan preserves pointer and creates one uncovered-job event |
| W03 | P3 W | K16, K18 | Jan 31 → Feb 28/29 → Mar 31. Last-day April is 30 |
| W04 | P6 W | K16, P06 | Missing time advances to first valid instant. Repeated time selects earlier only |
| W05 | P3 W | K15–K19 | Old reminder cannot fire after supersession. Locked IDs remain stable |
| W06 | P3 W | K09–K11 | Every ordering of accept, cancel and complete leaves one valid effective assignment |
| W07 | P3 W | K03–K06 | One actor, one count, no forged actor, correct permission to reopen |
| W08 | P3 W | K01, T02 | Delayed cron reconstructs 2/3 even after late completion. Empty week renders No jobs |
| W09 | P3 W | K20, T02 | Full break, all covered, missed, all done → pause, pause, reset, increment |
| W10 | P4 W | K07–K08, K12–K14, T03 | Month marker, next job, counts and feed converge after reassignment |
| W11 | P3 D | K13, K17–K18 | Concurrent extenders and stale revision cannot duplicate dates or advance on read |
| M01 | P5 L | L02–L04, L07 | 100 split three ways yields 34/33/33 and +66/−33/−33 for any input order |
| M02 | P5 L | L04 | 101 half each gives 51/50. Invalid totals produce zero journal effects |
| M03 | P5 L | L01–L04 | Distinct zero-decimal currency never offsets another currency |
| M04 | P5 L | L10–L13 | Duplicate report changes only reservation, no posted balance change |
| M05 | P5 L | L12–L13 | Confirm vs withdraw yields zero or one balanced batch, never both outcomes |
| M06 | P5 L | L08–L09 | Creator and payer checks use current revision. Original payment remains |
| M07 | P5 L | L09, L13–L15 | Pending terms survive edit. Reversal requires two distinct approvals and one link |
| M08 | P5 A | J15, L16 | Both departure directions preserve permitted actions only, even with cached IDs |
| M09 | P5 L | A08, J04, L16 | Rejoin reuses participant and deletion creates no balancing payment |
| M10 | P5 A | L05–L08 | Six parallel uploads finish with at most five slots. Invalid or orphaned bytes cleaned |
| S01 | P4 S | T04–T06 | Clearing a stale snapshot leaves new purchases and open items untouched |
| S02 | P4 S | T07–T09 | Reveal never enters previews, focus announcements, history payloads or logs |
| S03 | P6 S | T03, P06 | Duplicate event and reconnect produce one reaction and no opted-out alert |
| S04 | P6 S | P01–P03 | Old device generation loses, manual status expires at 12h or 1h |
| S05 | P6 M | P02–P03 | Network capture contains no coordinates. Hidden status stays cleared after resume |
| S06 | P6 M | P03 | 149m Home, 151m Out, expired unset. Assignment checkpoint unchanged |
| S07 | P6 S | P04–P06, O04 | Change eligibility between enqueue and send. Assert independent channel outcomes |
| S08 | P6 M | A10, P07–P08, X06–X07 | Restart preserves preferences, no offline writes, canonical reload on reconnect |
| R01 | P6 D | O04–O05 | Crash before publish and after send. Reclaim lease without duplicate domain writes |
| R02 | P7 P | L08, L16, O01–O03 | Check revoked socket, private file, stale session and personal allowlist separately |
| R03 | P7 O | J17, O07–O13 | Verify evidence scope, fresh auth, recovery approval and sensitive read audit |
| R04 | P7 O | X06, P09, O06 | Seed canary identifiers and query text. Stored payload has none. Recurrence reopens |
| R05 | P8 D | X07, O04–O05 | Restore and reconcile before resuming jobs. Compare measured objectives |
| R06 | P8 M | X07–X08, J03, P04 | Prior build, signed links, notification taps and staged halt recover safely |
| R07 | P8 UX | X01–X10, A10, O01–O13 | Screen readers, keyboard, large text and motion pass. No excluded launch surfaces |
| R08 | P8 PM | All surfaces | Every gate has approved evidence, owner and date. Failed or missing proof blocks launch |
| R09 | P7 PM | O02 | Repeated same actor and automation do not qualify. Second active participant qualifies once |

### Additional release blockers

Test independent of the 48 scenarios. Every row needs its own evidence. Link defects and regression tests to the affected control.

| ID | Exercise | Must hold |
|---|---|---|
| E01 | A04–A06 profile upload, invalid photo, account switch during decode | Old photo remains on failed save. No stale thumbnail or token across accounts |
| E02 | Code collisions, normalization, repeated invalid invite, blocked lookup, revoked code after copy | No directory signal, duplicate flat or unlimited attempts |
| E03 | K16–K20 partial break, membership edit, all excluded, new zone, future date beyond horizon | Stable next eligible turn and locked history, projection equals later materialization |
| E04 | L03–L09 huge integers, payer excluded, zero share, unsupported currency, stale file reservation | Exact values or explicit rejection before side effects, no numeric wrap |
| E05 | L10–L16 equal debtor ties, changed payment pair, correction after exit and disputed reversal | Stable party order, preserved original terms, no admin posting |
| E06 | T09 and L08 backgrounding, screen preview, retry after revocation, wrong content type | Remask, remove protected bytes and reject replay. No OCR endpoint |
| E07 | P01–P06 stale location, suppressed address, refreshed install token, expired notification link | No accidental visibility or wrong account delivery |
| E08 | O03–O13 failed audit storage, scope lost during preview, uncertain provider action | Fail closed or show tracked pending state. No unrecorded privileged action |
| E09 | Loss of network after commit, client process kill, duplicate queue callback | Read canonical status before new intent. One result and traceable delivery history |
| E10 | Static asset inspection, environment mismatch, preview build targeting production | Block release on credentials, test provider config, probe routes or wrong bindings |

## Efficiency, reliability and scale

**Sizing exercise, not a traffic forecast.** Apply [TRD §18](../../TRD.md) staging assumptions until G9 approval. At 100 daily chores × 90 days a single flat can hold 9,000 live recurring dates before history, tasks and swaps. A seven-day range can include 700 recurring rows. Return counts and a bounded detail page separately. For N equally full flats budget 9,000N occurrence rows and up to 100N new daily turns. Measure index bytes, historical growth and per-turn write amplification on staging. Five 10 MiB attachments can consume 50 MiB of a 500 MiB household allowance.

| Limit | Boundary tests | Excess behavior |
|---|---|---|
| 20 active members, 5 active flats per account, 20 pending applicants per flat | 19/20/21, 4/5/6 and parallel final approvals | Reject excess atomically. Preserve exit, deletion, privacy and support |
| 100 active chores and 90-day calendar requests | 99/100/101 chores, 89/90/91 days including leap/DST | Reject excess or split reads. Never silently drop work. Bound custom interval before iteration |
| 5 files per expense, 10 MiB each, 500 MiB per flat | Exactly threshold and one byte over, concurrent reservations | Five is a product rule. Other values are provisional. Reject before consuming excess, reclaim expired reservations |
| 30 nonessential alerts per person per channel per day | 29/30/31 and two concurrent sends | Atomic cap, explicit suppression reason. Approve reset zone and essential categories before release |

**Proposed staging thresholds for review.** Use representative devices and markets. Report sample size, region, percentile and baseline. These values are planning targets, not provider guarantees or production commitments.

| Signal | Starting budget | Response |
|---|---|---|
| Cold shell and navigation | p95 shell ≤2s on agreed midrange device, ≥99% frames within display budget on measured scroll | Profile startup, lazy tabs, resize images and isolate repaint regions |
| API | p95 read ≤400ms and write ≤750ms excluding file bytes and external identity challenges. Initial list page ≤50 items and ≤256 KiB | Inspect plan, rows scanned and query count. Eliminate per-row fan-out, cap fields or narrow page |
| Shared update | p95 commit to visible update ≤2s for connected devices, resume convergence ≤5s after connectivity returns | Measure commit, dispatch, room and refresh separately. Degrade to bounded refresh |
| Delivery | Oldest eligible pending target ≤2 min, 99% eligible reminders submitted within 5 min of scheduled instant | Alert on age, dead letters and suppressed/retry spikes. Separate provider acceptance from device receipt |
| Availability and safety | Proposed monthly availability 99.9%. Investigate 5xx >1% for 5 min with ≥100 requests. Any confirmed isolation or ledger error halts affected writes immediately | Page D and domain lead. Treat low-volume probe failures separately |
| Recovery | Propose RPO ≤15 min, RTO ≤2 h, critical incident acknowledgement ≤15 min | Time a restore and record observed loss. No approval if unsupported by any affected store |

### Workload and scaling decisions

- Build three synthetic profiles — quiet flat, fully loaded flat and many flats concentrated in one zone. Start with 100 simultaneous clients, ramp to 500, sustain 30 minutes, spike reconnects at double baseline for 5 minutes. Run a separate 24-hour soak with accelerated Monday boundaries. Calibrate to approved traffic and provider budgets before running. No load tests on production.
- Include concurrent completion, expense writes, upload contention, Cron overlap, reconnect, notification bursts, pagination during updates and a provider outage. Measure p50/p95/p99, throughput, throttles, D1 scanned/written rows, Worker CPU, room fan-out, queue age, R2 requests, bandwidth and cost per active flat. Fail on any invariant violation even at low load.
- Index tenant/date and party/state reads. Require query plans on realistic volumes. Keep projections bounded and reconstructible. Cache immutable content-hashed admin assets, revalidate HTML, private responses no-store. Keep notifications and file processing asynchronous with bounded consumer concurrency. Rate-limit by action, principal, flat and network where appropriate.
- If hot reads dominate, improve queries first, then materialize per-week summaries with source versions and parity checks. If room fan-out dominates, batch invalidations and shed slow clients. If queues age, isolate reminder traffic from bulk work, cap retries and scale consumers within measured provider capacity.
- At sustained >70% of a measured storage or throughput ceiling, open a capacity review. Before partitioning by flat, prove routing, account-wide membership caps, deletion barriers, payment-case discovery, transfer/exit consistency and rollback. Keep each currency journal and flat mutation together. No cross-database atomicity assumption. Defer sharding until measured bottlenecks justify it.

## Build and continuous integration

Existing [README](../../README.md) commands validate the probe only. The product pipeline below is proposed. Pin actual versions in CI, commit lockfiles and prove clean checkout reproducibility. Each job publishes a named, immutable artifact with revision, tool versions and digest.

| Job | Owner | Required output or stop condition |
|---|---|---|
| Environment guard | D | Explicit environment, expected IDs, probe denylist, safe config examples, pinned installs, no production secrets on untrusted changes |
| Contract | A | Lint OpenAPI 3.1, verify examples, compare last release, regenerate clients and fail on diff |
| Flutter | M | Dart formatting, strict analysis, unit/widget, semantics and visual checks, Android and iOS build checks on appropriate runners |
| Worker | A/D | TypeScript format, lint, type checks, domain and contract tests, empty/prior migrations, workerd runtime, staging-compatible dry run |
| Portal | O | Production web build, keyboard, browser contracts, route fallback and protected API denial tests |
| Supply chain | P | Dependency, license, secret, generated artifact and bundle inspection. Reject unreviewed high-impact findings |
| Candidate | D/Q | Signed artifacts, manifest, migration checksums, rollback version and evidence links. Promote the tested artifact, never rebuild with different code |

The current Windows setup supports a configured probe APK with `wsl.exe -d Ubuntu -u rota --exec bash scripts/validate-wsl.sh android --dev`. The checked-in native runners use temporary development identifiers. For the product choose final OS identifiers, entitlements, associated domains, asset links, permission declarations, signing and separate deployment configurations. Use macOS CI and physical iOS testing. Do not package runtime secrets with the app.

## Release and recovery

1. **Preflight.** D verifies environment fingerprints, provider modes, artifact signatures, compatibility window, additive migration plan, rollback candidate, backup recovery point, alert routing and kill switches. Q records current and prior supported builds. P checks approved provider regions, credential rotation and deletion controls. PM confirms gates and staged consent.
2. **Staging.** Rehearse from empty and previous schema, compare constraints and row counts. Expand schema, perform bounded resumable backfill with progress checks, deploy compatible Worker and browser assets, smoke with flags off then on. Run the full matrix, restore to isolation, compare journal, files and delivery state.
3. **Production.** Protected release approval. Use a fresh production Clerk application and D1, private bucket, domains, queues, room namespace, verified provider config and independent secrets. No test identities or legacy data. Apply only reviewed additive migrations before dependent code. Publish compatible API and admin assets. Verify auth, health, isolation and alarms before registration.
4. **Mobile rollout.** Proposed internal → 1% → 10% → 50% → full where stores support it. Require an agreed observation window, meaningful sample size, healthy crash-free sessions and no safety breach at each step. Use feature cohorts where store controls differ. Maintain old API compatibility until adoption criteria are met. Test optional update, required update, maintenance and signed link fallback.
5. **Halt.** On access leak, monetary discrepancy, data loss, severe crash or sustained threshold breach, freeze affected feature and mobile rollout. Isolate consumers and credentials as needed. Preserve scrubbed evidence. Restore compatible Worker and matching portal assets, keep additive columns and support installed builds. Prefer forward repair to destructive down migrations.
6. **Restore.** Disable outbound sends and writes. Restore into an isolated target. Validate ownership, memberships, deletion tombstones and current Clerk revocations, pseudonymization, journal balances, snapshot checkpoints, active file references, orphan bytes, consent and provider history. Reconcile ambiguous sends before requeue. Switch only after independent sign-off. Resume reads, writes and consumers in stages. Record measured recovery and residual loss.
7. **Close.** Verify dashboards and support reports, run synthetic smoke again, record incident review and remove obsolete schema only after old readers are gone. Legacy retirement is a separate approved operation.

### Incident ownership

| Symptom | First responder | Immediate safe state and resumption evidence |
|---|---|---|
| Identity outage or unknown signing key | A + P | Deny unverifiable sessions. Revalidate key rotation, active status and stale token denial |
| Delayed generation or missing score | W + D | Preserve locks, run deterministic replay and compare independent projection before re-enabling |
| Journal drift or paid twice report | L + P | Freeze affected writes, inspect immutable records and authorization. Never mark paid from support |
| Missing bytes or failed validation | A + D | Block unsafe viewers and finalize calls. Verify digest, ownership and references before serving |
| Queue stall, callback replay or email complaint | S + D | Pause channel, recheck current eligibility, dedupe, reconcile and replay bounded targets |
| Broken admin or operator compromise | O + P | Deny privileged changes, revoke sessions, independently verify recovery and review audit |
| Mobile crash or broken links | M + D | Halt rollout, use compatible fallback and signed replacement. Restore manual code path |

### Measurement and evidence

Only after approval, count a flat once for its local Monday–Sunday week when at least two distinct then-active members perform successful qualifying household actions. Deduplicate by command/event, exclude passive views, automated and support actions. Define active-household cohort at first qualifying week and compare week +4. Track second member within seven days, median first completion and no completion by day seven. Also measure flatmate adoption, on-time completion, swap response and latency, shared-tool use, error age, delivery health, failed mutations and corrections/disputes. Define denominators, retention, consent and target owner before collection. No household payloads in analytics.

Create one row per scenario × platform × build. Never mark blocked as passed. Preserve the fixture seed and redacted evidence rather than recording real credentials or screenshots containing private data.

| Case/control | Build and revision | Environment / OS | Fixture and clock | Expected | Actual | Evidence | Reviewer | Status |
|---|---|---|---|---|---|---|---|---|
| W07 / K04 | Pending | Staging / Android + iOS | Alpha, concurrent C and B | One completion and one conflict | Pending | Pending | W + Q | Unrun |

Release requires linked results, resolved blocking defects, scoped exceptions for nonblocking items with expiry, approved G1–G10 and a named release decision. An exception cannot waive isolation, access, financial integrity or privacy blockers.
