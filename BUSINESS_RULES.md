# Rota business rules

Use these rules with the [PRD](./PRD.md), [permission matrix](./PERMISSIONS.md) and [acceptance tests](./ACCEPTANCE_CRITERIA.md). The [TRD](./TRD.md) defines persistence and concurrency. Examples use synthetic data.

## B1. Household lifecycle

- A user may belong to several flats. Restore the last valid selection on this device, open a sole membership automatically, otherwise offer a chooser and create/join. Keep pending requests and outstanding payments reachable even with no memberships.
- A link or six-character code starts an approval request. Allow one pending request per account and flat. Cancellation, approval and decline are competing terminal actions. Revoke individual links or rotate the code to invalidate its previous value. Cancel outstanding requests from a revoked credential. Blocked accounts cannot reapply until unblocked.
- Each active flat has exactly one owner, initially its creator. The owner may appoint multiple admins. Transfer requires acceptance by an active member. Keep the original owner in place until acceptance, then make them an ordinary member in the same operation. Cancel stale offers. Reject owner departure until transfer or closure, including when other admins exist. The last member must close the flat.
- Leaving, removal and support moves end the old membership. Never carry household data to another flat. Rejoining creates a new membership. Cancel outstanding swaps and handovers involving the departing member, stop household deliveries and clear presence. Leave completed work and historical attribution intact. Replan future duties and flag unfinished current or overdue duties and future one-offs as unassigned for explicit cover. Notify remaining members.
- Closing ends all memberships, invalidates invitations and requests, cancels future work and reminders, and stops household access. Keep outstanding personal payment access under B6. Apply the approved retention schedule.
- Route abuse, ownership disputes and unavailable-owner cases to platform support. Verify the claim, document evidence and reason, notify affected parties when safe and record the outcome. No automatic takeover after inactivity.

## B2. Schedule and assignment

Use the flat’s named time zone, confirmed at creation. Dates are local calendar dates. Weeks run Monday through Sunday. Apply zone changes prospectively at a week boundary without moving closed periods. Use the next valid instant for a missing reminder time and the earlier instant for a repeated one. Deliver once per occurrence, recipient, reminder and channel.

| Schedule | Generation from the first due date |
|---|---|
| Daily interval | Add N calendar days, N ≥ 1 |
| Weekly or fortnightly | Repeat on the chosen weekday every one or two weeks |
| Custom weeks | Repeat every N weeks on the chosen weekday, N ≥ 1 |
| Monthly or custom months | Advance by N months, N ≥ 1. Clamp the requested day to month end, then restore it in longer months. Last day always means month end. |

1. Start at the head of the ordered roster. For each due date, scan once from the next turn, skipping inactive, excluded and on-break members. Breaks are per flat with inclusive local start and end dates, optionally open-ended. Preserve roster position on return. Presence never affects eligibility.
2. Assign the first eligible member and move the next turn past that member exactly once per occurrence. If nobody qualifies, leave it unassigned, notify the flat once and retain the next turn. Completion, reopening, swaps and missed work never advance the rotation. Future projections have no side effects.
3. Keep a stable occurrence ID and original assignment. Lock the base assignment when the due day starts or a swap is accepted or work completed early, whichever comes first. An accepted swap overrides only the effective assignee. A later break does not silently remove a commitment. Offer cover or a swap. A departure follows B1.
4. Title edits preserve anchor and turn. Roster edits replan unlocked dates from the next surviving turn in the previous order, falling back to the new head. An explicit reorder starts from the chosen head. A cadence change requires a preview and a new first due date after existing locked commitments. Supersede affected unlocked future dates, cancel their requests and reminders, and preserve history. Archiving stops new work and cancels unlocked future dates. Show remaining commitments before confirmation.
5. One-offs have one local date and assignee, with no rotation. Their creator or a flat administrator can edit, reassign or cancel open work. Any member may claim unassigned work. Never erase a completed record through schedule edits.

## B3. Work and swaps

Any active member can mark an open job done, including early or overdue work. The signed-in member attests they did it. Store actor and time separately from the assignee. Credit the actor once and excuse a different assignee. Only the actor or a flat administrator can reopen, with history. Restore the effective assignment if still active, otherwise show unassigned. An unfinished job becomes overdue after its due day and remains visible until resolved.

Only the effective assignee can request a swap for an open recurring occurrence. Allow one pending request at a time to another eligible roster member. The requester may cancel and the recipient may decline or accept. Recheck eligibility, assignment, membership and occurrence version on acceptance. Close stale requests when work is completed, eligibility changes or the occurrence is superseded. A decline permits another request. Notify both parties of the outcome according to preferences.

## B4. Scores and credit

- Count each noncancelled job due in the selected week once, including unassigned work. The live house score is completed jobs divided by those jobs. Show “No jobs” for an empty denominator. Credit early completion to the due week.
- Freeze the prior week at Monday 00:00 in flat time. Reconstruct as of that boundary even if processing runs late. Later completions and reversals update job history with timestamps and leave closed totals and streaks unchanged.
- For each member, use their effective assignments at close. Exclude covered jobs. All remaining jobs finished earns a week, any unfinished obligation resets the streak. No obligations or a full week on break pauses it. Partial breaks skip affected turns. Helping earns activity credit without adding an obligation or a second completion.

## B5. Expenses

Require a positive total, one supported currency, one active payer and distinct active participants. The payer need not share. Store integer minor units. Use exact decimal percentages totalling 100 or fixed non-negative shares totalling the amount. Equal splits use equal weights. For equal and percentage splits, floor exact allocations then distribute remaining units by descending fractional remainder, breaking ties by ascending immutable participant ID. For 100 units split equally among A, B and C, store 34, 33 and 33.

Post a credit to the payer and debits to participants. Every currency sums to zero independently. Positive means owed money. Corrections replace the old effect with the new effect, voids remove it. Preserve prior versions, actor, reason and timestamp. Keep the original creator immutable. Authorize against the current version before changes. Keep existing former participants on historical records, never add a former member to new spending. Recompute balances and notify affected parties. Disputed entries can be reported for review.

## B6. Payments after purchases and departure

- Within each currency match largest debt to largest credit, tie by immutable ID, suggesting the smaller absolute amount until balanced. Use the current ledger version. A suggestion moves no money.
- The debtor reports an external payment against a current suggestion. Reserve that amount against duplicate suggestions while pending. The creditor confirms or rejects and the reporter can withdraw before confirmation. Only confirmation credits the debtor and debits the creditor. Record one transition per action. Rejection or withdrawal releases the reservation.
- Preserve pending reports with their original counterparties and amounts across edits or departure. Show changed balances before confirmation. Compute new suggestions using balances adjusted for pending reports separately from posted balances. Never silently cancel an actual payment. Reverse a confirmed payment only by a linked opposite entry agreed by both parties. A dispute goes to support. Never overwrite confirmed history.
- On departure or closure retain a stable ledger participant identity. Expose only the signed-in person's outstanding suggestions and pending reports, minimal counterparty label, amount, currency, case reference, state and permitted actions. No flat browsing, receipts, expense editing, unrelated balances or household feed. Recheck the current match on each new report. Remove resolved items. Route historical disputes through support.
- Rejoining must not duplicate debts. Link the same verified account to its retained participant identity. Account deletion remains available after memberships end regardless of balances. Revoke personal access, pseudonymize retained records under policy and route unresolved cases involving a deleted account to verified support. Never treat deletion as payment.

## B7. Presence and notifications

Presence is optional per flat. Hidden clears shared status immediately, suppresses all device updates until explicitly reenabled and appears the same as unset. Manual Home or Out overrides automation for 12 hours, On the way for one hour. Show last update until expiry, then unset. Automatic Home or Out expires after 12 hours without a fresh foreground reading. Use one designated device per flat for automation, invalidate the prior designation on replacement and ignore stale writes. Keep coordinates on device. Denied permission leaves manual controls available.

Store channel and category preferences per flat. Apply account-wide email suppression first. Check current eligibility, preferences and job state again before delivery. Never send household alerts after departure. Payment cases remain available through the personal view. Opening a link requires current authorization before selecting a flat or showing content.
