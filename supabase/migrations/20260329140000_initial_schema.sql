-- Books & Friends — initial schema (run in Supabase SQL Editor or via CLI)
-- v1: public sessions only; chapter-based progress; flat messages; emoji reactions

-- Profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'display_name',
      split_part(new.email, '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Sessions (v1: all public joinable when authenticated)
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id) on delete cascade,
  title text not null,
  author text not null,
  created_at timestamptz not null default now()
);

alter table public.sessions enable row level security;

create policy "sessions_select_authenticated"
  on public.sessions for select
  to authenticated
  using (true);

create policy "sessions_insert_authenticated"
  on public.sessions for insert
  to authenticated
  with check (created_by = auth.uid());

-- Chapters
create table public.session_chapters (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  position int not null,
  label text not null,
  unique (session_id, position)
);

alter table public.session_chapters enable row level security;

create policy "session_chapters_select_authenticated"
  on public.session_chapters for select
  to authenticated
  using (true);

create policy "session_chapters_insert_by_creator"
  on public.session_chapters for insert
  to authenticated
  with check (
    exists (
      select 1 from public.sessions s
      where s.id = session_id and s.created_by = auth.uid()
    )
  );

-- Members
create table public.session_members (
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

alter table public.session_members enable row level security;

create policy "session_members_select_authenticated"
  on public.session_members for select
  to authenticated
  using (true);

create policy "session_members_insert_self"
  on public.session_members for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "session_members_delete_self"
  on public.session_members for delete
  to authenticated
  using (user_id = auth.uid());

-- Creator becomes a member automatically (runs as definer; bypasses RLS for insert)
create or replace function public.add_session_creator_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.session_members (session_id, user_id)
  values (new.id, new.created_by);
  return new;
end;
$$;

create trigger on_session_created_add_creator
  after insert on public.sessions
  for each row execute function public.add_session_creator_member();

-- Reading progress (chapters completed 0..N)
create table public.reading_progress (
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  chapters_completed int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id),
  constraint chapters_completed_non_negative check (chapters_completed >= 0)
);

alter table public.reading_progress enable row level security;

create policy "reading_progress_select_members"
  on public.reading_progress for select
  to authenticated
  using (
    exists (
      select 1 from public.session_members sm
      where sm.session_id = reading_progress.session_id
        and sm.user_id = auth.uid()
    )
  );

create policy "reading_progress_insert_own_member"
  on public.reading_progress for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.session_members sm
      where sm.session_id = reading_progress.session_id
        and sm.user_id = auth.uid()
    )
  );

create policy "reading_progress_update_own_member"
  on public.reading_progress for update
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.session_members sm
      where sm.session_id = reading_progress.session_id
        and sm.user_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.session_members sm
      where sm.session_id = reading_progress.session_id
        and sm.user_id = auth.uid()
    )
  );

-- Messages (flat thread)
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.messages enable row level security;

create policy "messages_select_members"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.session_members sm
      where sm.session_id = messages.session_id
        and sm.user_id = auth.uid()
    )
  );

create policy "messages_insert_members"
  on public.messages for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.session_members sm
      where sm.session_id = messages.session_id
        and sm.user_id = auth.uid()
    )
  );

-- Reactions: unique (message_id, user_id, emoji)
create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

alter table public.message_reactions enable row level security;

create policy "message_reactions_select_members"
  on public.message_reactions for select
  to authenticated
  using (
    exists (
      select 1 from public.messages m
      join public.session_members sm on sm.session_id = m.session_id
      where m.id = message_reactions.message_id
        and sm.user_id = auth.uid()
    )
  );

create policy "message_reactions_insert_members"
  on public.message_reactions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.messages m
      join public.session_members sm on sm.session_id = m.session_id
      where m.id = message_reactions.message_id
        and sm.user_id = auth.uid()
    )
  );

create policy "message_reactions_delete_own"
  on public.message_reactions for delete
  to authenticated
  using (user_id = auth.uid());

-- Helpful indexes
create index messages_session_created_idx on public.messages (session_id, created_at desc);
create index session_members_user_idx on public.session_members (user_id);

-- Realtime: in Supabase Dashboard → Database → Publications, add tables
-- public.messages, public.message_reactions, public.reading_progress to supabase_realtime.
