# Rota

> **Archived reference:** This React/Vite application and its Netlify build configuration have been moved out of the repository root. The Flutter Android/iOS app and web-only admin portal are the target product described in the root [PRD](../../PRD.md) and [TRD](../../TRD.md).

<img src="public/icon-192.png" width="72" alt="Rota logo"> <img src="public/wordmark.svg" height="56" alt="Rota">

A small mobile-first web app for our flat in Pinneberg (Dhaya, Khatri, Deepa):
weekly chores that rotate, one-off tasks, a calendar, and a simple name + PIN login.

## Run it

```bash
npm install
npm run dev
```

The app needs Supabase. Put the project URL and publishable (anon) key in `.env.local`
(see `.env.example`), and run [`supabase/schema.sql`](../../supabase/schema.sql) once in the Supabase SQL Editor.

## Accounts and apartments

- Accounts are a @username, a 4-digit PIN and an optional photo (Supabase Storage, `avatars` bucket).
  There is no real security by design.
- Whoever creates an apartment is its admin and gets a 6-character apartment ID.
- **Invite link** (`?join=ID`, from the House tab): opens the app and joins straight away.
- **Apartment ID**: someone types it in and the admin gets a join request to accept or decline.

## Admin portal

`/admin` (rota-task.netlify.app/admin) is a page for the platform admin (@dhaya). It shows everyone and
every flat, sign-ups and activity, push subscriptions and the errors the app reports, and lets you move
someone into a flat, rename a flat or change its ID, delete a flat, unlock or reset a PIN, log someone out
on every phone and delete an account.

Every read and change goes through `admin_*` functions in [`supabase/admin.sql`](../../supabase/admin.sql). They run on
the server and first check that the signed-in account is in the locked `platform_admins` table, so the
page itself grants nothing and no table rules were loosened. Run that file once in the SQL Editor. To add
another admin: `insert into platform_admins (user_id) select id from users where username = '…';`

## Error tracking

The app reports what breaks on people's phones to the admin portal's **Errors** tab: crashes, failed
promises, screens that fail to draw (those show a "Something went wrong" page with Try again instead of a
blank app) and database calls that fail with a server error or a bug-type error. Each report has who, which
flat, a short device name (like "iPhone · iOS 18.2 · Safari · installed"), the tab and the app version.
Reports with the same message are grouped with counts; mark a group resolved and it moves back to Open
(as "came back") if it happens again.

Run [`supabase/error-tracking.sql`](../../supabase/error-tracking.sql) once in the SQL Editor (after `admin.sql`).
The tables stay locked: phones can only add reports through `report_error()` (signed-in sessions only, 10 a
minute per phone, sizes capped, the same error once a minute) and only portal admins can read or resolve
them. Emails, tokens, keys and PINs are scrubbed on the phone and again on the server, query strings are
dropped, and the full browser string isn't kept. Nothing goes to a third-party service.

## Flat chat

Each flat has one group chat, the **Chat** tab in the bottom bar (its icon shows how many messages
came in since you last looked). Messages arrive live, and everyone else gets a
push notification (switch it off under **Flat chat** in the House tab's notification settings). Press and
hold (or right-click) any message, or tap the ⋯ next to the name and time under it, to react with an emoji or copy it; on your own messages you can also
edit or delete. Edits show an "edited" mark, and edits and reactions update live for everyone.

Run [`supabase/chat.sql`](../../supabase/chat.sql) once in the SQL Editor (after `lockdown.sql`) and redeploy the
`rota-push` function. The table's rules only let members of a flat read its messages, and you can only
post as yourself.

For reactions and edits, also run [`supabase/chat-actions.sql`](../../supabase/chat-actions.sql) once. Only a
message's author can edit or delete it, and only flatmates can react (each person removes only their own
reactions). Until it's run, the chat still works but reactions and edits show a "not switched on" notice.

For photos, run [`supabase/chat-photos.sql`](../../supabase/chat-photos.sql) once and redeploy `rota-push`. Tap the
photo button in the typing box to pick from the camera or gallery; the app shrinks each photo to about
200 KB (a JPEG, at most 1600 px, location data dropped) before uploading it to a private `chat-photos`
bucket. Only members of the flat can see its photos, tapping one opens it full-screen, and deleting the
message deletes the photo too. Videos aren't supported.

## Flat info board

The House tab has a **Flat info** card: the Wi‑Fi (password hidden until you tap it, with a copy button),
contacts like the landlord and Hausmeister with call and email buttons, and notes such as quiet hours.
Everyone in the flat can add, edit and delete entries, and only flat members can read them (the same
rules as shopping and money). Run [`supabase/info-board.sql`](../../supabase/info-board.sql) once in the SQL Editor
so the database accepts these entries.

## How the rotation works

- Each chore has its own order of people. The top person has the next turn,
  and it moves one step down the list each time the chore comes round.
- A chore comes round every week, every 2 weeks, on the first weekday of each month, or on a
  **custom** schedule: every N days (from a start day), every N weeks on a weekday, or every N months
  on a day of the month (or the last day). Every-few-days chores are ticked per day, the rest per week.
  The daily reminder in `rota-push` uses the same rule (`occurrences()` in src/lib/rotation.ts), so
  redeploy it after changing either.
- Untick someone on a chore to leave them out of it.
- Switch someone off in **Who's home** (they're *on a break*) and every chore rotates between the rest.
- When someone joins, they're added to every chore and the chores are spread so people get different ones each week.

## Home and Out

Tap your own name at the top of any tab to say you're **Home** or **Out**; a dot on everyone's photo
shows it. It's only for the flatmates' information: the rota never reads it. In **Who's home**, anyone
can switch on *Use my location*: they save their home spot once while in the flat, and each time Rota
opens the phone checks whether it's within 150 m and sets Home or Out. The spot stays on that phone and
only "home" or "out" is sent. A web app can't follow location in the background, so between opens the
status is whatever was last set. Run [`supabase/presence.sql`](../../supabase/presence.sql) once (after
`membership.sql`); everyone can only set their own status.

## Receipts and bills

Each expense can carry up to 5 receipt photos or PDF bills. **Scan a receipt or bill** in *Add an
expense* uploads it and reads the shop and the total to fill in the form; tap an expense in the list to
see its receipts or add more. Reading happens on the phone (Tesseract with the German model for photos,
pdf.js for PDFs), served from `/ocr` on Rota's own site (`scripts/copy-ocr.mjs` copies it from
node_modules before every build), so nothing goes to an outside service. Photos are shrunk to a JPEG
(at most 2200 px, location data dropped). Run [`supabase/receipts.sql`](../../supabase/receipts.sql) once:
it makes the private `receipts` bucket, which only the flat can read and add to, and where only the
uploader can delete a file.

## Deploying the reminder sender (rota-push)

GitHub deploys `supabase/functions/rota-push` for you
([workflow](../../.github/workflows/deploy-rota-push.yml)). When a change to that folder lands on `dev`, it goes
to the rota-dev test database; when it lands on `main`, it goes to production. You can also start it by hand
under **Actions > Deploy rota-push > Run workflow** (pick the branch). It keeps "Verify JWT" off, as before,
and doesn't touch the function's secrets. It needs one repository secret, `SUPABASE_ACCESS_TOKEN`
(a personal access token from supabase.com/dashboard/account/tokens).

## UI components

Every UI component comes from [21st.dev](https://21st.dev):
Bottom Nav Bar, Onboarding Welcome Screen, Onboarding Form,
Message Loading (used for every loading state), Cell-to-Card Calendar Expansion (Cue, cue175), Task Checkbox (Spectrum UI), Avatar Upload with round cropper (uploadcn), Segmented Control (balick), Alert with action (serafimcloud), KPI Stat Card (emiralbayrak038), Item List with Actions (bundui), Alert Dialog (shadcn), Chat (joyco) with its Input Group, Scroll Area 6 chat messages (with the shadcn Scroll Area), Image Preview (Spectrum UI) for chat photos, Verification Code (diarmuradi, as the PIN confirm for privileged actions), Feedback Dialog (Pasta UI, the delete-account feedback form), Radio cards (xevrion, picking who gets the flat), Status picker (xevrion, Home / Out), Schedule Picker (redrob-labs, the chore repeat picker), Attachment States (uiable, receipts on expenses), and the shadcn/ui button, input, label, card, checkbox, switch,
badge, avatar, select, drawer, textarea and separator from the 21st registry.

## Brand

"Rota" is British English for a duty roster. The logo is layered cards with a tick on amber
arcs; the source artwork is in branding/. Run `python scripts/make-icons.py` to rebuild every icon
from it (home screen, maskable, favicon, notification badge, in-app versions and the art on the
welcome screen). The wordmark is Caveat Bold turned into SVG paths (`node scripts/make-brand.mjs`).
The look is a light theme with pastel
gradient tiles (`.blob-lavender`, `.blob-pink`, `.blob-sun`, `.blob-mint` in src/index.css).

## Install on a phone (PWA)

Rota is a Progressive Web App. Once it's hosted on an https address:
- **iPhone:** open it in Safari, tap Share, then **Add to Home Screen**. It opens full screen like an app.
- **Android:** open it in Chrome and tap **Install app** (or menu, then Add to Home screen).

`public/manifest.webmanifest` holds the name, icons and colours; `public/sw.js` caches the app shell so it
opens without a connection (Supabase data is always fetched live). The service worker only runs in
production builds (`npm run build`, then `npm run preview` to try it locally).

## Dark mode

Rota follows the phone's light or dark setting, and House → **Appearance** can pin it to Light or Dark
(saved per phone). `public/theme.js` sets the theme before the first paint, so there's no white flash,
and also colours the phone's status bar to match. The dark palette lives under `.dark` in `src/index.css`.

## Welcome tour

The first time someone opens the flat on a phone, a three-screen tour explains the Week tab, how chores
take turns (swaps and Away), and the Chat, Shopping and Money tabs. It's the 21st Onboarding Dialog
(swipe or tap Next, Skip closes it) with little pictures drawn from Rota's own cards and the flat's real
names. It shows once per account on each phone (`rota:tour-seen:<user id>` in local storage). The install
and notification sheets wait until it's closed, and House → **Show the welcome tour again** replays it.

## Sounds and vibration

Ticking off a chore or task gives a short buzz, plus a soft two-note "ding" if you switch Sound on (it starts off). Ticking your last job of
the week gives a slightly bigger one, and crossing off shopping a light tick. House → **Sounds and
vibration** turns either off for that phone. Android uses the Vibration API. iPhone Safari has none, so
on iOS 18+ Rota taps a hidden switch-style checkbox, which makes the system tick (older iPhones just
skip it). The sound is made with Web Audio (no file to download); on iPhone it stays quiet in silent mode
and mixes with music instead of pausing it. See `src/lib/feedback.ts`.
