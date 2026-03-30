-- MVP extras: delete own messages, cap progress to chapter count, public avatars bucket

-- ---------------------------------------------------------------------------
-- Messages: members may delete their own posts
-- ---------------------------------------------------------------------------
create policy "messages_delete_own"
  on public.messages for delete
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.session_members sm
      where sm.session_id = messages.session_id
        and sm.user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- reading_progress: never exceed number of chapters for that session
-- ---------------------------------------------------------------------------
create or replace function public.cap_reading_progress_chapters()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  chapter_count int;
begin
  select count(*)::int into chapter_count
  from public.session_chapters
  where session_id = new.session_id;

  if chapter_count < 0 then
    chapter_count := 0;
  end if;

  if new.chapters_completed > chapter_count then
    new.chapters_completed := chapter_count;
  end if;

  if new.chapters_completed < 0 then
    new.chapters_completed := 0;
  end if;

  return new;
end;
$$;

create trigger tr_reading_progress_cap_chapters
  before insert or update on public.reading_progress
  for each row execute function public.cap_reading_progress_chapters();

-- ---------------------------------------------------------------------------
-- Storage: avatars (optional profile photos)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update
set public = excluded.public;

create policy "Avatar files are publicly readable"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "Users can upload into own avatar folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can update own avatar files"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete own avatar files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
