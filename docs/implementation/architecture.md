# System and component design

[Build plan](../../BUILD.md) · [Controls](controls.md) · [Tests and operations](verification.md)

Proposed implementation of [TRD §§3–12 and 18](../../TRD.md). Names below are logical design targets. Validate the generated contract and actual D1 behavior in P0 before treating them as production interfaces.

## High-level design

```mermaid
flowchart TD
  M[Flutter member app] -->|Clerk session over HTTPS| E[Worker API v1]
  B[Operator browser] -->|Same origin and operator MFA| E
  B --> S[Worker static admin assets]
  M --> C[Clerk]
  B --> C
  C -->|Signed lifecycle events| E
  E --> A[Identity, scope, policy, validation]
  A --> D[Domain command or query]
  D -->|Conditional batch| DB[(D1 records, history, outbox)]
  D -->|Authorized stream| R[(Private R2)]
  T[Cron sweep] --> X[Dispatcher]
  DB --> X
  X --> Q[Queues]
  X --> O[Per-flat Durable Object]
  O -->|Minimal invalidation| M
  Q --> J[Consumers recheck current state]
  J --> DB
  J --> F[FCM and APNs]
  J --> V[Resend]
  F --> M
  V -->|Verified delivery events| E
```

Use a modular monolith. A single D1 consistency boundary keeps membership, assignment, ledger and outbox checks together. Only repositories access storage. Each domain owns its tables and exposes a query or command to peers. Share policy, clock, request identity and transaction helpers. Separate durable state (D1), bytes (private R2), temporary connections (rooms), retryable delivery (Queues), and device-only settings. Never grant authority from room memory, KV, push payloads or route visibility.

### Repository seams

| Target | Implementation contract |
|---|---|
| apps/client/lib/app | Startup, typed go_router routes, build/version check, Clerk and Riverpod scope, selected flat, safe resume |
| apps/client/lib/core | Generated transport adapter, typed failures, clock and timezone boundary, capability adapters, theme tokens, accessibility and diagnostic scrubber |
| apps/client/lib/features/{feature} | Presentation widgets → controller → use case → repository interface → generated client. Immutable view state. Provide test overrides for network, clock, location, identity and storage |
| apps/worker/src | Composition root for HTTP, queue, scheduled handlers and rooms. Hono or native router chosen in G2. Middleware → schema → policy → use case → repository. No SQL in handlers |
| apps/worker/src/domains | Identity, households, work, feed, shopping, board, files, ledger, presence, delivery, support, diagnostics. Keep arithmetic and recurrence pure |
| apps/worker/src/db | Typed Drizzle tables and explicit reviewed SQL for contested writes. Separate product and probe migration manifests. Synthetic seeds separate from schema |
| Operator source → apps/worker/public/admin | Proposed separate TypeScript browser build. Publish hashed assets and public config only. Isolate API and webhook routing from static fallback |
| packages/api-contract and packages/test-fixtures | OpenAPI 3.1, examples, pinned generators, Dart and operator types, compatibility fixtures, role matrix, deterministic clock and expected outputs |

### Device state machine

`starting → version check → session check → profile → memberships → chooser | setup | flat shell`. Redirect expired credentials to recovery. Preserve only an opaque invitation during install or auth. For a private link, authorize its target before selecting or rendering. Case links resolve through personal scope. Suspended, maintenance and required-update states interrupt normal routing but preserve help and privacy paths.

- Key each private provider by account, membership period, flat and query. Increment context generation on switch, revocation or logout. Cancel requests, leave room, close sensitive sheets, clear image/data caches and drafts, then bootstrap destination. Drop results whose generation differs even if cancellation failed. Purge user-specific local settings on deletion. Device appearance can survive sign-out.
- Keep per-tab navigation and scroll within the same authorized context. Load Week first. Subscribe once per active flat, release listeners when inactive, refresh selected data on resume. Avoid fetching every tab at startup.
- Separate view state (loading, empty, data, refresh, failure, denied) from command state (idle, validating, submitting, uncertain, committed, conflict). A timeout preserves the original request key. Never enqueue user writes while offline. Allow local preference changes. Suppress stale private content until access is revalidated.
- Expose native adapters for Clerk, secure storage, camera/gallery, document picker, link handling, share, clipboard, notifications, permission prompts, sound, haptics and foreground location. No location coordinates in API models.

## Request and event contracts

Use HTTPS, JSON and `/api/v1`. Exceptions are raw signed provider callbacks and bounded byte streams. Validate input and output with runtime schemas. Reject unexpected privileged input fields. Derive actor, scope and timestamps from trusted context. Check permission on every item including nested IDs and cursors. Use no-store on private responses, same-origin browser policy, strict origin allowlist, anti-CSRF controls for cookie flows, escaped content, parameter binding and bounded body sizes.

| Group | Proposed path and command inventory | Effects |
|---|---|---|
| Identity | GET/PATCH /me, GET /me/bootstrap, POST /me/devices, DELETE /me/devices/{id}, POST /me/deletion-requests and /me/privacy-requests | Profile, selection, token ownership, deletion or case. Clerk handles credentials |
| Entry | POST /flats, POST /me/join-requests with one credential, GET /me/join-requests, POST /me/join-requests/{id}/cancel | Atomically create owner or request. Minimal applicant outcome |
| Household | Under F = /flats/{flatId}, GET/PATCH F, GET F/members, POST F/invites, F/invites/{id}/revoke, F/code/rotate, F/blocks, F/blocks/{id}/lift, F/requests/{id}/{approve,decline} | Admission change and reviewer refresh. No private invite preview |
| Lifecycle | POST F/members/{id}/{promote,demote,remove}, F/transfers, F/transfers/{id}/{accept,decline,cancel}, F/{leave,close}, POST F/impact-preview | Versioned preview and atomic transition. Restrict unlisted transfer commands pending policy approval |
| Scheduling | GET/POST F/chores, POST F/chores/preview, PATCH F/chores/{id}, POST F/chores/{id}/archive, PUT F/me/break, GET F/{week,calendar,upcoming} | Schedule revision or projection. Invalidate affected range |
| Work | POST F/tasks, PATCH F/tasks/{id}, POST F/tasks/{id}/cancel, F/jobs/{id}/{claim,complete,reopen}, F/occurrences/{id}/swaps, F/swaps/{id}/{accept,decline,cancel} | History, version, affected job and counts, feed and eligible notifications |
| Shared | GET F/feed, PUT/DELETE F/feed/{id}/reactions/{emoji}, GET/POST F/shopping, POST F/shopping/{id}/buy and F/shopping/clear-purchased, GET/POST F/info, PATCH/DELETE F/info/{id}, POST F/info/{id}/reveal | Scoped invalidations only. Reveal never included in list, cache, activity or logs |
| Ledger | GET/POST F/expenses, POST F/expenses/preview, GET F/expenses/{id}, POST F/expenses/{id}/{correct,void}, GET F/{balances,suggestions}, POST F/settlements, F/settlements/{id}/{withdraw,confirm,reject,request-reversal,agree-reversal} | Return version, posted and reserved effects. Only posting transitions move balances |
| Personal | GET /me/payment-cases, POST /me/payment-cases/{opaqueRef}/{report,withdraw,confirm,reject} | Separate projection and policy, no general flat reads |
| Files | POST F/uploads, PUT F/uploads/{id}/bytes, POST F/uploads/{id}/finalize, DELETE F/uploads/{id}, GET F/files/{id}, analogous self profile-photo routes | Reserve, quarantine, authorize and attach. Flat photos require admin. Avatar reader needs explicit shared context |
| Presence and preferences | PUT F/me/{presence,automation,notifications}, GET F/presence, POST /me/email/unsubscribe, GET F/events via authenticated upgrade | Device-generation and per-flat settings. Unsubscribe link uses specific signed purpose with safe landing and explicit action |
| Support | POST /reports, /feedback, /errors. GET /admin/{metrics,people,flats,delivery,errors,feedback,cases,audit}, POST /admin/cases/{id}/{preview,actions}, POST /admin/errors/{id}/resolve | Narrow scope per operation. Enumerate typed actions in contract. No arbitrary SQL, impersonation or household browsing |
| Provider | POST /webhooks/clerk and /webhooks/resend | Verify timestamp, raw signature, environment and event ID. Deduplicate before effects |

Braced alternatives denote distinct routes. All lists have bounded page sizes. Opaque cursor binds scope, filters and last sort key, typically (occurredAt,id) descending. Expired cursors restart safely. A preview returns authoritative normalized inputs, current versions, consequences, expiry and a digest bound to actor and scope. Commit recomputes and rejects changed terms. Previews never reserve turns, money or membership.

**Example.** POST /api/v1/flats/f1/jobs/j7/complete with an Idempotency-Key, expectedVersion 4 and attestation returns the updated job, version 5, effective assignee, actor and completedAt. The caller cannot supply an actor. In the same write insert job history and event work.completed with affected week. A second actor using version 4 gets 409 JOB_CHANGED. An authorized retry with the same key and request digest returns the original success. After revocation deny even the replay.

| Result | Client behavior |
|---|---|
| 200/201/204 | Apply authoritative patch or refetch. Acknowledge once |
| 202 | Show pending operation reference and poll bounded status. Never claim delivery or deletion completed |
| 400/422 | Map safe field codes inline. Preserve non-sensitive input. No automatic retry |
| 401 | Permit one SDK refresh for expiry, then require authentication. Reset private state on invalidation |
| 403/404 | Deny protected action or conceal resource existence. Drop revoked data. No role inference from error detail |
| 409 | Return stable code and refresh instruction. Re-read, compare and request confirmation again. No blind overwrite |
| 413/415/429 | Show size/type or quota guidance. Honor Retry-After. Preserve leave, privacy and help channels |
| Timeout/5xx | Show uncertain outcome and request ID. Retry safe reads or the identical authorized command with bounded exponential backoff and jitter. Escalate unresolved ambiguity |

Envelope fields are error.code, safe message, requestId and optional allowlisted fieldErrors, retryAfter or refresh target. Never echo raw requests, provider exceptions or database identifiers.

## Data design

Every tenant child carries flat_id and references a unique (flat_id,id) parent pair. Retain immutable identities across history, use explicit lifecycle states and UTC instants, store local dates and zone revisions separately. Index below by leading scope fields. Migration tests verify plans on realistic skew. Avoid blanket cascades for historical data.

| Aggregate | Rows, keys and invariants | Main access path |
|---|---|---|
| User | app_users(id, unique clerk_subject, state, profile_version), identity_tombstones, provider_events(unique provider,event_id), devices(user,installation,generation) | Subject reconciliation, session denial and device revocation |
| Flat | flats(id, name, zone, owner_membership_id, state, version, auth_epoch), flat_memberships(id, flat,user, role, joined, ended). Unique active flat/user. Owner pointer is sole ownership authority, must reference active member while open | Memberships by user/end and by flat/end. Owner derives admin rights |
| Admission | invites(id, flat, kind, digest, generation, expires, revoked), join_requests(credential, applicant, state, version), applicant_blocks, ownership_offers | Unique active code digest, unique pending flat/applicant and pending transfer per flat. Bound attempts. Store protected recoverable share material separately if re-sharing requires it |
| Schedule | chores, chore_schedule_versions(anchor, interval, unit, weekday, requested_day, last_day, revision), chore_rotation_members(position, included), member_breaks(start,end), generation_checkpoints(next_date,next_turn,inputs_version) | Unique ordered positions and member per revision. Zone changes and break edits invalidate affected plans |
| Jobs | jobs(id,flat,kind,due_local,zone,original,effective,status,locked_at,version), chore_occurrences(job,chore,schedule_revision,turn,live), one_off_tasks(job,creator), assignment_history, completions(actor,at,reopened_at), swaps(requester,recipient,job_version,state) | Put flat, chore and due_local together on occurrence for unique live date. Unique active completion and pending swap per job. Index flat/date/status and flat/effective/status/date |
| Scores | weekly_snapshots(flat,local_monday,zone_revision,boundary,done,total), member_week_results, append-only job/roster/break history | One authoritative result per flat/week and member/week. Rebuild as of cutoff |
| Shared | activity_events(source_id,type,at), reactions(event,user,emoji), shopping_items(added_by,bought_by,bought_at,cleared_at,version), flat_info_items(type,fields,secret_ref,version) | Unique source and reaction tuple. Index feed by flat/time/id and shopping by flat/state/id. Separate protected Wi-Fi field |
| Money | ledger_participants(flat,stable_account_ref), currency_ledgers(flat,currency,version), expenses(creator,current_revision), expense_versions(payer,total,reason,actor,at), expense_shares(version,participant,units), ledger_entries(batch,participant,signed_units,currency,source), settlements, settlement_events | Unique participant across rejoin, unique revision, posting source and reversal per original. Index party/currency/state. Balance cache, if introduced, must reconcile to journal |
| Bytes | upload_reservations(owner,target,slot,expires,size,state), files(opaque_key,digest,type,size,state), expense_files(expense,file,slot) | Unique live slot per expense, slots 1–5. Count reserved and committed bytes. Explicit reference and cleanup policy |
| Presence and delivery | presence_settings(user,flat,device_epoch,hidden,sequence,source,expires), notification_preferences, push_subscriptions, email_suppressions, notification_jobs | Unique current setting per member. Index due work and expiry. Dedupe occurrence/recipient/reminder/channel |
| Infrastructure | idempotency_keys(actor,scope,operation,key,digest,result_ref), outbox_events(id,version,resource), event_deliveries(event,destination,state,lease_until,attempt,next_retry) | Unique command tuple and target pair. Index status/next_retry and lease expiry |
| Operations | client_error_reports, error_groups(fingerprint,state,last_seen), feedback, support_cases(scope,reason,evidence_ref,status), admin_audit_log(actor,scope,action,target,outcome,at,request_id) | Case-scoped access and auditable reads. No routine content or credentials in audit rows |

### Conditional write discipline

1. Authenticate, normalize, validate bounds and resolve current authority before returning any result. Read versions for a candidate plan. Use strongly current reads for revocation, membership and ledger decisions.
2. In one supported D1 atomic batch, guard against stale membership, actor, lifecycle and aggregate versions. Insert a unique command marker only from eligible rows. Make **every** dependent statement conditional on the winning attempt ID. A zero-row UPDATE alone does not roll back subsequent statements. Assert expected cardinality and totals inside the batch using constraints or tested aborting triggers. Prove rollback on any failed assertion.
3. Persist resulting facts, version increments, idempotency result reference, history and bounded event targets together. A losing attempt produces no history, notification or money. If the same key races, reauthorize and compare digest. Different input on that key fails. A revoked terminal actor may receive only a safe receipt through their own operation status.
4. Return after commit. Resolve external effects by outbox, never during the database write. A resource too large for one batch uses staged immutable rows and a conditional active-revision switch. Keep authorization effective immediately even if materialization is behind.

## Critical algorithms and transition rules

### B1 · Lifecycle

- Reconcile Clerk subject on first verified request or signed webhook. Keep last processed revision and deletion tombstone. Re-fetch authoritative state when provider order is ambiguous. Fail closed on unavailable keys, invalid issuer, audience, signature, authorized party or expired token. Support key refresh on rotation with bounded retry. Require live revocation checks for sensitive reads and commands. Enforce current membership and operator scope independently.
- Create flat, six-character code, first membership and owner pointer in one validated operation. Reject collisions and retry bounded generation. Rate-limit lookups, return generic invalid result for unknown, blocked or expired credentials. Pending → approved, declined, cancelled or invalidated. Approval rechecks credential generation, block, capacity, flat status, account status and applicant uniqueness. Revoke/rotate invalidates associated pending attempts. Block invalidates outstanding admission.
- Owner offer leaves current owner intact. Accept only active named recipient and current offer version. Swap owner pointer and clear former owner's elevated role atomically. Invalidate competing offers. Last member closes. Never infer transfer from inactivity.
- Exit transaction ends period, bumps authorization epoch, clears visibility, cancels outstanding swaps/offers and invalidates jobs for old memberships. Authoritative reads immediately show current/overdue open work and future one-offs unassigned. Replan future recurring dates under B1, preserving locked history and completed work. Repair in bounded chunks with epoch checks. Close invalidates all admissions, memberships, rooms, future work and reminders. Preserve personal cases.
- Deletion request rechecks zero memberships in the same guard used by admission. Mark deleting, cancel applications, deny new joins, cut off case access and enqueue Clerk operation. Reconcile provider success before anonymizing under retention policy. External deletion of a sole owner locks sensitive household administration for verified support resolution. Keep an ownership reference until recovery. Never silently promote a user or manufacture a payment.

### B2–B4 · Scheduling and credit

```text
plan(revision, checkpoint, throughDate, eligibilityHistory)
  derive each due date from original anchor and ordinal in local calendar units
  use committed assignment facts for locked dates
  for each unlocked date scan the roster once from nextTurn
    first active, included member outside inclusive break wins
    on success set nextTurn to successor of winner
    otherwise emit unassigned, keep nextTurn
  return dates, assignments, next checkpoint and input versions
```

- Use the identical pure engine for previews, distant reads and writes. Only committed generation advances a checkpoint. Materialize 90 rolling days, chunk by chore and time, extend on demand before a distant mutation. Deduplicate generation and unassigned notification. Fail stale batches on any schedule, roster, break or zone revision change. Recompute from the last valid checkpoint before the affected range.
- N positive and bounded. Day steps are calendar days. Weekly steps retain weekday. Monthly steps clamp the original requested day in each month, explicit last-day stays at month end. Apply zone changes next local Monday. A missing reminder uses the next valid instant, repeated time uses the earlier instant. Dedupe by logical reminder, independent of UTC adjustment.
- Lock on earliest of local day start, swap acceptance and early completion. Preserve original versus effective versus actual actor. A break cannot erase a lock. Title keeps anchor and turn. Membership edits use next surviving turn in old order, explicit reorder uses new head. Cadence requires preview and new anchor after locks. Supersede only unlocked future dates and cancel obsolete reminders/requests. Archive preserves history and outstanding commitments.
- Open → completed → reopened with append-only attribution. Claim requires still unassigned. One-off edits and cancellation require open state. Pending swap belongs to one open recurring job. Recheck current effective requester, eligible recipient and revision at acceptance. Decline permits another request. Completion, stale eligibility, departure or supersession terminally invalidate pending requests. No transition consumes another turn.
- Week query separates carried overdue work from counted due jobs. Count each noncancelled due job once including unassigned. Use local Monday inclusive to next Monday exclusive. Reconstruct as of the closing instant from event history, even if cron runs late. Credit early completion to due week. Covered obligations are excused. Full break or zero remaining obligations pauses streak, any missed obligation resets, all finished increments. Late completion/reopen changes history only. Show No jobs for zero denominator.

### B5–B6 · Money

1. Parse decimal strings with the selected supported currency exponent. Reject excess precision, unsupported currency, duplicate participants, missing active payer, unsafe converted or aggregated totals and nonpositive amount. Use exact integers/rationals across clients and server with checked SQLite bounds. Serialize large values as decimal strings.
2. Equal weights are 1. Percentage weights are exact common-scale integers totaling 100%. For amount T and total weight W, allocate floor(T × weight / W), then award remaining units in descending remainder order, ties by ascending immutable participant ID. Fixed shares are nonnegative and sum to T. Active payer may be absent from participants.
3. Post +T to payer and negative shares to participants. Assert zero per currency before commit. Version changes reverse prior effect with linked entries and post replacement. Void only reverses prior expense effect. Require active creator or current payer, reason and fresh preview. Keep original payer history, former allocations and confirmed payments. Never add departed people to new spending.
4. Posted balance is sum of signed journal units. For suggestions only, apply pending amounts as hypothetical debtor credits and creditor debits. Sort largest debt and credit first with stable ID ties. Match minimum magnitude, reduce and reorder until balanced. Recheck current pair, amount and currency ledger version on report. Never convert currencies or send money.
5. Pending → withdrawn by reporter, rejected by creditor or confirmed by creditor. Guard original terms and state. Preserve pending terms across edits, show changed balance and require renewed acknowledgement. Confirm posts debtor credit and creditor debit once. Rejection/withdrawal releases reservation. Confirmed → reversal requested → reversed only with distinct other party agreement and one opposite journal batch. Disputes record evidence only.
6. Former-member query starts from verified stable participant, never a supplied flat ID. Return case reference, minimal other-party label, amount, currency, state and allowed actions only. Recheck match on report. Exclude settled cases, receipts, flat metadata, streams and reversal actions. Rejoin attaches new membership to same participant. Route unresolved deleted-party obligations to support.

### Shared surfaces and files

- Generate feed from selected committed domain events once. Use desired-state reactions. Shopping buy is a conditional open → purchased update. Clear only observed purchased IDs still at expected version. Mask Wi-Fi by default and after background, scope change or sheet close. Return reveal values only on explicit authorized request.
- Reserve size and slot before transfer. Use generated private keys, bounded streaming, type allowlist, magic-byte and decoder validation, safe PDF handling, dimension limits and image metadata removal. Reject ambiguous payloads and unsafe files. No OCR. Quarantine until approved. Recheck current membership and target on finalization. Reuse a reservation on retry. Expire abandoned slots and sweep unreferenced bytes after a grace period with a second reference check. Never delete a referenced object during repair.
- Read through Worker after fresh authorization, with safe content type, no sniffing and no-store. Authorize range requests independently. Cancel transfers and clear previews on revocation. No public bucket, bearer link in logs or reusable grant for prior members.

### B7 · Presence, rooms and delivery

- Hidden clears status and bumps device epoch. Re-enable explicitly. Only one designated device sends foreground automatic results. Compare distance locally with 150 m threshold, propose inclusive boundary and test 149/150/151. Ignore stale sequence, prior device and automatic writes inside a manual override. Manual Home/Out and automatic states expire after 12 hours, On the way after one hour. Filter expired state on read even when cron is late.
- On socket upgrade validate token and current membership. Associate account, membership epoch and expiry. Use minimal event ID, type, resource version and opaque reference. Check revocation before fan-out, explicitly close removed/expired connections. Reject client domain commands on room sockets. Reconnect with jitter, refresh by cursor, full scoped refresh on gaps. Deduplicate, coalesce bursts and bound slow-client buffers.
- Outbox writes event and bounded destinations at commit. For large groups page an audience snapshot off request path, then intersect with current eligibility. Claim targets by expiring lease, dispatch, acknowledge and sweep stale claims. Unique event/destination and provider idempotency where supported. Reconcile timeout after provider acceptance before retry. Expose unresolved delivery for controlled replay. Never promise exactly-once external delivery.
- Push via FCM including APNs routing, event email via Resend. Store per-flat channel/category flags and token generation per installation. Validate verified address, global suppression, consent, current membership and resource state at send time. A disabled email path cannot block eligible push. Verify callback signatures, record provider IDs and delivery status, suppress hard failures, retire invalid tokens and honor unsubscribe. Never conflate accepted with delivered. Minimal text and opaque links only.
- Candidate recipients for product approval — due chores to current assignee, uncovered jobs to eligible members once, swaps to involved parties, joins to reviewers, reactions to event actor, shopping and completions to eligible peers, money to affected active parties, membership changes to remaining members. No chat, sensitive payment details or prior-flat delivery. Applicants see outcomes through personal state.

### Operations and security

Treat scheduled jobs and provider callbacks as versioned contracts. Queue only identifiers, schema version, event ID and expected resource version. The reminder producer calls the same recurrence engine as the API. Consumers reload canonical records, reject incompatible versions into a dead-letter path, and record queued, attempted, provider-accepted, suppressed, ambiguous or permanently failed status separately. Use bounded retries for transient failures. Acknowledgement never means the recipient read a message. Track orphan removal as a retryable job with an observable completion record.

Use a separate platform capability model with MFA, explicit case scope and auditable sensitive reads. Reverify before high-impact commands. Bind reason, evidence and preview to exact action and current state. Record outcome and correlation ID. Deny sensitive responses if mandatory audit cannot commit. Independently verify operator recovery, revoke old sessions and reenroll MFA. Never expose Wi-Fi, raw tokens, receipts or general household contents in routine summaries.

Apply a server allowlist after client scrubbing. Keep approved opaque user/flat references, route template, platform, build, short device class, normalized error family and request ID. Drop query strings, bodies, credentials, personal text, coordinates, clipboard, entire user agents and sensitive headers. Group by normalized signature and component. Increment on recurrence and reopen resolved groups. Separate abuse evidence from diagnostics, control access and purge under approved policy.
