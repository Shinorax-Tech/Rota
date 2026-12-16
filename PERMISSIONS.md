# Rota permissions

Apply the [business rules](./BUSINESS_RULES.md) to every action. The API denies unlisted actions. Check the signed-in identity, current membership in the target flat, resource scope, role, relationship and record state for every request. Roles never carry across flats. Admin means delegated flat administrator. Owner includes admin powers. A platform role grants no flat role.

## Household actions

| Action | Member | Admin | Owner |
|---|---|---|---|
| Read household data and authorized files, switch flat | Yes | Yes | Yes |
| Share an existing active invitation or code | Yes | Yes | Yes |
| Issue or revoke links, rotate code, review requests, block applicants | No | Yes | Yes |
| Edit name, photo, time zone | No | Yes | Yes |
| Remove an ordinary member | No | Yes | Yes |
| Appoint or demote admin | No | No | Yes |
| Remove another admin | No | No | Demote first |
| Offer ownership or close flat | No | No | Yes |
| Accept a transfer | Named recipient | Named recipient | No |
| Leave, even with outstanding money | Yes | Yes | Transfer first or close |
| Set own presence, break and notification preferences | Yes | Yes | Yes |
| Change another person's presence or preferences | No | No | No |
| Create, edit, reorder or archive recurring chores | Yes | Yes | Yes |
| Create a one-off or claim unassigned work | Yes | Yes | Yes |
| Edit, reassign or cancel an open one-off | Creator | Yes | Yes |
| Complete any open job as yourself | Yes | Yes | Yes |
| Reopen completed work | Completion actor | Yes | Yes |
| Request or cancel swap | Assignee who requests | Same | Same |
| Accept or decline swap | Recipient | Same | Same |
| Add, buy or clear purchased shopping items | Yes | Yes | Yes |
| Create, edit or delete shared information, reveal Wi-Fi | Yes | Yes | Yes |
| Add or remove own reactions, submit abuse report | Yes | Yes | Yes |
| Record an expense, attach or view receipts | Yes | Yes | Yes |
| Correct or void expense with history | Creator or current payer | Same | Same |
| Report or withdraw payment | Debtor | Same | Same |
| Confirm or reject payment | Creditor | Same | Same |
| Request or agree to reversal | Payment party | Same | Same |

All “Same” cells preserve the relationship restriction. No role can confirm its own payment report, fabricate a completion actor, silently rewrite history or perform both sides of a reversal. Use fresh authentication and explicit confirmation for removals, role changes, transfer, flat closure and account deletion.

## Outside an active flat

| Principal | Allowed | Boundary |
|---|---|---|
| Signed out | Clerk access, installation instructions, opaque invite continuation | No directory, household metadata or private previews |
| Signed in | Own profile, account settings, memberships, create or request a flat, support, privacy requests | No access by knowing an ID alone |
| Applicant | See and cancel own pending request, see outcome | Reviewers see only minimal applicant details |
| Former member, including after removal or closure | Own outstanding payment cases under B6, report or withdraw as debtor, confirm or reject as creditor, contact support | No other flat routes, general payment history, files, sockets, editing or admin privileges |
| No active memberships | Request account deletion even with an outstanding payment | Check again at deletion, stop pending joins and revoke personal case access on deletion |

## Platform operations

| Capability | Required boundary |
|---|---|
| View operational metrics, delivery status, errors, feedback and user or flat summaries | Authorized platform operator with MFA and scoped support permission. Audit sensitive reads |
| Investigate abuse, handle disputed payments or recover ownership | Verified case, minimum evidence, reason and audit trail. Keep household content, passwords and receipts out of routine support views |
| Move a member, change or close a flat, revoke sessions, process deletion | Explicit privilege, fresh authentication, impact preview, reason, confirmation and audit. Apply the same departure, ownership, approval and payment rules |
| Recover a locked-out operator | Independently verified recovery process with recorded approval, session revocation and MFA reenrollment |

Platform operators cannot impersonate payment parties. The support workflow records disputes and evidence without inventing confirmation. A reported item can be reviewed only within a scoped case. A browser route or visible button never grants authority.

Verify both permitted and denied paths using [acceptance criteria](./ACCEPTANCE_CRITERIA.md).
