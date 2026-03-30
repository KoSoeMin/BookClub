-- Run in Supabase SQL Editor AFTER `20260329140000_initial_schema.sql` succeeds.
-- Lets the web app receive live updates for messages, reactions, and progress.
--
-- If a line errors with "already member of publication" (or similar), skip it — that table is already enabled.

alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.message_reactions;
alter publication supabase_realtime add table public.reading_progress;
