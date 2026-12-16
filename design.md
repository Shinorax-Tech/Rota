# Rota — Design System & UI Specification

> Use the [PRD](./PRD.md), [business rules](./BUSINESS_RULES.md) and [permission matrix](./PERMISSIONS.md) for behavior. Follow the [TRD](./TRD.md) for Flutter and admin platform boundaries. The archived React styles and [captures](./screens/) illustrate visual details only. Translate CSS sizes to logical units with native safe areas and scalable text. Follow the launch states below when captures differ.

---

## 1. Design Philosophy & Aesthetic Direction

Rota is designed as a **warm, tactile, mobile-first household companion** that feels approachable rather than clinical or bureaucratic.

- **Light-first paper canvas with pastel focal moments:** Most list and form surfaces sit on clean white cards over a subtle off-white canvas (`muted/30`), while key summary tiles, chore cards, and callouts use signature **pastel gradient "blob" cards** (lavender, pink, sun amber, and mint).
- **High-contrast ink & friendly typography:** Deep purple-black ink (`#1c1626` / `#17111f`) anchors primary buttons, headlines, and text over pastel surfaces, paired with `Geist Variable` and a two-weight headline hierarchy (`font-extralight` lead line over `font-semibold` bold line).
- **Non-punitive feedback:** Progress and house scores use lavender → amber → mint rather than alarming red. Errors and destructive actions reserve red for genuine failures or irreversible operations.
- **Phone-native ergonomics:** Full-pill buttons, floating pill bottom navigation, swipeable bottom-sheet drawers (`rounded-t-[2rem]`), safe-area inset awareness, and subtle haptic/audio feedback on task completion.

### Brand Assets
- **App Icon (`Logo`):** Layered rounded cards with a crisp white checkmark on warm amber arcs (`/brand/rota-icon.webp` for rounded-square app contexts; `/brand/rota-round.webp` for circular header pills).
- **Wordmark (`Wordmark`):** Handwritten `Caveat Bold` SVG path (`legacy/vite-app/src/components/app/brand.tsx`) underlined by a rounded `#FFC94D` swoosh (`strokeWidth={7}`).
- **Onboarding Illustrations:** Custom SVG artwork in `legacy/vite-app/public/art-welcome.svg` (clipped with `ellipse(100% 60% at 50% 40%)` on the welcome screen) and `legacy/vite-app/public/art-banner.svg` (`h-36 sm:h-44` header banner on auth/flat-setup forms).

---

## 2. Color System

### 2.1 Semantic Theme Tokens (`legacy/vite-app/src/index.css`)

| Token | Light (`:root`, `.light`) | Dark (`.dark`) | Usage |
|---|---|---|---|
| `--background` | `oklch(1 0 0)` (`#ffffff`) | `#0d0a14` (near-black, purple tint) | Page / drawer base background |
| `--foreground` | `oklch(0.145 0 0)` | `#f4f1fa` | Primary text |
| `--card` | `oklch(1 0 0)` (`#ffffff`) | `#19131f` | Card surfaces |
| `--card-foreground` | `oklch(0.145 0 0)` | `#f4f1fa` | Text inside cards |
| `--popover` | `oklch(1 0 0)` (`#ffffff`) | `#1d1626` | Popovers, selects, menus |
| `--popover-foreground` | `oklch(0.145 0 0)` | `#f4f1fa` | Popover text |
| `--primary` | `#1c1626` (logo ink) | `#c4b5fd` (soft lavender) | Primary CTAs, active chips |
| `--primary-foreground` | `#ffffff` | `#150f1f` | Text/icons on `--primary` |
| `--secondary` | `#f3efff` | `#261d31` | Secondary badges, icon tiles, pills |
| `--secondary-foreground` | `#3b2a7a` | `#f4f1fa` | Text/icons on `--secondary` |
| `--muted` | `oklch(0.97 0 0)` | `#221a2c` | Subtle container fills (`bg-muted/30` shell backdrop) |
| `--muted-foreground` | `oklch(0.556 0 0)` | `#a69cb6` | Helper text, subtitles, timestamps |
| `--accent` | `#f3efff` | `#2a2136` | Hover/highlight fills |
| `--accent-foreground` | `oklch(0.205 0 0)` | `#f4f1fa` | Text on accent fills |
| `--destructive` | `oklch(0.577 0.245 27.325)` | `#fb7185` | Danger actions, error messages, locked badges |
| `--destructive-foreground` | `#ffffff` | `#150f1f` | Text on destructive buttons |
| `--border` | `oklch(0.922 0 0)` | `rgb(255 255 255 / 8%)` | Hairline card/list dividers & borders |
| `--input` | `oklch(0.922 0 0)` | `rgb(255 255 255 / 12%)` | Input & outline button borders |
| `--ring` | `#b79cff` (logo lavender) | `#c4b5fd` | Focus rings (`outline-ring/50`) |
| `--success` | `#13deb9` | `#6ee7b7` | Positive status accents |
| `--error` | `#ef4444` | `#fb7185` | Error state indicator |

### 2.2 Brand & Accent Tokens

| Token / Hex | Value | Usage |
|---|---|---|
| `--brand-amber` | `#ffc94d` | Active nav pill (Week, Chores, Together), FAB background, Add Expense CTA, Wordmark swoosh, swap pending indicator |
| `--brand-amber-deep` | `#f28c0f` | Filled streak flame, FAB drop shadow (`rgb(242 140 15 / 0.6)`), calendar amber dot, checkbox confetti |
| `--brand-lavender` | `#b79cff` | Active nav pill (Calendar), focus ring, active calendar day border, selected reaction pill border (`#efe9ff` fill) |
| Notification dot | `#f472b6` | Unread join-request badge dot on top-right `FlatMenuButton` |
| Ink surface | `#17111f` / `#1c1626` | Text inside `.blob` cards (always dark ink, even in dark mode), chore card arrow badge, progress bar fill |

### 2.3 Flatmate Avatar Palette (`legacy/vite-app/src/lib/supabase.ts`)
Assigned on account creation and used as solid circular fallback backgrounds (`font-semibold text-white`) and task-row color dots:
- `#7c5cff` (Violet)
- `#e08a00` (Amber)
- `#db2777` (Pink)
- `#2563eb` (Blue)
- `#0d9488` (Teal)
- `#65a30d` (Lime)
- Former flatmate fallback: `#a3a3a3`

### 2.4 Presence Status Encoding (`legacy/vite-app/src/components/ui/status-picker.tsx`)
Presence always pairs **shape + color** so status remains legible for color-vision deficiency:
- **Home (`home`):** Solid filled green circle (`oklch(0.7 0.16 150)`).
- **Out (`out`):** Hollow ring (`oklch(0.65 0 0)`, `strokeWidth="2.2"`).
- **On the way (`on_way`):** Amber half-filled ring (`oklch(0.78 0.15 75)`).
- **Unset (`null`):** Small dashed ring (`oklch(0.75 0 0)`, `strokeDasharray="2 1.6"`).

### 2.5 Theme Switching (`legacy/vite-app/public/theme.js`, `legacy/vite-app/src/lib/theme.ts`)
- Store light, dark or system mode on each device. Restore it before the first frame and follow OS changes in system mode.

---

## 3. Signature Pastel "Blob" Surfaces & Glass

### 3.1 `.blob` Surface Anatomy (`legacy/vite-app/src/index.css`)
Every `.blob` card is a clipped, isolated rounded container (`rounded-[1.75rem]` / `28px`, `color: #17111f`) with two blurred radial pseudo-elements behind the content (`z-index: -1`, `filter: blur(2px)`):
- `::before`: `width: 85%; aspect-ratio: 1; right: -30%; top: -35%; border-radius: 9999px;`
- `::after`: `width: 70%; aspect-ratio: 1; left: -25%; bottom: -45%; border-radius: 9999px;`

| Class | Base Gradient (`140deg`) | `::before` Radial | `::after` Radial | Used In |
|---|---|---|---|---|
| `.blob-lavender` | `#ddd2ff → #b7a2ff` | `#f0abfc → #8b5cf6 (70%)` | `#a5b4fc → transparent` | Week progress tile, Invite flatmates card, Chore card #1, Tour slide #1 |
| `.blob-pink` | `#ffd6ea → #f9a8d4` | `#fecdd3 → #ec4899 (75%)` | `#f0abfc → transparent` | Admin join-request banner on Week, Chore card #2 |
| `.blob-sun` | `#fff3c4 → #fcd34d` | `#fff7d6 → #f59e0b (75%)` | `#fdba74 → transparent` | Calendar "Next up" card, Money balance card (`PaymentSummaryCard`), Chore card #3, Tour slide #2 |
| `.blob-mint` | `#d5fbea → #8ee6c7` | `#ccfbf1 → #14b8a6 (75%)` | `#93c5fd → transparent` | Together Feed House Score card, Flat Info Wi-Fi tile, Chore card #4, Tour slide #3 |

**Dark mode treatment:** `.dark .blob { filter: saturate(0.9) brightness(0.92); }` — pastel tiles remain bright brand anchors with `#17111f` ink, slightly softened at night. Inner translucent chips use `bg-white/60` or `bg-white/70`.

### 3.2 Frosted Glass & Pearl Plate
- `.glass`: `rgb(255 255 255 / 0.85)` (`rgb(25 19 31 / 0.85)` in dark), `1px solid var(--border)`, `backdrop-filter: blur(14px)`.
- **Bottom Nav Plate:** Vertical pearl gradient `linear-gradient(180deg, #ffffff, #f1edf6)` with `ring-1 ring-white` in light mode; smoky plum `linear-gradient(180deg, #261d31, #1b1424)` with `ring-white/10` in dark mode.

---

## 4. Typography & Scale

- **Primary UI Font:** `'Geist Variable', sans-serif` (`@fontsource-variable/geist`), mapped to `--font-sans` and `--font-heading`, with `antialiased` rendering.
- **Monospace:** System monospace (`font-mono`) with `tracking-[0.2em]` / `tracking-widest` for 6-character Apartment IDs and Wi-Fi secrets.
- **Numeric Alignment:** `tabular-nums` on all currency values (`€15,67`), counts, progress fractions, KPI totals, and timestamps.

| Role | Classes / Size | Example |
|---|---|---|
| Screen `Headline` | `text-[2.1rem]` (`33.6px`), `leading-[1.1]`, `tracking-tight`; line 1 `font-extralight`, line 2 `font-semibold` | "3 things / **left for you**", "Living / **together**" |
| Onboarding / Error Title | `text-[1.75rem]` or `text-2xl font-bold tracking-tight` | "Create your account", "Something went wrong" |
| Hero Metric | `text-3xl` or `text-4xl font-semibold tracking-tight tabular-nums` | `22%`, `€15,67`, `100` |
| Card / Drawer Title | `text-lg font-semibold` (drawers) / `text-base font-semibold` (cards) | "Your tasks", "New task" |
| Body / Row Label | `text-sm` (`14px`) to `text-base` (`16px`) | Task title `text-base` |
| Secondary / Helper / Meta | `text-xs` (`12px`) or `text-[13px]`, `text-muted-foreground` | "Wed 16 Dec · Dhaya", `@dhaya` |
| Micro Pill / Group Header | `text-[11px] font-semibold` (`uppercase tracking-[.08em]` for menu groups) | `The flat this week`, `FLAT`, `YOU` |
| Touch Input Minimum | `@media (pointer: coarse)` forces `font-size: max(16px, 1em)` on `input, select, textarea` | Prevents iOS Safari auto-zoom on focus |

---

## 5. Layout, Spacing, Radii & Elevation

### 5.1 App Shell & Safe Areas (`legacy/vite-app/src/App.tsx`)
- **Outer Shell:** `h-svh supports-[height:100dvh]:h-dvh`, `overflow-hidden`, `bg-muted/30` (light) / dark background.
- **Content Column:** Centered `max-w-xl` (`576px`) container with `px-4` (`16px`) horizontal padding and `gap-5` (`20px`) vertical section spacing. Admin portal (`/admin`) expands up to `max-w-3xl` (`768px`) on wider viewports while staying single-column/2-col KPI grid on mobile.
- **Top safe area** — Use the greater of 24 logical pixels and the top inset.
- **Bottom Safe Area & Floating Nav Clearance:**
  - Standard scrolling tabs: `pb-[calc(9rem+env(safe-area-inset-bottom))]` so scrolling clears both the FAB and floating bottom nav.
- **Floating Action Button (FAB):** `size-14` (`56×56px`) circle, `bg-[#ffc94d] text-[#1c1626]`, positioned at `right-4 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+6.75rem)] z-20`.

### 5.2 Corner Radius Scale
- Base `--radius: 0.625rem` (`10px`)
- Inputs / icon tiles / inner controls: `rounded-xl` (`12px`) or `rounded-2xl` (`16px`)
- Primary cards, `.blob` tiles, onboarding cards, alert dialogs, error cards: `rounded-[1.75rem]` (`28px`) or `rounded-3xl` (`24px`)
- Bottom drawers (`DrawerContent`): `rounded-t-[2rem]` (`32px` top corners)
- Buttons, badges, segmented controls, bottom nav bar, progress bars, toast pills: `rounded-full` (`9999px`)

### 5.3 Shadows
- **Cards:** `shadow-sm` + `1px` border (`border` / `ring-1 ring-border`).
- **Top-right Flat Menu Pill:** `shadow-[0_2px_8px_-4px_rgba(40,24,60,.25)]`.
- **Floating Bottom Nav:** `shadow-[0_6px_14px_rgba(40,24,60,.18),0_18px_36px_-14px_rgba(40,24,60,.28),inset_0_-1px_0_rgba(40,24,60,.05)]` (deepened black shadow in dark mode).
- **Amber FAB:** `shadow-[0_10px_24px_-8px_rgb(242_140_15/0.6)]`.
- **Toast Pill:** `shadow-lg shadow-black/15`.
- **Expanded Calendar Card:** `0 30px 60px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.8)`.

---

## 6. Navigation & Persistent Chrome

### 6.1 `ScreenHeader` (`legacy/vite-app/src/components/app/screen-header.tsx`)
Show on Week, Calendar, Chores and Together.
- **Left** — Avatar, greeting and status with last update. Open Home, Out, On the way, Hide and automatic status controls. Explain expiry, foreground-only checks and device replacement. Hide and unset use the same neutral ring for others.
- **Right (`shrink-0`):** `FlatMenuButton` pill (`h-11`, `max-w-[11.5rem]`, `max-[370px]:max-w-[8.25rem]`) showing `FlatAvatar` (`size-9`), truncated flat name, and `ChevronDown`. Admins with pending join requests see a `size-3` `#f472b6` notification dot on the top-right corner, and tapping opens `FlatMenu` directly on `Join requests`.

### 6.2 `BottomNavBar` (`legacy/vite-app/src/components/ui/bottom-nav-bar.tsx`)
Floating centered pill (`h-[60px]`, `max-w-[460px]`, `p-2`, `gap-1`), anchored `bottom-[max(1rem,env(safe-area-inset-bottom))] z-30`.
- **Four tabs**
  1. **Week** (`ListChecks`, `#ffc94d`)
  2. **Calendar** (`CalendarDays`, `#b79cff`)
  3. **Chores** (`Repeat`, `#ffc94d`)
  4. **Together** (`Users`, `#ffc94d`)
- **Behavior:** Inactive tabs collapse their labels (`width: 0`) and share space equally (`flex-1`); the active tab expands to show `icon + 6px gap + 13px font-semibold label` inside a glossy gradient pill (`linear-gradient(168deg, ...)`).

### 6.3 `RotaToaster` (`legacy/vite-app/src/components/ui/toast1.tsx`)
Floating pill anchored above the bottom nav (`bottom: calc(6.5rem + env(safe-area-inset-bottom))`), dark ink background (`bg-[#1c1626] text-white`), `rounded-full`, up to 2 visible toasts, 5s duration, with a high-contrast white `Undo` pill button (`bg-white text-[#1c1626]`) for task/chore/shopping actions.

---

## 7. Core Component Specifications

- **Buttons (`button.tsx`):** Always `rounded-full` with `active:scale-[0.98]`. Standard sizes: `default` (`h-10`), `sm` (`h-9`), `lg` (`h-11`, forms/drawers often override to `h-12`), `xs` (`h-7`), `icon` (`40px`), `icon-sm` (`36px`), `icon-xs` (`28px`). Variants: `default`, `destructive`, `outline`, `secondary`, `ghost`, `link`.
- **Cards (`card.tsx`):** `rounded-[1.75rem] border bg-card shadow-sm`, `p-6` header/content (`pt-0` content), with `divide-y` inside task/member/expense lists.
- **Bottom Drawers (`drawer.tsx`):** Vaul bottom sheet (`max-h-[92svh]`, `rounded-t-[2rem]`, `bg-black/80` backdrop), top drag handle (`mt-4 h-2 w-[100px] rounded-full bg-muted`), centered `max-w-md` inner column, `DrawerHeader` + scrollable body + `DrawerFooter`.
- **Alert Dialogs (`alert-dialog.tsx`):** Centered `w-[calc(100%-2rem)] max-w-md rounded-3xl p-6`, `bg-black/50` backdrop, used for destructive confirmations (void expense, admin actions, flatmate management).
- **Segmented Control (`segmented-control.tsx`):** Full-pill container (`rounded-full border bg-muted/50 p-1`), `h-11` segments, spring-animated `bg-foreground` active pill (`text-background` label). Together tab uses a custom `bg-white` (`dark:bg-card`) variant with `#1c1626` (`#c4b5fd` dark) active pill.
- **Task Checkbox (`task-checkbox.tsx`):** `lg` (`24×24px` box, `rounded-md`, `text-base` label) on Week/Calendar rows. Checking animates a `POP_KEYFRAMES` scale bounce (`[1, 0.9, 1.05, 1]`), draws the SVG tick stroke (`M5 12.5L10 17.5L19 7.5`), animates a horizontal strikethrough across the label, and fires a 6-dot burst in `#f28c0f` and `#9b7bff`.
- **Sensitive actions** — Show the affected person or flat and consequences. Request fresh Clerk authentication when required. Preserve a safe cancel path.
- **Preferences Card (`preferences-card.tsx`):** Grouped settings rows (`rounded-[1.4rem] bg-card p-1 ring-1 ring-border`), each row `min-h-14` with a `size-9 rounded-xl` icon tile, title, truncated 1-line hint, optional badge, and `ChevronRight`. Tapping pushes the detail panel in from the right (`dx = 28`) with a `<ChevronLeft> Title` back bar.
- **House Score (`financial-score-cards.tsx`):** `.blob-mint` card with top-left title pill, top-right `#1c1626` strength pill (`Getting there` <50%, `Cosy` 50–79%, `Sparkling` ≥80%), animated 180° SVG half-circle gauge (lavender `<50%`, amber `50–79%`, mint `≥80%`), rolling digit counter, and helper description.
- **Streak Badge (`streak-badge.tsx`):** `w-28 rounded-[1.5rem] p-3` horizontal-scroll cards showing a `Flame` icon (`#ffc94d` fill / `#f28c0f` stroke when >0, muted zinc when 0) with overlapping `MemberAvatar` (`size-6`), count + `week(s)`, and member name.
- **Cue Calendar (`cue-cell-to-card-calendar-expansion.tsx`):** `rounded-[28px]` container (`#f2f2f7` light / `#19131f` dark), 7-column grid (`minmax(0, 48px)`, `gap: 6px`), square `rounded-[12px]` day cells (`#ffffff` / `#241c2e`), `1.5px solid #b79cff` ring on today, task-keyword icon in center, and `6px` status dot (`#f28c0f` amber if user has open task that day, `#9b7bff` lavender otherwise). Tapping runs a FLIP expansion onto a blurred backdrop (`blur(8px)`).
- **Loading & Error (`message-loading.tsx`, `error-3.tsx`):** Loading uses 3 sequential bouncing `r="2"` SVG dots (`FullPageLoading` centers it in `min-h-svh`). Fatal screen render errors render `ErrorBlock` (`CircleAlert` tile, `"Something went wrong"`, primary `"Try again"`, outline `"Start over"`).

---

## 8. Motion, Haptics & Audio

### 8.1 Motion Tokens (`motion-tokens.ts` & component transitions)
- **Durations:** `instant: 0.12s`, `fast: 0.16s`, `exit: 0.18s`, `standard: 0.24s`, `considered: 0.48s`.
- **Easings:** `enter: [0.16, 1, 0.3, 1]`, `exit: [0.7, 0, 0.84, 0]`, `standard: [0.22, 1, 0.36, 1]`, `inOut: [0.65, 0, 0.35, 1]`.
- **Springs:**
  - `BottomNavBar` mount: `{ stiffness: 300, damping: 26 }`; tab label expand: `{ stiffness: 350, damping: 32 }`.
  - `SegmentedControl` / `Together` pill: `{ bounce: 0.2, duration: 0.4 }` / `{ stiffness: 500, damping: 36 }`.
  - `TaskCheckbox`: `{ stiffness: 500, damping: 30 }`.
  - `PreferencesCard` panel slide: `0.35s` `[0.16, 1, 0.3, 1]`, `28px` X-offset.
- **Reduced Motion:** `useReducedMotion()` disables bursts, shakes, and slide translations when `prefers-reduced-motion: reduce` is enabled.

### 8.2 Haptics & Sound (`legacy/vite-app/src/lib/feedback.ts`)
- Both toggles live under **Flat menu → Sounds and vibration** (`haptics` defaults on, `sound` defaults off, stored per phone).
- Ticking off a chore/task gives a short buzz (and a richer pattern on the final job of the week); ticking shopping gives a light tick.
- Use native haptic feedback and a soft two-note sound where enabled. Respect device accessibility preferences.

---

## 9. Screen-by-Screen & State Matrix

All mobile reference captures live in [`screens/`](./screens/) at `390×844` (2× DPR):

| Area | Screens & Key States | Reference Captures |
|---|---|---|
| **Onboarding & Auth** | Clerk sign-up, verification, login and recovery. Keep the invite through authentication. Offer profile photo after verification. | Welcome illustration only |
| **Flat Setup** | Create with time zone, join via link or six-character code, pending with Cancel, declined, invalid or expired invitation, approved, and switcher | `02-flat-setup-*.png` |
| **Welcome Tour** | 3-slide `OnboardingDialog` carousel with live flatmate cards/avatars, dots, Skip, Next / `Let’s go` | `03-tour-slide-1-week.png` – `03-tour-slide-3-together.png` |
| **Week** | `ScreenHeader`, dynamic `Headline`, `SwapInbox` cards (`Alert02`), admin `.blob-pink` join-request banner, week pill switcher, `.blob-lavender` progress tile + overlapping presence avatars, `Your tasks` & `Housemates` cards, `SwapDrawer` (ask & pending), `AddTaskDrawer`, all-done & empty states, reminder permissions and overdue work | `04-week-*.png` |
| **Calendar** | `Cue` month grid with task icons & amber/lavender dots, FLIP expanded day card (populated & empty), `.blob-sun` "Next up for you" card, selected day task list, `AddTaskDrawer` | `05-calendar-*.png` |
| **Chores** | 2-column `.blob` grid (`lavender → pink → sun → mint` cycling) with weekday/frequency pills, current/next turn, member avatars & active count, dashed `+ New chore` card; `ChoreForm` drawer with `RepeatPicker` (Weekly / 2 weeks / Monthly / Custom N days/weeks/months) and reorderable rotation checklist | `06-chores-*.png` |
| **Together** | Feed with house score, streaks and reactions. Shopping with suggestions, buyer and clear purchased. Money with separate currency balances, expense history, receipt viewer and payment cases. | `08-together-*.png` |
| **Flat menu** | Flat switcher, join requests, invite management, shared info, presence and breaks, membership and roles, profile, channel preferences, appearance, feedback, transfer, leave, close and delete account | `09-flat-menu-*.png` |
| **Dark Mode** | All core tabs and Flat Menu under `.dark` (`#0d0a14` canvas, `#19131f` cards, `#c4b5fd` primary, softened `.blob` tiles) | `10-dark-*.png` |
| **Admin portal** | Browser MFA, metrics, people, flats, delivery and suppression, grouped errors, activity, feedback, support cases, audited actions and access denied | `11-admin-portal-*.png` |
| **System States** | `FullPageLoading` (`MessageLoading`) and `ErrorBoundary` (`ErrorBlock`) | `12-system-loading.png`, `12-system-error-boundary.png` |

---

## 10. Accessibility and native behavior

- **Hit targets:** Interactive controls use at least `40–44px` height (`h-10`–`h-12`, `size-10`/`size-11` icon buttons, `min-h-14` menu rows).
- Provide screen reader names for collapsed tabs, calendar markers, status, totals and payment actions. Keep focus inside dialogs and restore it on dismissal. Test large text, contrast, reduced motion and admin keyboard navigation.
- Respect safe areas, keyboard insets and native back gestures. Confirm unsaved edits before dismissing sheets.

## 11. Launch interaction states

- **Entry and switching** — Show the active flat name in the header pill. The switcher marks the current flat and offers create, join and pending requests. Clear old content before loading another flat. With no membership show setup and any personal outstanding payments. An unavailable deep link shows a safe return action. Offer store links and manual code entry when installation interrupts an invite.
- **Week and Calendar** — Distinguish overdue, unassigned, covered and completed with text and icon. Offer Claim, Swap or Mark done according to state. For another person's job ask “Did you do this job?” and explain credit. Show “Assigned to Sam · Completed by Jo” and eligible Undo. Keep late history separate from closed scores. Offer refresh when a swap or completion conflicts.
- **Chores** — Preview next dates and assignees, break dates, exclusions, month-end adjustments and remaining locked work before edits or archive. Explain unassigned turns. Show a one-off reassignment sheet after departure.
- **Money** — Require currency, payer, participants and equal, fixed or percentage mode. Show exact allocated amounts, remainder and validation before save. Attach up to five images or PDFs with upload progress, retry and removal before submission. Show correction history and require a reason plus balance preview before correcting or voiding.
- **Settle up** — Separate posted balances from pending reports. Label external payment clearly. Show Report paid, Withdraw, Confirm received, Reject, dispute help and joint reversal where allowed. Highlight balance changes since reporting. In the personal view show only B6 fields and actions, with an empty state when resolved.
- **Membership** — Label Owner, Admin and Member. Show invite revocation, block, report, removal, transfer offer and acceptance according to permissions. Preview departure effects and outstanding balances. Explain transfer or closure for owners. List every membership blocking deletion and provide privacy support.
- **Delivery and recovery** — Separate push and email by category and flat. Explain denied permission, unverified addresses and suppression. Provide loading, empty, offline, error, retry, access revoked, maintenance and required-update states. Disable writes offline. Never display stale private content after access changes.
- **Support** — Show case scope, reason, impact and reauthentication before sensitive actions. Keep private household content out of routine operator views. Verify with the [acceptance criteria](./ACCEPTANCE_CRITERIA.md).
