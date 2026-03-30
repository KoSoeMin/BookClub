# Books & Friends — Product & Technical Specification

**Version:** 1.0 (MVP scope)  
**Last updated:** 2026-03-30  
**Backend:** Supabase  
**Products:** Web app (implemented), Mobile app (planned)  

---

## 1. Overview

### 1.1 Name

**Books & Friends**

### 1.2 Description

Anyone can register as a member. A member can create a **reading session** for **one book** by submitting **title**, **author**, and an ordered list of **chapters**. Other members can **join** the session, update their **reading progress** (measured in **chapters**, not pages), and follow a **single, flat discussion thread** for that session. Members can **react** to others’ posts with **multiple emoji** per user per message.

### 1.3 MVP boundaries (explicit)

| In scope (v1) | Out of scope (v1) |
|---------------|-------------------|
| **Public sessions only** (any member can join with a link; see §4) | **Private sessions** (moved to **v2** — see §9) |
| Chapter-based progress with a **progress bar** | Notifications (push, email, in-app digest) |
| Flat thread, multiple emoji reactions | **Search** (query by title/author across sessions) |
| Web app against Supabase (explore list, profile/avatars, thread pagination, delete own messages) | Mobile app; nested replies or multiple threads; extra **host-only** permissions (see §4) |

---

## 2. Goals

1. **Low friction:** Quick signup; minimal fields to start a session.
2. **One book per session:** Each session represents exactly one logical book (title + author + chapter list defined by the creator).
3. **Shared progress:** Progress is **visually clear** (progress bar) and **aligned to chapters**, not page numbers.
4. **Single conversation:** One chronological, **flat** message list per session.
5. **Lightweight engagement:** Reactions support multiple emoji from the same member on the same message.

---

## 3. Personas

| Persona | Primary actions |
|---------|-----------------|
| **Visitor** | Sign up, sign in. |
| **Member** | Create sessions, join sessions, set progress, post and react in the thread. |
| **Session creator (host)** | Defines book metadata and chapters at creation time—see §4 for v1 permission rules. |

---

## 4. Sessions and permissions (v1)

### 4.1 One book per session

- Each `session` is tied to **exactly one** book: `title`, `author`, and a non-empty ordered list of **chapters**.
- There is no multi-book club or rotating picks within the same session in v1.

### 4.2 Visibility (v1): public only

- **v1:** Every session is **public**: any **authenticated** member who has the **session link** (or session id) can **join** and participate. There is no hidden or invite-only session in the initial version.
- **v1 has no global search**; sharing is by **direct link**, **“sessions I’m in”**, **create flow**, and a **simple “Explore” list** of recent sessions (no search)—see web app and §12.
- **v2:** **Private sessions** (creator chooses private; join/access rules, e.g. link-only or invites) will be added in the **next version** so v1 stays minimal.

### 4.3 Host permissions in v1 (“no extra permissions”)

For simplicity in the **first version**:

- There is **no** separate host role with elevated powers (no host-only delete of others’ messages, no kicking members, no host-only thread locks).
- All **members** of a session have the same rights for: posting, reacting, updating their own progress, and (unless you later restrict) editing/deleting **their own** messages only—recommended default for v1.
- The **creator** is still stored for analytics and future features. **Session visibility** (private option, editing visibility) is deferred to **v2** (§4.2).

*Implementation note:* If the product still needs “who created this,” keep `created_by` on `sessions` without exposing host-only UI actions.

---

## 5. Functional requirements

### 5.1 Authentication & profile

- Registration and login via Supabase Auth (exact providers: implementation detail).
- Member **profile** at minimum: `display_name`, optional `avatar_url` (Supabase Storage).

### 5.2 Reading sessions

- **Create session:** `title`, `author`, ordered `chapters` (each chapter has a display label and stable order). No visibility field in v1—all sessions are public (see §4.2).
- **Join session:** Authenticated user becomes a **member** of that session (v1: any member with the link may join).
- **Leave session:** Optional in v1; if supported, remove membership and hide session from “my sessions.”
- **View session:** Show book info, chapter list, member list (or count), aggregate or per-user progress as specified in §5.3.

### 5.3 Progress (chapter-based, progress bar)

- Progress is **not** tracked in pages.
- Recommended model: store **highest completed chapter index** (integer in `[0, N]` where `N` = number of chapters) or **“current chapter”**—pick one and keep UI wording consistent.
- **UI:** Primary control is a **progress bar** (and optional chapter count text, e.g. “3 / 12 chapters”).
- Server validates that progress never exceeds the session’s chapter count.

### 5.4 Discussion (flat thread)

- **One thread per session:** messages ordered by `created_at` ascending.
- **Flat structure:** no parent/child posts; no threading UI.
- **Create message** as authenticated member of the session.
- **Edit / delete (optional v1):** restrict to author only; if omitted, delete/edit can be deferred—spec recommends **delete own message** for basic safety.

### 5.5 Reactions

- A member may add **multiple distinct emoji** reactions to the same message (e.g. 👍 and ❤️ on one post).
- Recommended uniqueness constraint: `(message_id, user_id, emoji)` so one user cannot duplicate the same emoji on the same message, but can add many different emoji.
- UI shows reaction counts and, on interaction, **who reacted** (at least for small groups; truncate for large groups).

### 5.6 Discovery & navigation (v1)

- **No search** in v1 (no global query by title/author across all sessions).
- **No notifications** in v1.
- Members see **sessions they belong to** and can open **Explore** for a **fixed-size recent list** of sessions (no search).

---

## 6. Non-functional requirements

- **Security:** Row Level Security (RLS) on all tables; members read/write only within sessions they belong to; v1 sessions are joinable by any authenticated user with a valid session reference—RLS should still restrict message/progress reads to **members** after join (implementation detail: pre-join “preview” can be omitted in v1). Any **browse listing** (if added) exposes only non-sensitive fields.
- **Realtime (optional):** Supabase Realtime on `messages` / `message_reactions` / `reading_progress` for live updates; acceptable to ship v1 with periodic refresh if needed.
- **Performance:** Paginate messages (cursor-based) for long threads.

---

## 7. Data model (conceptual)

Tables (illustrative names):

| Table | Purpose |
|-------|---------|
| `profiles` | `user_id`, `display_name`, `avatar_url`, timestamps |
| `sessions` | `id`, `created_by`, `title`, `author`, `created_at`, optional `archived_at` — add `visibility` (or equivalent) in **v2** for private sessions |
| `session_chapters` | `session_id`, `position`, `label` |
| `session_members` | `session_id`, `user_id`, `joined_at` |
| `reading_progress` | `session_id`, `user_id`, **`chapters_completed`** (0…N chapters for that session), `updated_at` |
| `messages` | `id`, `session_id`, `user_id`, `body`, `created_at` (hard delete in v1; no `deleted_at` column) |
| `message_reactions` | `message_id`, `user_id`, `emoji`, `created_at` — unique `(message_id, user_id, emoji)` |

**Constraints:**

- `sessions` always has ≥1 chapter row in `session_chapters`.
- Progress references chapter ordinals within that session only.

---

## 8. Client applications

### 8.1 Web app

- Responsive layout; supports signup, session CRUD (create, view, join), progress bar, flat thread, reactions.

### 8.2 Mobile app

- Same feature set as web for v1; deep links to sessions recommended for sharing.

Shared: Supabase client with **publishable** API key (and project URL) via environment variables; shared types for API payloads where practical.

---

## 9. Milestones (suggested)

| Milestone | Scope |
|-----------|--------|
| **M1** | Auth, profiles, create/join session, chapters, chapter progress + progress bar |
| **M2** | Flat messages + multiple emoji reactions, RLS hardening |
| **M3** | Polish, pagination, optional Realtime; prepare for **v2** (private sessions, search, notifications, host tools) |

---

## 10. Out of scope recap (v1)

- Notifications of any kind.
- Search / filter across all books or sessions.
- Threaded discussions.
- Page-based progress.
- Host-only moderation or administrative permissions.
- **Private sessions** and per-session visibility controls (planned for **v2**).

---

## 11. Open items for implementation (minor)

- **Explore pagination:** Web currently shows a capped recent slice; extend with cursor-based “load more” if session volume grows.
- **v2 prep:** When adding **private sessions**, decide join mechanics (opaque links vs invites) and extend `sessions` + RLS accordingly.

---

## 12. Supabase setup (as implemented in repo)

This section documents the **current backend** so future work (mobile, v2, new environments) stays aligned with migrations and policies.

### 12.1 Repo layout

| Path | Purpose |
|------|---------|
| `supabase/migrations/20260329140000_initial_schema.sql` | Core tables, RLS, indexes, auth/profile trigger, session creator → member trigger |
| `supabase/migrations/20260330120000_mvp_enhancements.sql` | Delete own messages policy, progress cap trigger, `avatars` storage bucket + policies |
| `supabase/enable_realtime.sql` | Adds `messages`, `message_reactions`, `reading_progress` to `supabase_realtime` publication (run after schema if not using Dashboard) |
| `supabase/verify_setup.sql` | Sanity queries for table counts and RLS flags |
| `supabase/seed_demo.sql` | **Optional** demo data; note **creator is auto-inserted into `session_members`** by trigger—do not duplicate creator in seed inserts |

### 12.2 Environment (web client)

The Vite web app expects:

- `VITE_SUPABASE_URL` — project URL (e.g. `https://<ref>.supabase.co`).
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase **publishable** client key (`sb_publishable_…`), passed to `createClient()` like the legacy anon key.

Template: `web/.env.example`. Local secrets: `web/.env` (gitignored).

### 12.3 Tables (public schema)

- **`profiles`** — `id` (FK `auth.users`), `display_name`, `avatar_url`, `created_at`. RLS: any authenticated user **select**; user **insert/update** own row.
- **`sessions`** — `id`, `created_by`, `title`, `author`, `created_at`. RLS: authenticated **select**; **insert** with `created_by = auth.uid()`. **No update/delete policies** in v1.
- **`session_chapters`** — `id`, `session_id`, `position`, `label`, unique `(session_id, position)`. RLS: authenticated **select**; **insert** only if session row’s `created_by` matches `auth.uid()`.
- **`session_members`** — `(session_id, user_id)` PK, `joined_at`. RLS: authenticated **select**; **insert** self; **delete** self. **Trigger:** after insert on `sessions`, **`add_session_creator_member`** inserts `(session_id, created_by)` (security definer).
- **`reading_progress`** — PK `(session_id, user_id)`, `chapters_completed`, `updated_at`, check `chapters_completed >= 0`. RLS: **select** if current user is a member of that session; **insert/update** own row while a member. **Trigger:** **`tr_reading_progress_cap_chapters`** (before insert/update) clamps `chapters_completed` to the number of rows in `session_chapters` for that session (and to ≥ 0).
- **`messages`** — `id`, `session_id`, `user_id`, `body`, `created_at`. RLS: **select/insert** for session members; **delete** own row while a member (**`messages_delete_own`** in MVP migration).
- **`message_reactions`** — PK `(message_id, user_id, emoji)`, `created_at`. RLS: **select/insert** for members of the message’s session; **delete** own reactions.

Indexes: `messages(session_id, created_at desc)`, `session_members(user_id)`.

### 12.4 Auth sync

- **`handle_new_user`** (after insert on **`auth.users`**): inserts into **`profiles`** with `display_name` from `raw_user_meta_data` or email local-part; **`on conflict (id) do nothing`**.
- Registration should pass `options.data.display_name` from the client when creating the user so the first profile row matches UI.

### 12.5 Storage

- **Bucket:** `avatars`, **public** read.
- **Object path convention:** first path segment = `auth.uid()` (enforced by storage policies using `storage.foldername(name)[1]`).
- **Policies:** public read on bucket; authenticated **insert/update/delete** only for objects in the user’s folder.

### 12.6 Realtime

For live thread / reactions / roster progress in the web app, enable replication for:

- `public.messages`
- `public.message_reactions`
- `public.reading_progress`

Either run `supabase/enable_realtime.sql` or configure **Database → Publications** in the Dashboard.

### 12.7 Operational notes

- **Order of application:** run `initial_schema` first, then `mvp_enhancements`, then enable Realtime. Re-running full migrations on a populated project may fail on duplicate objects; use idempotent follow-ups or manual diffs for changes.
- **Postgres trigger syntax:** migrations use `execute function` (Supabase/Postgres 15+). If a local engine errors, replace with `execute procedure` where applicable.
- **Service role:** never expose in the browser; app uses only the publishable key plus RLS.

---

*End of specification.*
