-- Books & Friends — seed data (demo)
-- Paste into Supabase SQL Editor and Run.
--
-- What it does:
-- 1) Updates profiles.display_name for:
--    mina@example.com -> Mina
--    jules@example.com -> Jules
--    ari@example.com -> Ari
-- 2) Inserts a demo PUBLIC session (one book) with:
--    - chapters (chapter-based progress, not pages)
--    - session members
--    - reading progress
--    - flat messages in the session thread
--    - multiple emoji reactions per message
--
-- Notes:
-- - This script temporarily disables RLS on the app tables so you can seed reliably.
-- - It is idempotent for the demo session title/author (it deletes and recreates it).
-- - The creator (Mina) is already inserted into session_members by the DB trigger
--   add_session_creator_member. Do not insert the creator again here.

begin;

-- Disable RLS for seeding (avoids "permission denied" during inserts/updates).
alter table public.profiles disable row level security;
alter table public.sessions disable row level security;
alter table public.session_chapters disable row level security;
alter table public.session_members disable row level security;
alter table public.reading_progress disable row level security;
alter table public.messages disable row level security;
alter table public.message_reactions disable row level security;

-- 1) Update display names
insert into public.profiles (id, display_name)
select
  u.id,
  case
    when u.email = 'mina@example.com' then 'Mina'
    when u.email = 'jules@example.com' then 'Jules'
    when u.email = 'ari@example.com' then 'Ari'
    else initcap(split_part(u.email, '@', 1))
  end as display_name
from auth.users u
where u.email in ('mina@example.com', 'jules@example.com', 'ari@example.com')
on conflict (id) do update
set display_name = excluded.display_name;

-- 2) Recreate demo session
delete from public.sessions
where title = 'DEMO: The Left Hand of Darkness'
  and author = 'Ursula K. Le Guin';

do $$
declare
  mina_id uuid;
  jules_id uuid;
  ari_id uuid;

  s_id uuid;

  m1 uuid;
  m2 uuid;
  m3 uuid;
begin
  select id into mina_id from auth.users where email = 'mina@example.com';
  select id into jules_id from auth.users where email = 'jules@example.com';
  select id into ari_id from auth.users where email = 'ari@example.com';

  if mina_id is null then
    raise exception 'User not found: mina@example.com';
  end if;
  if jules_id is null then
    raise exception 'User not found: jules@example.com';
  end if;
  if ari_id is null then
    raise exception 'User not found: ari@example.com';
  end if;

  insert into public.sessions (created_by, title, author)
  values (mina_id, 'DEMO: The Left Hand of Darkness', 'Ursula K. Le Guin')
  returning id into s_id;

  insert into public.session_chapters (session_id, position, label) values
    (s_id, 1, 'Chapter 1: A Quiet Beginning'),
    (s_id, 2, 'Chapter 2: The Long Night'),
    (s_id, 3, 'Chapter 3: Winter and Water'),
    (s_id, 4, 'Chapter 4: Naming the Stars'),
    (s_id, 5, 'Chapter 5: The Stranger Inside'),
    (s_id, 6, 'Chapter 6: Dawn of the Mind');

  -- Creator (mina_id) is already a member via trigger on_session_created_add_creator.
  insert into public.session_members (session_id, user_id) values
    (s_id, jules_id),
    (s_id, ari_id);

  -- chapters_completed is chapter-count based progress (0..N).
  insert into public.reading_progress (session_id, user_id, chapters_completed)
  values
    (s_id, mina_id, 1),
    (s_id, jules_id, 3),
    (s_id, ari_id, 0)
  on conflict (session_id, user_id) do update
  set chapters_completed = excluded.chapters_completed,
      updated_at = now();

  -- Flat thread messages
  insert into public.messages (session_id, user_id, body)
  values (s_id, mina_id, 'I started reading today. The atmosphere already feels alive.')
  returning id into m1;

  insert into public.messages (session_id, user_id, body)
  values (s_id, jules_id, 'That first section is so tense. I keep pausing to reread lines.')
  returning id into m2;

  insert into public.messages (session_id, user_id, body)
  values (s_id, ari_id, 'Question: do you think the chapter titles are meant as hints?')
  returning id into m3;

  -- Multiple emoji reactions (must match the app's emoji pick list)
  -- App emoji list: ['👍','❤️','📚','✨','🤔','😊','🎉','💭']

  -- Message 1 reactions
  insert into public.message_reactions (message_id, user_id, emoji)
  values
    (m1, jules_id, '👍'),
    (m1, ari_id, '❤️'),
    (m1, mina_id, '✨');

  -- Message 2 reactions
  insert into public.message_reactions (message_id, user_id, emoji)
  values
    (m2, mina_id, '❤️'),
    (m2, ari_id, '📚'),
    (m2, jules_id, '🤔');

  -- Message 3 reactions
  insert into public.message_reactions (message_id, user_id, emoji)
  values
    (m3, mina_id, '🎉'),
    (m3, jules_id, '😊'),
    (m3, ari_id, '💭');

end
$$;

-- Re-enable RLS
alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.session_chapters enable row level security;
alter table public.session_members enable row level security;
alter table public.reading_progress enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;

commit;

