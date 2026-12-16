# Rota launch acceptance criteria

These are test specifications. Record results separately with build, environment, fixture, expected and actual behavior, and evidence. Use synthetic accounts, controlled clocks and test providers. Run member flows on Android and iOS, operator flows in the browser and authorization tests directly against the API. Cross-check the [PRD](./PRD.md), [business rules](./BUSINESS_RULES.md), [permissions](./PERMISSIONS.md), [design](./design.md) and [TRD](./TRD.md).

Use a flat with owner A, delegated admin B and members C and D. C owns another flat. E is an applicant. Reset each scenario. For every permission row test an allowed principal, a denied or unrelated principal and stale or cross-flat IDs. Denied writes must leave state and outbound work unchanged.

## Accounts and membership · B1

| ID | Given and action | Expected result |
|---|---|---|
| H01 | E follows an invite before installation, installs and signs in or recovers access | Continue the invitation or allow manual code entry. No private preview. Submit one pending request even after retries |
| H02 | E cancels while B approves | Exactly one transition wins. Only successful approval creates membership. Decline shows an outcome without household access |
| H03 | B revokes a link, rotates a code or blocks E | Old credentials and associated pending requests cannot admit E. A blocked account cannot reapply |
| H04 | C switches flats while the prior response is delayed, then opens a notification | Display only authorized destination content. Ignore the delayed response. Preserve independent settings and roles |
| H05 | B attempts role changes, transfer, closure or removing A | Deny each. A can appoint several admins. B can manage settings and remove an ordinary member |
| H06 | A tries to leave during a pending transfer, then C accepts twice | Block departure until acceptance. Exactly one owner remains, C. A becomes a member and can leave |
| H07 | B removes D with pending work, a swap, a live socket and a balance | Revoke household access and deliveries, invalidate swap, replan future turns, expose unassigned open work and preserve personal payment actions |
| H08 | Last owner closes a flat with pending invitations and unpaid balances | End memberships, invalidate invitations and scheduled work, preserve outstanding cases only |
| H09 | C requests deletion while still in another flat, then retries after leaving as approval races | Identify every blocking membership. Never commit deletion alongside an active membership. Outstanding debt alone cannot block deletion |
| H10 | Clerk deletion arrives twice or out of order | Reconcile without recreating access, orphaning an active flat or erasing shared postings. Route unresolved ownership and payment cases to support |

## Work and calendar · B2–B4

| ID | Given and action | Expected result |
|---|---|---|
| W01 | A, B, C rotate weekly. A misses week one. B completes week two early and reopens it | A remains overdue. B retains week two. C has week three. No extra turns |
| W02 | B takes a break on their turn, then returns. Everyone later goes on break | Skip B without losing roster position. When nobody qualifies show unassigned, notify once and preserve the next turn |
| W03 | Schedule monthly from 31 January in leap and ordinary years | February lands on 29 or 28, March on 31. Explicit last-day schedules also end on 30 April |
| W04 | Generate every three days, fortnightly and every two months across a clock change | Preserve calendar intervals and weekday. Fire one reminder for a repeated time and use the next valid instant for a missing time |
| W05 | Change title, reorder, change cadence and archive after a swap and an early completion | Show preview. Preserve title-only anchor, locked work and past assignments. Cancel superseded reminders and avoid duplicate live dates |
| W06 | A requests cover from B. Acceptance races cancellation or completion | Commit only a valid transition for the current version. No stale override. Accepted cover affects one date. Decline allows a new recipient |
| W07 | C completes D's chore or one-off while B tries the same | One completion and actor. If C wins, credit C, excuse D and count once. Only C or a flat admin may reopen |
| W08 | Two of three jobs finish before Monday, the last after midnight | Freeze at 2/3. Show the late completion in history. Start the new week independently. Empty week shows No jobs |
| W09 | Compare full break, all work covered, missed obligation and all own work done | Streak respectively pauses, pauses, resets and increments |
| W10 | Add and reassign a one-off, then complete it from Calendar | Week grouping, counts, day markers, next open job, feed and progress agree across devices |
| W11 | Extend the horizon twice concurrently after a roster change | Produce one live record per chore and date. Projection, persisted assignments and reminders agree |

## Expenses and payments · B5–B6

| ID | Given and action | Expected result |
|---|---|---|
| M01 | A pays 100 minor units split equally among A, B, C in stable ID order | Shares 34, 33, 33. Balances +66, −33, −33. Reordering input changes nothing |
| M02 | Split 101 units 50/50 between B and C, then submit 99%, negative shares or mismatched fixed totals | Store 51 and 50 in ID order. Reject invalid submissions without partial records |
| M03 | Use two currencies with opposite balances, including a zero-decimal fixture | Produce separate suggestions with zero net per currency and no conversion |
| M04 | B reports paying A 33 twice with retries | One pending report, posted balances unchanged and no duplicate suggestion. Only A may confirm or reject. Withdrawal or rejection restores the suggestion |
| M05 | A confirms twice while B withdraws | Exactly one terminal outcome. Confirmation posts once, crediting B and debiting A by 33. Withdrawal posts nothing |
| M06 | Creator or current payer corrects or voids after confirmation | Retain visible versions, reason and original payment. Recalculate balances. Deny unrelated users including admins |
| M07 | Expense changes while a payment is pending, then both parties agree to reverse after confirmation | Show changed balances, preserve report terms and post one linked reversal only after both agree |
| M08 | Debtor leaves before reporting or creditor leaves before confirmation | Both can act on their own outstanding case. Former members cannot edit even their own expenses, see receipts, list other cases or join the room. Resolved cases disappear |
| M09 | A former member rejoins or deletes their account while owing money | Rejoin without duplicating balances. Deletion revokes case access and routes unresolved cases to support without posting payment |
| M10 | Upload five valid receipt images or PDFs, race a sixth and attempt an invalid file | Enforce count, size, type and access server-side. Clean up orphaned uploads. No automatic recognition |

## Shared features and delivery · B7

| ID | Given and action | Expected result |
|---|---|---|
| S01 | Add shopping from a suggestion, buy on another phone and clear purchased | Both see contributor and buyer. Open items remain |
| S02 | Edit shared notes, contacts and Wi-Fi, reveal and copy password | Changes synchronize. Password stays masked until reveal and is absent from logs and previews |
| S03 | React to a completion, remove reaction and reconnect | One canonical reaction state. No duplicate activity or delivery to opted-out members |
| S04 | Set manual Home or Out, then On the way, while another device sends automatic updates | Respect manual overrides. Expire after 12 hours or one hour respectively. Ignore old devices and stale writes |
| S05 | Hide presence, deny permission or move the app to background | Hidden status clears across devices. Manual mode works without location permission. No background checks or transmitted coordinates |
| S06 | Test opted-in foreground readings at 149 and 151 metres and let status expire | Home then Out, timestamp visible, unset after 12 hours. Assignment unaffected |
| S07 | Change email suppression, verification, category, membership or job state after enqueue | Recheck at send time. Suppress ineligible delivery. Other authorized channels remain independent |
| S08 | Replay tour, toggle appearance, sound and vibration, go offline and reconnect | Restore device choices. Show clear offline feedback, prevent writes and reload canonical state |

## Operations and release

| ID | Exercise | Pass condition |
|---|---|---|
| R01 | Crash between commit and publish, then after publish before acknowledgement | Sweep recovers pending targets. Duplicate processing creates no duplicate domain effects. Failed sends are visible and replayable |
| R02 | Cross-flat file IDs, revoked sockets, stale sessions and direct operator API requests | Denied access on every path. Personal case routes return only permitted fields |
| R03 | Report abuse, recover absent owner, test operator lockout and destructive support actions | Verify MFA, reason, evidence, fresh authentication where required, sensitive read and write audit, and no routine private content access |
| R04 | Send scrubbed errors, resolve a group and trigger it again | Group reopens. No credentials, personal payloads or query strings survive. A failed screen offers recovery |
| R05 | Run migration, restore, provider outage, dead-letter replay and capacity drills | Meet approved recovery and alert targets. Reconcile files and delivery state. At-limit operations succeed and excess requests fail safely |
| R06 | Exercise staged update, older supported build, maintenance, required update and release halt | Existing compatible clients continue safely. Recovery path is visible. Check signed links and both push platforms |
| R07 | Inspect all launch screens with large text, screen readers, reduced motion and keyboard navigation on admin | Four member tabs, accessible controls and recovery states. No legacy PIN login, chat or OCR interfaces |
| R08 | Before public registration review PRD §13 and TRD §17 | Record approved decisions, provider and privacy reviews, proof-of-concept results and release evidence. Open gates remain visible |
| R09 | With measurement approved, replay activity from one member, a second member and an automated job | Count the household once only after two distinct participants act. Verify seven-day activation and week-four retention against synthetic cohorts |
