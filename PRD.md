# Rota — Product Requirements Document

> **Status** • Launch requirements for Android and iOS with web administration. Archived React/Supabase screens provide visual references only. Section 13 lists unresolved decisions.
>
> Use [business rules](./BUSINESS_RULES.md) for transitions and calculations, [permissions](./PERMISSIONS.md) for authority, [acceptance criteria](./ACCEPTANCE_CRITERIA.md) for verification, [design](./design.md) for UI and the [TRD](./TRD.md) for implementation.

## 1. Product summary

Rota is a mobile-first shared-home coordination app for public use by people living in the same flat or apartment. It gives housemates one place to see who is responsible for recurring chores and one-off jobs, plan upcoming work, coordinate swaps, track shared shopping and expenses, and keep useful household information together. Public availability does not make household data public: flats and their data are restricted to approved members, subject to scoped support and the personal payment exception in §6.8.

The member-facing app targets Android and iOS. A browser-based web experience is provided for platform administration only. Each flat is a private group: membership is established only after the owner or a delegated administrator approves a request.

### Product proposition

Make the practical work of living together visible and easier to coordinate, without requiring a heavyweight property-management system or a separate app for every household task.

## 2. Problem and opportunity

Shared households often coordinate chores, shopping, bills, schedules, and day-to-day questions across memory, informal messages, and disconnected tools. This can make responsibilities unclear, leave work unnoticed, and make it difficult to settle shared costs fairly.

Rota addresses that by combining:

- A transparent, rotating chore schedule and a weekly view of responsibilities.
- A calendar and one-off assigned tasks.
- Lightweight flatmate coordination through swaps, presence, and a shared activity feed.
- A shopping list, expense ledger, and settle-up suggestions.
- A household information board for details people repeatedly need.

## 3. Users and roles

### Primary users

- **Flatmate/member:** A person who shares household responsibilities, information, shopping, and expenses with the flat.
- **Flat administrator** — Manages invitations, admission, settings and ordinary members.
- **Owner** — The creator initially owns the flat. Each flat has exactly one owner with administrator powers and exclusive authority to appoint or demote admins, transfer ownership and close the flat.
- **Platform administrator:** The Rota operator, with access to the separately protected `/admin` portal for platform support and operations.

### User needs

- Quickly answer: “What do I need to do, and when?”
- Know whose turn it is and how the rota advances.
- Ask for help with a particular chore without silently changing the recurring schedule.
- See what is happening across the flat and coordinate in context.
- Record shared purchases and understand current balances without doing the arithmetic manually.
- Find household details such as Wi-Fi, contacts, and notes when needed.
- Join the correct household easily, while letting its administrator control admission.

## 4. Product goals

### Launch product goals

1. Make household duties and individual accountability clear.
2. Keep the chore rotation understandable and configurable by the household.
3. Reduce coordination friction by bringing related household workflows together.
4. Provide polished native experiences on Android and iOS.
5. Give flatmates shared, live updates and configurable reminders.
6. Protect household files and personal data with privacy-by-design and appropriate access controls.
7. Give the platform operator the tools to support accounts, flats, errors, and service health.

### Out of scope for launch

These are not launch capabilities:

- Property-management, landlord, tenancy, rent collection, or maintenance-ticket workflows.
- Payment processing or automatic transfers between flatmates.
- Background location tracking.
- Video messaging or video attachments in chat.
- A general-purpose public social network or discovery directory.
- A full offline data-sync mode.
- Flat chat and messaging.
- Receipt OCR or automatic receipt field recognition.

## 5. Product scope and navigation

The signed-in flat experience has four primary sections:

| Section | Purpose |
|---|---|
| **Week** | See the current or a selected week’s jobs, personal workload, flat progress, pending swap requests, and join-request prompt for administrators. |
| **Calendar** | Browse scheduled chores and one-off tasks by month and day; see the next unfinished job assigned to the current user. |
| **Chores** | Create, edit, schedule, order, include, and delete recurring chores. |
| **Together** | Access the shared activity feed, shopping list, and expense/balance tools. |

Show one flat at a time. The flat menu includes switching, create/join, household controls, shared information, profile, preferences and account actions. Provide a personal outstanding payments entry even without an active flat. Reserve browser access for platform administration. Exclude chat and OCR from launch.

## 6. Functional requirements

### 6.1 Account creation and sign-in

- A person can create an account and sign in through Clerk, including its supported account recovery and verification flows. Rota does not use the legacy username-and-four-digit-PIN login.
- A person can maintain a profile with an optional profile photo. Public profile lookup must not disclose private account or household information.
- A signed-in person can create or join additional flats. Restore the last valid selection per device. Separate each flat’s data, breaks, presence and notification settings. Recheck access when following links.
- A person can log out and manage supported account details through Clerk and Rota.
- Before deleting an account, show every active membership and how to leave. Owners must transfer ownership or close their flat first, even with delegated admins. Outstanding payments alone never block deletion.
- After all memberships end, the user can request account deletion. Handle any legally required erasure request and any lawful retention of shared records under the privacy and retention policy; do not silently discard shared financial or household records.

### 6.2 Flat creation, invitation, and membership

- Create a named flat, confirm its time zone and receive a six-character flat ID. The creator becomes owner.
- Flatmates can join using an invite link or by entering the flat ID.
- Joining requires administrator approval; invite-link use submits a join request rather than bypassing approval.
- The requester can see that the request is pending and cancel it. The administrator can approve or decline requests.
- Members can view flatmates and their current presence status.
- Administrators manage flat settings, photos, invitations, code rotation, applicant blocking and removal of ordinary members. Owners can appoint several admins and offer ownership to another member who must accept.
- Members can leave with a balance. Apply B1 to departure, removal, closure and unavailable-owner recovery. Provide abuse reporting and support for ownership disputes.

### 6.3 Recurring chores and rotation

- A flatmate can create or edit a chore with a title, due day/schedule, and an ordered rotation of eligible members.
- A chore supports weekly, fortnightly, monthly, and custom recurrence. Custom recurrence supports every N days, every N weeks on a weekday, or every N months on a chosen day or the month’s last day.
- Advance once per scheduled occurrence even if unfinished. Keep overdue work visible. Preserve original assignments separately from swaps and actual completion credit.
- A member can be excluded from a particular chore without removing them from the flat.
- A member marked “on a break” is skipped across chore rotations. Home/Out presence does not affect the rota.
- Follow B2 for anchors, month ends, breaks, empty rotations and prospective edits. Preview changes and preserve historical work. Deleting a recurring chore archives it.
- Show current and upcoming assignments. Any active member can complete work as themselves. Credit the person doing it and excuse a different assignee. Show who completed it and when. Reopening follows B3.

### 6.4 Weekly and calendar planning

- The Week view shows all work due in a selected week, grouped into the current user’s work and other housemates’ work.
- It shows flat completion progress and per-group completion counts.
- Users can move between weeks and return to the current week.
- Users can add a one-off task with a title, date, and assigned flatmate.
- Apply the same completion and credit rules to one-offs. Support editing, reassignment and cancellation of open tasks.
- The Calendar view shows chore occurrences and one-off tasks in a month, supports day selection, and lists the selected day’s work.
- The Calendar view highlights whether there are open jobs and whether the current user has work due that day, and surfaces the next upcoming unfinished job for the current user.

### 6.5 Chore swaps

- A member can ask another eligible flatmate to take a particular chore occurrence.
- The recipient can accept or decline; the requester can cancel a pending request.
- An accepted swap changes the assignee for that occurrence only. The recurring rotation continues normally afterward.
- The requester can see a declined response and ask someone else.
- Swap requests and responses are reflected in the app’s notifications where enabled.

### 6.6 Flat activity and reactions

- The Together feed shows household activity, a weekly house score, and individual completion streaks.
- Show completed jobs as a share of all jobs due that week. Freeze weekly totals each Monday at midnight in flat time. Late completions remain visible in history.
- Streaks count consecutive qualifying weeks. Pause on full breaks or no obligations. Apply B4 to cover, early work and late changes.
- Flatmates can react to supported feed events with the available emoji reactions.

### 6.7 Shopping list

- Any flatmate can add a shopping item, including from suggested common-item chips.
- Members can mark an item as bought and see who added or completed it.
- Members can remove completed items from the list.
- The list is shared with the flat and updates live.

### 6.8 Expenses, receipts, and settling up

- A member can record an expense with a description, amount, currency, payer, and one or more flatmates who share it.
- The member can choose an equal split or customize each participant’s share. Fixed-amount shares must be non-negative and sum exactly to the expense total. Percentage shares must be non-negative and sum to 100%; convert them to currency minor units using a documented, deterministic rounding rule so the allocated total exactly matches the expense.
- Currency is selectable per expense from the supported ISO 4217 currency list. Calculate balances and settlement suggestions separately per currency; do not apply implicit exchange rates or combine balances across currencies.
- The app calculates each member’s net balance and proposes a set of payments that would settle the group’s balances.
- A debtor reports payment and the creditor confirms or rejects it. Only confirmation changes posted balances. Support withdrawal, disputes and jointly agreed reversals under B6. All transfers happen outside Rota.
- Recent expenses can show supporting receipt files. A receipt can be an image or PDF; a maximum of five files can be attached to an expense.
- Receipt OCR is not available at launch. Members may attach supported receipt image/PDF files without automatic recognition.
- Active members can attach receipts. Only the active creator or current payer can correct or void an expense. Show version history, reason and recalculated balances. Preserve confirmed payments.
- After leaving, removal or closure, retain only a private view of the person's outstanding payment cases with role-specific report, withdrawal, confirmation and rejection actions. Exclude household details and receipts. Keep history for remaining members. Apply B5–B6 to rounding, reconciliation and deletion.

### 6.9 Flat information board

- Flatmates can create, edit, and delete shared information entries.
- Supported entry types are Wi-Fi details, contacts (including phone/email), and notes such as house rules.
- Wi-Fi passwords are hidden until explicitly revealed and can be copied.
- Entries are shared with flat members and are not intended as a secure secret vault.

### 6.10 Flat chat (deferred)

Flat chat is explicitly excluded from launch: do not ship messaging, chat storage, chat notifications, or chat navigation. A later release requires an approved product and security review, including abuse reporting and moderation requirements.

### 6.11 Presence

- A member can manually set their status to Home, Out, or On the way. Flatmates can see each other’s current status.
- A member may opt in to device location to set Home/Out based on a saved home location and a 150-metre radius.
- The location anchor remains on the device; the app sends only the resulting status.
- Location checks happen when the app opens or is active; the mobile app does not track location in the background.
- Anyone can hide presence. Show the last update. Manual Home/Out expires after 12 hours and On the way after one hour. Follow B7 for device conflicts and automatic status. Presence never changes assignments.

### 6.12 Notifications and device preferences

- Members can configure push and email notifications independently and choose which launch event categories to receive, including chores, swaps, join requests, reactions, shopping, money, member changes, and completion. Chat notifications are not part of launch.
- Push and email notifications are optional; the app remains usable when delivery is unavailable or disabled. Email notifications go only to a verified address and respect the member’s channel/category preferences and applicable consent/opt-out requirements.
- Push delivery uses Firebase Cloud Messaging for Android and iOS; iOS delivery requires the app’s APNs configuration in Firebase. Rota event-notification emails use Resend. Clerk continues to own identity verification and account-recovery email unless a supported custom email integration is configured.
- Each device can select system/light/dark appearance and independently control sound and haptic feedback.

### 6.13 Welcome and error handling

- A first-time flat experience presents a brief, dismissible tour of the main workflows; the tour can be replayed from the flat menu.
- The app reports selected client errors to the platform’s own error-tracking system, with user, flat, screen, app version, and a shortened device description.
- Error messages are scrubbed of sensitive values such as emails, tokens, keys, and personal data before storage; query strings and full browser strings are not retained.
- A screen-level failure should show a recoverable error state rather than leaving a blank app.
- Platform administrators can inspect and resolve grouped error reports, and a recurring resolved error returns to the open state.

### 6.14 Platform administration

The `/admin` portal is for authorized platform administrators, not flat administrators. It provides operational visibility and controls for:

- Platform users and flats.
- Sign-up/growth and activity metrics.
- Push subscriptions, email delivery/suppression, and reminder status.
- Reported application errors.
- Feedback.
- Account and flat support operations such as moving a user, renaming/changing/deleting a flat, revoking sessions, and handling account deletion requests.

Use server-authorized admin API operations with mandatory MFA, audited sensitive reads, fresh authentication and reasons for high-impact changes. Provide scoped case handling for abuse, account recovery and disputes. Apply the permission matrix.

## 7. Core workflows

### New household

1. A user creates an account.
2. The user names the flat and confirms its time zone.
3. The administrator shares the flat ID or invite link.
4. Invited users create/log into accounts and submit join requests.
5. The administrator approves membership.
6. Flatmates configure recurring chores and start using the Week, Calendar, Chores, and Together sections.

### Weekly chore completion

1. A member opens Week and sees assigned work and group progress.
2. The member completes a chore occurrence, or requests a one-time swap.
3. Completion updates shared progress and credits the actor. The next scheduled turn is independent of completion.
4. Enabled push notifications can inform relevant flatmates about supported events.

### Shared purchase and settlement

1. A member records who paid, the amount, and who shares the expense.
2. Optionally, the member attaches a receipt.
3. Rota updates balances and the suggested settle-up plan.
4. The debtor pays externally and reports it. The creditor confirms receipt before posted balances change.

## 8. Data, privacy, and security boundaries

- Require current server authorization for every resource. Personal payment access after departure is limited to B6. Account-specific views and support operations follow the permission matrix.
- Use privacy-by-design and data minimization, and design for applicable EU/EEA data-protection requirements, including GDPR and ePrivacy rules where applicable. Publish clear privacy information, provide applicable data-subject request workflows, document subprocessors and international transfers, and obtain qualified legal review before public launch. This document is not a claim of legal compliance.
- Select EU/EEA processing and storage regions where supported. Document any necessary processing outside the EU/EEA and the safeguards relied upon before launch.
- Profile visibility and discoverability must be limited to information necessary for joining a flat; avatars and household data must not be public by default.
- Expense receipts and flat files use private storage and flat-scoped access controls.
- Receipt image processing must not upload data to OCR services; OCR is not included at launch.
- Automatic presence shares only a coarse Home/Out state; the saved location is device-local and is not a continuous background location feed.
- Error reporting is intentionally minimized and scrubbed on both client and server. Administrative access is restricted to platform administrators.
- Users should understand that shared flat information (including Wi-Fi details and expense records) is visible to other flat members.
- The account deletion membership gate must not remove legally required data-subject rights. Provide a clear path to leave/close households and a separate process for legally required erasure requests; document any justified retention of shared records.

## 9. UX and platform requirements

- Native Android and iOS layouts with touch-friendly controls and safe-area handling.
- Four-section navigation remains accessible while using the flat experience.
- The app should load its shell quickly and lazy-load individual sections.
- Light, dark, and system theme options; reduced reliance on color alone for meaning.
- Forms should validate required values and provide visible feedback for failures and destructive actions.
- Live/shared changes should be reflected without requiring manual refresh where realtime is implemented.
- Shared data and mutations require connectivity; offline mutation/synchronization is not a launch requirement.
- The only web client is the platform-admin portal; member-facing household workflows are not offered on web.

## 10. Technical and operational assumptions

- The current implementation is React/TypeScript/Vite with Supabase; it is a reference only and is not the target architecture.
- The replacement member app is Flutter for Android and iOS. The target backend and hosting are described in the TRD.
- A browser-based platform-admin portal is required; the member app is not a web/PWA product.
- There are no existing production users to migrate. Start with new Clerk identities and an empty production application database; do not import development/test accounts or data.

## 11. Success measures

The primary metric is weekly active households. Count each flat once per local Monday–Sunday week when at least two distinct active members perform a successful household action, such as creating or completing work, responding to a swap, updating shopping or recording an expense. Exclude passive views, automated events and support actions. Approve instrumentation before collection.

- **Activation** — Track the share of new flats adding a second member within seven days and median time to first completed job. Include the share with no completion by day seven.
- **Household adoption:** Number of active flats and active flatmates per flat over a week.
- **Chore reliability:** Share of due chore/task occurrences completed by their due period.
- **Coordination efficiency:** Swap requests answered and time to answer.
- **Shared-tool use:** Weekly active use of shopping, money, and flat information.
- **Four-week retention** — Of households first active in a given week, measure the share active again four weeks later.
- **Trust/reliability:** Error rate, unresolved error age, notification delivery health, and failed task mutations.
- **Financial accuracy:** User-reported corrections or disputes in expense splits and settlements.

Set targets and approve privacy-minimized measurement before rollout.

## 12. Dependencies and known limitations

- The current implementation requires Supabase, but the replacement architecture is defined in the TRD.
- Push notifications depend on platform support, user permission, subscription state, and configured Firebase/APNs delivery. Email notifications depend on a verified address, user preferences, Resend configuration, and applicable consent/opt-out rules.
- Background operation is not guaranteed, and location presence is not continuously monitored.
- Expense shares and currency are configurable per expense. Rota records settlements but does not initiate or verify external payments.
- Chores are household-defined; no preset library or automated optimization of equitable workload is specified.
- Launch language/localization coverage and the exact supported currency list must be specified before release.
- Retention periods, age eligibility, EU/EEA data-region selection, and product KPI targets require explicit launch decisions and legal/operational review.

## 13. Open product questions

These launch decisions remain open:

1. What minimum age and eligibility rules apply to public sign-up, and which countries/markets are supported at launch?
2. Which sign-in identifiers and verification factors should Clerk require (for example email, phone, passkeys, or MFA)?
3. Which currencies and interface languages are supported at launch? Currency conversion is not assumed.
4. What retention periods apply to closed households, shared expense history, receipts, operational logs, and backups, including any statutory retention?
5. Which product analytics, if any, are acceptable given the privacy posture?
6. Which EU/EEA regions and subprocessors are acceptable, and what international-transfer safeguards are required?
7. Which operating limits, abuse escalation process and support recovery procedures should be approved for launch?
8. What service-level targets apply to realtime updates, reminders, backups, and support response?

## 14. Delivery sequence

Start with the technical proof of concept and household admission. Build scheduling and swaps next, then shared tools, money, presence and delivery. Add permissions, support controls and tests alongside each feature. Verify privacy workflows, mobile release readiness and the launch acceptance suite before public registration. These milestones preserve the full launch scope.
