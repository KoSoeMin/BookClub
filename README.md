# Books & Friends

Books & Friends is a lightweight "reading together" app: each **reading session** is for exactly **one book** (title + author + ordered chapter list). Members can **join by link**, track **chapter-based progress** with a progress bar, and hold a **single flat discussion thread**. Reactions support **multiple emoji per user per message**.

This repository contains:
- The product/technical specification: `BOOKS_AND_FRIENDS_SPEC.md`
- Supabase database + security + realtime SQL: `supabase/`
- A web MVP: `web/` (implemented)
- A mobile app scaffold (planned parity): `mobile/`

## What's implemented (MVP / v1)

In scope (v1):
- Public sessions (any signed-in member with a session link can join)
- Chapter-based reading progress + progress bar
- Flat thread: messages ordered by `created_at` ascending
- Emoji reactions: `(message_id, user_id, emoji)` uniqueness enforced at the DB level
- Web app "Explore" page: fixed-size recent slice (no global search)
- Thread pagination: "load older messages" in the session view
- Realtime updates (optional, implemented in the web session page)

Out of scope for v1:
- Private sessions / invite mechanics (v2)
- Search across all books/sessions
- Notifications
- Mobile feature parity (mobile is scaffolded; web is the MVP)

## Repo layout

- `BOOKS_AND_FRIENDS_SPEC.md`: product goals + Supabase setup alignment
- `supabase/`: Postgres schema, RLS policies, triggers, realtime publication, seed script
- `web/`: React + Vite + TypeScript web app
- `mobile/`: Expo/React Native app scaffold mirroring the MVP data model

## Quickstart (Supabase + Web)

### 1) Create / configure Supabase

Run migrations in order (Supabase SQL Editor or CLI):
1. `supabase/migrations/20260329140000_initial_schema.sql`
2. `supabase/migrations/20260330120000_mvp_enhancements.sql`
3. `supabase/enable_realtime.sql` (adds realtime publication tables)

Optional (demo data):
- `supabase/seed_demo.sql`

Sanity check:
- `supabase/verify_setup.sql`

### 2) Configure web environment variables

Create `web/.env` from `web/.env.example`:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

### 3) Run the web app

```bash
cd web
npm install
npm run dev
```

## Supabase: data model, RLS, and realtime

The DB schema is defined in `supabase/migrations/`.

### Core tables (public schema)

1. `profiles`
   - `id` (FK to `auth.users`), `display_name`, `avatar_url`
   - RLS: authenticated users can select; users can insert/update their own profile row

2. `sessions`
   - `id`, `created_by`, `title`, `author`, `created_at`
   - v1 policy: authenticated users can select; authenticated users can insert only when `created_by = auth.uid()`

3. `session_chapters`
   - `session_id`, `position`, `label` (unique by `(session_id, position)`)
   - insert allowed only for the session creator (checked via `sessions.created_by = auth.uid()`)

4. `session_members`
   - membership join table `(session_id, user_id)` with `joined_at`
   - users can insert/delete themselves; a trigger auto-adds the session creator as a member

5. `reading_progress`
   - `(session_id, user_id)` PK, `chapters_completed`, `updated_at`
   - select/insert/update are restricted to members of that session
   - a trigger caps `chapters_completed` to the number of chapters for that session

6. `messages`
   - flat thread: `session_id`, `user_id`, `body`, `created_at`
   - RLS: members can select/insert; users can delete only their own messages

7. `message_reactions`
   - `message_id`, `user_id`, `emoji`, `created_at`
   - PK uniqueness `(message_id, user_id, emoji)` ensures one distinct emoji per user per message

### Triggers / functions

In `supabase/migrations/20260329140000_initial_schema.sql` + enhancements:
- `handle_new_user()` (auth.users insert trigger): auto-creates `profiles` on signup
- `add_session_creator_member()` (after insert on `sessions`): auto-inserts the creator into `session_members`
- `cap_reading_progress_chapters()` (before insert/update on `reading_progress`): clamps progress to `[0..chapter_count]`

### Realtime publication

Realtime tables are configured by `supabase/enable_realtime.sql`:
- `public.messages`
- `public.message_reactions`
- `public.reading_progress`

## Web app (React) source-code walkthrough

### Entry + routing

- `web/src/main.tsx`: bootstraps React and imports `./i18n`
- `web/src/App.tsx`: React Router routes
  - `/login` -> `LoginPage`
  - `/register` -> `RegisterPage`
  - `/` -> `HomePage` (protected)
  - `/explore` -> `ExplorePage` (protected)
  - `/sessions/new` -> `CreateSessionPage` (protected)
  - `/sessions/:id` -> `SessionPage`
  - `/settings` -> `SettingsPage` (protected)

Layout and route protection:
- `web/src/components/Layout.tsx`: top nav (including `LanguageSwitcher`) + outlet + sign out
- `web/src/components/ProtectedRoute.tsx`: blocks unauthenticated users, shows a loading state while auth loads
- `web/src/components/LanguageSwitcher.tsx`: switches `en`/`my` via `i18n.changeLanguage`

### Supabase client

- `web/src/lib/supabase.ts`
  - Creates a Supabase client using `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`

### Authentication + profile

- `web/src/context/AuthContext.tsx`
  - Tracks `user` + `session` via `supabase.auth.getSession()` and `supabase.auth.onAuthStateChange()`
  - Fetches `profiles` on sign-in / user changes (`profiles.id = user.id`)
  - Exposes:
    - `signIn`, `signUp`, `signOut`
    - `updateDisplayName` (updates `profiles.display_name`)
    - `updateAvatarUrl` (updates `profiles.avatar_url`)

### i18n (English + Burmese)

- `web/src/i18n.ts` configures `i18next` with:
  - `LanguageDetector` (localStorage + navigator)
  - resources from `web/src/locales/en.json` and `web/src/locales/my.json`

### Home / Explore

- `web/src/pages/HomePage.tsx`
  - Loads the current user's sessions by querying `session_members` filtered by `user_id`
  - Joins `sessions` to display `title`, `author`, and session metadata

- `web/src/pages/ExplorePage.tsx`
  - Loads a recent slice of public sessions:
    - `from('sessions').select(...).order('created_at', { ascending: false }).limit(PAGE_SIZE + 1)`
  - Displays "has more" info, but does not implement cursor-based "load more" yet.

### Create a session

- `web/src/pages/CreateSessionPage.tsx`
  - Inserts into `sessions`:
    - `title`, `author`, `created_by: user.id`
  - Inserts chapters into `session_chapters` with stable order:
    - `position: idx + 1`, `label` from the user's chapter inputs
  - Navigates to `/sessions/:id` once chapters are inserted successfully.

### Session page (thread, progress, reactions, realtime)

- `web/src/pages/SessionPage.tsx` is the core MVP UI.

High-level flow inside the component:
- Load session basics
  - `sessions` row (`select('*').eq('id', ...)`)
  - `session_chapters` ordered by `position`
- Load membership + progress
  - If the user is a `session_members` row, load `reading_progress`
  - Otherwise, hide progress + thread behind a "Join this read" card
- Load roster (readers list)
  - Fetch `session_members` + `profiles`
  - If the viewer is a member, also fetch `reading_progress` per reader to populate the roster progress bars
- Load messages (thread)
  - When member:
    - Fetch newest page from `messages` ordered by `created_at desc` (limit `MESSAGE_PAGE + 1`)
    - Reverse to chronological order for UI
    - Fetch reactions from `message_reactions` for the loaded message ids
    - Fetch/merge author display names from `profiles` for messages + reactors
  - Pagination:
    - "Load older messages" uses `.lt('created_at', oldest)` and merges/keeps ascending chronological order
- Realtime updates (optional but implemented)
  - The component subscribes to a Supabase channel `session-room:${id}` and listens for:
    - `messages` INSERT (append & merge profiles/reactions)
    - `message_reactions` changes (re-derive reactions for messages currently in state)
    - `reading_progress` changes (reload roster with progress)
- Join / Leave
  - Join: insert into `session_members`
  - Leave: delete from `session_members` + navigate back to `/`
- Update progress
  - Progress slider calls `setProgress(...)` immediately and then schedules a debounced DB upsert to `reading_progress`
  - The DB trigger clamps values to the allowed chapter range
- Message actions
  - Send: insert into `messages`
  - Delete: delete from `messages` only where `id = messageId` AND `user_id = user.id`
  - Reactions:
    - Toggle by inserting/deleting `(message_id, user_id, emoji)`
    - Re-fetch reactions for current in-memory messages and re-apply to UI

## Mobile app scaffold (planned parity)

The mobile app is located in `mobile/` and uses similar patterns:
- `mobile/src/lib/config.ts`: reads Expo environment variables and rejects placeholder config values
- `mobile/src/lib/supabase.ts`: creates a Supabase client with React Native session persistence (`AsyncStorage`)
- `mobile/src/context/AuthContext.tsx`: same auth + profile model as web
- `mobile/src/screens/*`: screens for auth, explore, create session, settings, and session
- `mobile/src/screens/SessionScreen.tsx`: largely mirrors the web `SessionPage` logic (progress + thread pagination + reactions + realtime subscription).

## Code navigation guide (quick pointers)

If you want to understand the MVP end-to-end:
- Start with `BOOKS_AND_FRIENDS_SPEC.md` for product intent.
- Then read `supabase/migrations/` for the DB model + RLS guarantees.
- In the web app, start at:
  - `web/src/lib/supabase.ts`
  - `web/src/context/AuthContext.tsx`
  - `web/src/pages/SessionPage.tsx` for the session/progress/thread/reactions flow.

## Future work (v2+)

The spec calls out v2 additions such as private sessions and host-only moderation, plus global search and notifications. The current code already sets some groundwork (one-session link model, member-based RLS assumptions, and realtime wiring) to support those later changes.

