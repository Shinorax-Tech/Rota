# Rota

<img src="public/icon-192.png" width="72" alt="Rota logo"> <img src="public/wordmark.svg" height="56" alt="Rota">

A small mobile-first web app for our flat in Pinneberg (Dhaya, Khatri, Deepa):
weekly chores that rotate, one-off tasks, a calendar, and a simple name + PIN login.

## Run it

```bash
npm install
npm run dev
```

The app needs Supabase. Put the project URL and publishable (anon) key in `.env.local`
(see `.env.example`), and run [`supabase/schema.sql`](supabase/schema.sql) once in the Supabase SQL Editor.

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

Every read and change goes through `admin_*` functions in [`supabase/admin.sql`](supabase/admin.sql). They run on
the server and first check that the signed-in account is in the locked `platform_admins` table, so the
page itself grants nothing and no table rules were loosened. Run that file once in the SQL Editor. To add
another admin: `insert into platform_admins (user_id) select id from users where username = '…';`

## How the rotation works

- Each weekly chore has its own order of people. The top person has it this week,
  and it moves one step down the list every Monday.
- Untick someone on a chore to leave them out of it.
- Switch someone to **Away** on the House tab and every chore rotates between the people at home.
- When someone joins, they're added to every chore and the chores are spread so people get different ones each week.

## Home screen

- **Icon badge**: the home screen icon shows how many of your jobs are due today or late
  (iPhone with iOS 16.4+ once Rota is on the home screen with notifications on, Android, Windows, macOS).
  The app keeps it up to date, and the 8:00 reminder sets it too.
- **Shortcuts**: long-press the Rota icon on Android (or right-click it on Windows/macOS) to jump straight to
  This week, Calendar, Chores or Together. iPhone doesn't offer shortcuts for web apps.
- A real home screen widget needs the native app wrapper; browsers on Android and iPhone don't let web apps add one.

## UI components

Every UI component comes from [21st.dev](https://21st.dev):
Meniscus Liquid Bottom Navigation Bar (Code and Chill), Onboarding Welcome Screen, Onboarding Form,
Message Loading (used for every loading state), Cell-to-Card Calendar Expansion (Cue, cue175), Task Checkbox (Spectrum UI), Avatar Upload with round cropper (uploadcn), Segmented Control (balick), Alert with action (serafimcloud), KPI Stat Card (emiralbayrak038), Item List with Actions (bundui), Alert Dialog (shadcn), and the shadcn/ui button, input, label, card, checkbox, switch,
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
