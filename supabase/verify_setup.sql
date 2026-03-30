-- Run anytime to confirm core objects exist (should return one row per query).

select 'profiles' as table_name, count(*)::bigint as rows from public.profiles
union all
select 'sessions', count(*) from public.sessions
union all
select 'session_chapters', count(*) from public.session_chapters
union all
select 'session_members', count(*) from public.session_members
union all
select 'reading_progress', count(*) from public.reading_progress
union all
select 'messages', count(*) from public.messages
union all
select 'message_reactions', count(*) from public.message_reactions;

-- RLS should be on (all should show true):
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in (
    'profiles', 'sessions', 'session_chapters', 'session_members',
    'reading_progress', 'messages', 'message_reactions'
  )
order by tablename;
