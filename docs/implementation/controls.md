# Screen and control contracts

[Build plan](../../BUILD.md) · [Commands and data](architecture.md) · [Case index](verification.md) · [Design source](../../design.md)

Each ID is a stable acceptance-test prefix. Split alternatives into separate test names, for example J06.approve.allowed, J06.decline.stale. The heading identifies the implementing team. M owns mobile rendering and native interaction, O owns browser rendering, UX owns copy and accessibility, Q owns independent acceptance. A domain owner enforces authorization server-side. Follow [permissions](../../PERMISSIONS.md) even on a stale screen or direct API call. Proposed extras that require unlisted writes stay disabled pending approval.

## Shared component contract · M and UX · P1

- Match [design §§1–8](../../design.md) in logical units. Geist Variable, two-weight 33.6 headline, 14–16 body, 16 input, tabular totals, monospace codes. Center member content at 576 max, 16 side insets and 20 section gaps. Cards 28 radius, drawers 32 top and ≤92% visible height, pill controls, amber 56 FAB above safe-area navigation. Admin width 768 with responsive KPI grid. Reproduce light/dark tokens, layered gradients, shadows and active press in the native component gallery.
- Header shows contextual headline and truncated active flat pill. Floating 60-high navigation up to 460 wide. Active label expands, every inactive icon keeps an accessible name. Preserve inset and bottom padding for final rows. Avoid keyboard and FAB overlap. Use at least 44 logical touch area, target 48 on Android even for a 24 checkbox. Wrap or stack at large text.
- Week lavender progress, pink reviewer prompt, sun Next up and balance, mint score. Cycle lavender/pink/sun/mint on chores. Use labels and icons alongside color. Dark canvas #0d0a14, cards #19131f, primary #c4b5fd. Honor motion, audio and vibration tokens. No burst or translation under reduced motion.
- Every remote action checks permissions, scope, version, connectivity and input. Hide unavailable privileges, disable temporarily blocked controls with a reason. Submit once and label progress. Commit feedback only after confirmed success. Keep draft on recoverable validation, focus first error. Handle ambiguous timeout by checking the original operation, conflict by refresh and explicit review, revocation by clearing the scope. Never retry a destructive operation as a new intent.
- A confirmation names the subject, affected flat, consequences and cancel route. Fresh Clerk authentication for removal, role changes, transfer, closure, account deletion and privileged support. Recheck after challenge. Cancel, native back, swipe and backdrop use the same discard guard. Destructive dialogs start on the safe choice. Return focus to trigger or logical next item. No hidden mutations on dismissal.
- All data surfaces test loading, empty, content, retryable failure, offline, revoked and outdated states. Forms add invalid, submitting, uncertain, conflict and saved. Files add progress, cancel, failed validation, retry and unavailable. Use accessible status announcements. Toasts max two for five seconds. Provide durable alternatives to timed Undo. Only offer inverse commands allowed by policy. Shopping unbuy and recurring archive restoration need explicit approval, do not fake them locally.

| ID | Control | Trigger and outcome | Guard and recovery |
|---|---|---|---|
| X01 | Launch / resume | Check version, Clerk, memberships and current permissions. Restore valid last selection, otherwise sole membership, chooser or setup | Clear inaccessible view first. Offer retry or sign-in, no cached private fallback |
| X02 | Week / Calendar / Chores / Together | Route to selected tab, lazy load and announce selection. Keep tab position per authorized flat | Four tabs only. Leave sensitive drafts through discard guard |
| X03 | Header flat pill / pink dot | Open flat menu. Reviewer with pending requests opens inbox with Back to menu | Badge is count/status to screen readers. Refetch if request already resolved |
| X04 | Flat switcher / current marker | Choose another active flat, cancel old work, fetch new roles and restore only scoped choices | Drop delayed responses. Removal returns to chooser/setup, never the preceding flat's data |
| X05 | Back / Close / Cancel / Keep editing / Discard | Close clean sheet or confirm discarding edits. Restore focus and scroll | During uncertain writes retain status. Cancel draft reservations only |
| X06 | Try again / Refresh / Start over | Retry failed safe load, refetch canonical resource or rebuild shell from bootstrap | Keep request ID for support. No repeated posting, sign-out or erasure from Start over |
| X07 | Offline / maintenance / Update / Open store | Disable network actions, explain reason, recover automatically or open correct store | Local preferences and safe help remain reachable. Mandatory update blocks incompatible actions |
| X08 | Notification / invite / unavailable link | Parse allowlisted destination, verify identity and destination rights, route after check | Unavailable → safe Home or setup. Never open arbitrary URL from payload |
| X09 | Pagination / load more / pull to refresh | Append unique IDs in server order or refresh first page | Exhausted cursor ends list, stale cursor restarts. Retain current scroll on recoverable error |
| X10 | Toast Undo / dismiss | Invoke authorized inverse with current version or dismiss message | Conflict restores canonical state. Dismiss changes no business data |

## Access and account · A · P1–P2 · H01, H04, H09–H10, S08

| ID | Control | Trigger and outcome | Guard and recovery |
|---|---|---|---|
| A01 | Welcome / Sign up / Sign in | Start supported Clerk flow, preserve opaque continuation | Use welcome art only. No user lookup, household preview, PIN or member browser UI |
| A02 | Verify / Resend / Change identifier | Clerk verifies factor, rate limits resend and resolves session | Explain expired/incorrect code safely, show countdown and alternate route |
| A03 | Forgot access / Recover / Return | Provider recovery, then resume pending invite after fresh authorization | Do not reveal account existence or log recovery material |
| A04 | Profile / Save / Manage account | Update Rota display fields or open Clerk-managed details. Recheck verified contact changes | Enforce allowed fields. Profile cannot edit roles, bypass deletion or expose directory |
| A05 | Add photo / Choose / Replace / Remove / Skip | Optional post-verification private avatar. Pick, prepare, preview, upload, then associate | Cancel leaves old image. Permission denied permits Skip. Fallback initials on missing image |
| A06 | Sign out | End Clerk session, unlink device delivery, clear providers, private thumbnails, sheets and sockets | Clear locally even if network fails, invalidate delivery safely. Require fresh bootstrap |
| A07 | Delete account / View memberships / Go to flat | List all blockers, show appropriate transfer, leave or closure routes and outstanding-case consequences | No bypass via Clerk settings. Debt alone never blocks. Privacy requests remain separate |
| A08 | Confirm deletion / Cancel | Reauthenticate, recheck zero memberships and request tracked deletion. Revoke personal access | If approval won, show blockers. If already deleting show status. Never report success before confirmation |
| A09 | Privacy / Request data / Erasure help / Contact support | Explain visibility, retention and review. Submit minimal request, return case reference | Keep access independent of membership. Identity verification precedes disclosure |
| A10 | Tour Skip / Next / Back / dots / Let’s go / Replay | Three steps Week, turns, Together with authorized avatars. Dismiss or finish, replay from menu | No private preview outside authorized scope. Accessible slide index, no forced motion |

## Admission and governance · A · P2 · H01–H10

| ID | Control | Trigger and outcome | Guard and recovery |
|---|---|---|---|
| J01 | Create flat / Name / Time zone / Create | Signed-in user confirms named zone and name. One flat, owner and six-character ID. Show invitation sheet | Reject empty fields, invalid zone and capacity. Duplicate tap returns same flat |
| J02 | Join / Paste code / Open invitation / Request | Signed-in account submits a valid credential once. Show pending and next steps | Six-character code or opaque link. Safe invalid, revoked, expired, duplicate or blocked result |
| J03 | Install / Continue / Enter manually | Store link for current OS, resume after install/auth or enter code | Neutral landing page only. No automatic admission |
| J04 | Pending / Cancel request / Check again | Applicant sees own requests and outcomes. Cancel pending, refresh approved membership or acknowledge decline | Race loser sees terminal outcome. Only approval opens household |
| J05 | Invite / Copy ID / Copy link / Share | Active member uses existing valid credential via native clipboard/share | Explain approval required. Recheck before share. No active link → reviewer creation or ask admin |
| J06 | Requests / Approve / Decline | Admin or owner sees minimal applicant. Review and resolve one pending request. Refresh badge and membership | No self-approval. Cancellation, block, capacity or old credential prevents admission |
| J07 | Create link / Revoke / Rotate code | Admin or owner creates individual link or confirms invalidation with affected request count | Superseded value cannot admit. Cancel associated pending requests, preserve unrelated credentials |
| J08 | Block / Unblock | Reviewer confirms target applicant, revoke pending eligibility or lift block | Unblocking requires fresh application. No automatic approval |
| J09 | Members / Person / Status | Show authorized member labels, role, current presence and allowed actions | Do not expose private account details, other flats or hidden-status signal |
| J10 | Flat settings / Rename / Photo / Change zone / Save | Admin or owner updates metadata. Show prospective timezone effective Monday and locked commitments | Version conflict prompts revised preview. Member has read-only view |
| J11 | Promote / Demote | Owner only, reauthenticate and confirm named member. Update all devices | Multiple admins permitted. Cannot demote owner or grant operator role |
| J12 | Remove member | Admin or owner previews work, swaps, presence and payment consequences. Confirm ordinary member only | Owner must demote an admin first. Never remove owner. Revoke access immediately |
| J13 | Transfer / Choose recipient / Offer | Owner selects active member and confirms. Display pending state and original owner | A pending transfer does not permit owner exit. Invalidate stale offers |
| J14 | Accept ownership | Named active recipient reauthenticates and accepts. Former owner becomes ordinary member | Reject duplicate/stale, wrong recipient or departed recipient. Exactly one current owner |
| J15 | Leave / Review consequences / Confirm | Non-owner leaves even with balance. Explain unassigned work, loss of files and retained personal cases | Owner redirected to transfer or closure. Last member closes. Refresh selected flat and routes |
| J16 | Close flat / Confirm | Owner reauthenticates after impact preview. End memberships, admissions, future work and access | Outstanding cases remain. No physical erasure promise. Never suggest transfer to absent users |
| J17 | Report / Ownership help / Submit evidence | Signed-in reporter opens scoped support case for item, abuse, unavailable owner or dispute | Minimal evidence and reference. Inactivity never transfers ownership automatically |

## Week, Calendar and Chores · W · P3 · W01–W11

| ID | Control | Trigger and outcome | Guard and recovery |
|---|---|---|---|
| K01 | Previous / Next week / This week | Move by local Monday, reset to current week, load grouped counts, progress, carried overdue and inbox | Show date range. Empty, all done, no personal jobs and uncovered work differ |
| K02 | Progress / avatars / presence | Show completion ratio, Your tasks and Housemates counts. Avatar opens permitted presence detail, own opens picker | Status never changes eligibility. Informational metrics have no false button role |
| K03 | Job row / Details | Show original, effective, completion author/time, local date, covered/overdue/unassigned text and history | Expose only allowed commands. Explain frozen score on late update |
| K04 | Checkbox / Mark done / Did you do this job? | Any active member completes open job as self, confirm helping. Update both views, feed and live counts. Final-week feedback only on transition | Cancel leaves open. Duplicate/conflict shows winner. Early completion locks. No fabricated actor |
| K05 | Undo / Reopen | Completion actor or admin restores assignment if active, else unassigned. Append history | No change to closed score or turn. Deny unrelated helper or stale completion ID |
| K06 | Claim | Active member claims currently unassigned job. Refresh row and counts | One winner. Claim alone never completes or advances rotation |
| K07 | + Task / Date / Assignee / Save | Use Week or selected Calendar date. Require title, date and active assignee. Return to relevant day | One-off only. No recurring controls. Preserve draft on validation |
| K08 | Edit / Reassign / Cancel task | Creator or admin adjusts open one-off, resolves departed assignee, confirms cancellation | Preserve completed records. Revalidate current assignee and day markers |
| K09 | Swap / Pick person / Ask | Effective assignee chooses another eligible roster member for this open recurring occurrence | Exclude self, break, excluded, departed. Empty explains lack of candidates. One pending request |
| K10 | Pending / Cancel request / Ask someone else | Requester cancels pending or starts new request after decline | No reassignment from cancellation. Completion or supersession closes stale request |
| K11 | Inbox Accept / Decline | Named recipient responds. Accept changes one effective assignee and locks. Show result to both | Race against cancel, departure, break or completion → refresh. No series change |
| K12 | Previous / Next month / Today | Load bounded month, seven-column grid, today ring, accessible markers and selected day | Amber for own open work, lavender other open. Use labels as well. Today uses flat time |
| K13 | Day / Close expanded day / Add task | Expand populated or empty day, show same job controls and add with selected date | Preserve grid focus and scroll. Reduced motion changes instantly. Refresh before distant write |
| K14 | Next up for you | Open earliest future unfinished effective assignment, jump to its date | No upcoming work → explanatory empty card. Do not conceal older overdue items |
| K15 | New chore / Chore card | Two-column cycling tiles, title, cadence, current/next turn, eligible count. Create or edit sheet | Empty grid offers dashed add card. Any member may manage. Adapt columns at large text |
| K16 | Repeat / Interval / Unit / Weekday / Day / Last day / First date | Weekly, two weeks, monthly or custom N days/weeks/months. Show relevant inputs and next dates | Validate positive supported N and compatible anchor. Show clamp/restoration. Clear incompatible hidden values |
| K17 | Include / Exclude / Drag / Move up or down | Change ordered roster, preview skipped and unassigned turns. Accessible button alternatives | Distinguish exclusion from break and membership. Reorder intentionally resets head, roster edit preserves surviving turn |
| K18 | Preview / Save changes | Show new dates, assignments, locked exceptions, invalidated swaps and reminder effects. Commit reviewed revision | Title keeps anchor. New cadence starts after locks. Stale preview must be regenerated |
| K19 | Archive / Keep chore / Confirm | Stop future generation, cancel unlocked future occurrences and related reminders. Show surviving commitments | Preserve locked work and history. Never hard delete by swiping |
| K20 | My break / Start / End / Open ended / Return | Member sets own inclusive dates in selected flat. Show skipped turns and retained locks | Reject inverted dates. Return preserves roster position. Everyone unavailable → unassigned and notify once |
| K21 | Join prompt / Reminder prompt / Not now | Route reviewer to requests, member to relevant push settings or dismiss explanation | Avoid repeat prompts after denial. No permission required to complete work |

## Together and shared information · S · P4 · S01–S03, W08–W09

| ID | Control | Trigger and outcome | Guard and recovery |
|---|---|---|---|
| T01 | Feed / Shopping / Money | Switch one segmented view, lazy fetch, retain independent scroll in flat | Refresh dirty section after room invalidation. No chat segment |
| T02 | Score / Streak cards | Informational gauge Getting there below 50%, Cosy 50–79%, Sparkling ≥80%. Explain numerator, denominator, week and paused streak | No jobs for empty denominator. Label live vs frozen. No fabricated streak for coverage |
| T03 | Activity / Reaction / Remove reaction | Open authorized source, choose supported emoji or remove own. Reconcile totals by event/user/emoji | No duplicate after reconnect. Missing source stays safe. Report via J17 |
| T04 | Add item / Suggestion / Submit | Require nonblank label. Chip adds suggested item. Record contributor | Retry same intent once. Explicitly separate intentional identical purchases from retried submission |
| T05 | Bought checkbox | Mark open item purchased as self. Show buyer across devices | Race loser sees existing buyer. Never overwrite attribution. No unauthorized unbuy |
| T06 | Clear purchased / Confirm | Preview purchased count and clear observed eligible purchases | Disabled if none. Preserve open items and concurrent purchases outside preview |
| T07 | Flat info / Add / Type / Save | Pick Wi-Fi, contact or note. Show appropriate network, phone/email or text fields. Explain shared visibility | Validate type-specific fields. Never auto-publish phone contacts or advertise secure vault |
| T08 | Edit / Delete entry | Any active member edits selected entry or confirms deletion | Preserve unseen password on unrelated edit. Stale change prompts refresh |
| T09 | Reveal / Hide / Copy Wi-Fi | Explicitly authorize reveal and copy only on user action, announce copied without repeating value | Remask on background or exit. Never include value in notification, log or normal list. QR deferred pending policy |

## Money · L and A · P5 · M01–M10

| ID | Control | Trigger and outcome | Guard and recovery |
|---|---|---|---|
| L01 | Currency selector / Balances / Recent / All square | Separate posted totals, pending reservations and suggestions per currency. Open bounded history | Never sum across currencies. Distinguish no activity from settled and pending |
| L02 | Add expense / Description / Amount / Currency | Create local draft, parse exact currency precision and validate positive amount | Changing currency recalculates preview, no conversion. Reject precision loss and overflow |
| L03 | Payer / Participant toggles | Choose one active payer and one or more distinct active participants | Payer may be excluded from split. Membership change invalidates preview |
| L04 | Equal / Fixed / Percentage / Reset split | Show allocations, remainder, remaining amount or percentage. Recompute from exact weights | Disable save until totals reconcile. Confirm discarding custom values. Never silently normalize invalid input |
| L05 | Attach receipt / Image / PDF | Select supported file, reserve slot, show per-file state and progress | Five including reservations. No scan button. Reject invalid size/type, permission denial or quota with next action |
| L06 | Retry upload / Cancel / Remove staged file | Reuse valid intent or request new expired reservation. Remove only draft attachment | Keep successful draft fields. Do not orphan a committed receipt. Prevent duplicate slot allocation |
| L07 | Preview / Save expense | Show payer, selected currency, exact per-person totals and file state. Submit once, refresh balances | Resolve pending/failed attachments or explicitly remove them. Conflict requires review. No partial posting |
| L08 | Expense / Receipt thumbnail / PDF / Close | Authorized active member opens detail, history, protected viewer or attaches another valid receipt | Recheck every read. Handle missing file and revoke preview on removal. No former-member receipts |
| L09 | Correct / Void / Reason / Confirm | Active creator or current payer sees delta, affected balances, previous payments and version. Enter reason and confirm | No admin override. Never erase confirmed payments or add former participants. Stale version refreshes |
| L10 | Settle up / Select suggestion | Explain external transfer, counterparty, currency and exact amount | Show current match only. Rota never initiates funds transfer. No action against already reserved amount |
| L11 | Report paid | Current debtor attests external payment. Create pending report and reserve suggestion | Posted totals unchanged. Stale match requires refreshed suggestion. Duplicate returns original |
| L12 | Withdraw | Reporting debtor withdraws pending report. Release reservation and recompute suggestions | If creditor already confirmed, show confirmed state and allowed support path |
| L13 | Confirm received / Reject | Named creditor checks original terms and changed-balance warning. Confirm posts once, reject releases pending | Cannot confirm own report. Concurrent winner shown. Never convert changed terms silently |
| L14 | Request reversal / Agree | Active payment party requests opposite posting. Other party explicitly agrees after impact preview | No self-approval, double reversal or direct editing. Former parties use support |
| L15 | Dispute / Get help | Open minimal scoped case with payment reference and evidence | No automatic posting, forced confirmation or suspension of identity rights |
| L16 | Personal outstanding payments / Case | Available from account and zero-flat home. Display only reference, minimal label, amount, currency, state and applicable L11–L13 | No household header, files, history, room, reversal or other balances. Remove resolved case. Deletion revokes access |

## Presence, preferences and settings · S and M · P1, P6 · S04–S08

| ID | Control | Trigger and outcome | Guard and recovery |
|---|---|---|---|
| P01 | Home / Out / On the way | Set own manual status per flat. Show timestamp and expiry. First two last 12h, third 1h | Manual wins over automatic until expiry. Never change job eligibility |
| P02 | Hide / Re-enable | Clear public state and invalidate automated writers. Re-enable to unset and allow fresh choice | Hidden looks unset to others. No permission prompt on hide. If offline explain server change pending user retry and cease local checks |
| P03 | Use location / Set home / Replace device / Disable | Explain foreground scope, request permission in context, save anchor locally, designate one device | No coordinates transmitted. Denial leaves manual choices. Old device cannot overwrite. Stop sampling on background |
| P04 | Push / Enable / Open system settings | Prompt only on intent, register current installation and show actual permission state | Denied, unsupported or stale token does not block product. Recheck after settings, rotate on refresh |
| P05 | Email / Verify address / Unsubscribe | Show verification and global suppression separately. Route verification to Clerk and confirm opt-out | Global suppression beats flat preferences. No automatic re-enrollment on address change |
| P06 | Category switches | Independent push/email per flat for chores, swaps, join requests, reactions, shopping, money, member changes and completion | Disable ineligible combinations with reason. Roll back failed toggle. No chat. Recheck at send time |
| P07 | System / Light / Dark | Device-only theme preview and persistence. Follow OS changes in System | Restore offline and across restart. No other device effects |
| P08 | Sound / Vibration | Independent device choices, sound initially off and haptics on. Feedback after acknowledged completion and purchase | Respect OS settings and accessibility. No duplicate buzz on retry or remote replay |
| P09 | Feedback / Send / Help | Submit explicit text, category and allowed diagnostics. Give receipt or retry with same intent | No hidden screenshot or private payload. Keep feedback separate from protected abuse evidence |

## Operator web · O and P · P1, P7 · R01–R09

All rows require a live platform scope, MFA and server-side checks. Log sensitive reads and writes. Require verified case, fresh authentication, impact preview, reason, confirmation and durable audit for high-impact commands. Cancel returns to unchanged case. No flat-admin inheritance. Responsive keyboard and screen reader navigation, skip link, headings and focus restore apply throughout.

| ID | Control | Trigger and outcome | Guard and recovery |
|---|---|---|---|
| O01 | Sign in / Verify MFA / Sign out / Access denied | Challenge platform user and load allowed sections only. Expiry removes data | Flat role alone denied. Locked-out operator follows independently approved recovery |
| O02 | Overview / Activity / Range / Filter | Show authorized aggregates, sign-up growth, active households and metric definitions | Mark stale or unavailable data. No raw household feed or unapproved tracking |
| O03 | People / Flats / Search / Details | Rate-limited, paginated minimum summary, open audited drawer | No broad export, credentials, receipts, passwords or unrestricted household inspection |
| O04 | Delivery / Push / Email / Reminders / Suppression | Show status, age, eligibility cause, retries and redacted provider references | Never display device token or message body. No manual override of consent |
| O05 | Failed target / Replay | Privileged operator reviews delivery evidence, reason and current eligibility. Requeue selected safe target | Block ambiguous sends pending reconciliation, duplicate target or expired eligibility |
| O06 | Errors / Open / Resolved / Detail / Resolve | Group scrubbed recurrence, inspect affected build and mark resolved | Reappearance reopens. Concurrent update preserves new occurrence |
| O07 | Feedback / Report / Case / Escalate | Assign scoped investigation and record reason, evidence reference and disposition | Evidence access limited to case. No routine access to reported household |
| O08 | Move user / Preview / Confirm | Apply old-flat departure and destination approval as separate explicit outcomes | Never carry records or auto-admit. Block unresolved owner exit. If target fails, disclose exact state |
| O09 | Rename / Change flat / Close | Reuse household validation, show affected people, commitments and payment cases | No silent ownership replacement or physical deletion. Re-preview on version change |
| O10 | Revoke sessions / Process deletion | Verify identity and case, revoke access or follow deletion workflow and provider reconciliation | Membership gate applies. Privacy requests follow separate policy. Show uncertain provider status |
| O11 | Ownership recovery / Operator recovery | Verify claim independently, capture approval and notification decision. Recover authorized owner or revoke and reenroll operator MFA | No automatic takeover. Never approve own recovery. Audit denied attempts |
| O12 | Payment dispute / Evidence / Record outcome | Investigate minimal case and record resolution communication | Never act as debtor or creditor, view unrelated payments, confirm or reverse for a party |
| O13 | Audit / Filter / Review action | Authorized reviewer inspects actor, scope, reason, timestamp, outcome and request reference | Log sensitive access to audit. No edit or delete control |

## Reference coverage

Use [screens](../../screens/) at 390×844 as visual baselines only. Review 01 welcome art, 02 setup, 03 tour, 04 Week, 05 Calendar, 06 Chores, 08 Together, 09 flat menu, 10 dark equivalents, 11 operator and 12 system states. Exclude 07 chat, dark chat, old credential and PIN dialogs, PWA installation and OCR affordances. Replace with native install continuation, Clerk challenges and explicit file picking. UX must supply missing mockups for personal cases, ownership acceptance, disabled access, archive preview, split validation, reversal, presence privacy, delivery suppression, recovery and support before the corresponding feature review.
