-- FoxAI: Chat-Synchronisierung pro angemeldetem Benutzer
create table if not exists public.foxai_chats (
  user_id uuid not null references auth.users(id) on delete cascade,
  chat_id text not null,
  title text not null default 'Neuer Chat',
  messages jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, chat_id)
);

alter table public.foxai_chats enable row level security;

drop policy if exists "Users can read their own FoxAI chats" on public.foxai_chats;
create policy "Users can read their own FoxAI chats"
  on public.foxai_chats for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own FoxAI chats" on public.foxai_chats;
create policy "Users can insert their own FoxAI chats"
  on public.foxai_chats for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own FoxAI chats" on public.foxai_chats;
create policy "Users can update their own FoxAI chats"
  on public.foxai_chats for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own FoxAI chats" on public.foxai_chats;
create policy "Users can delete their own FoxAI chats"
  on public.foxai_chats for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, update, delete on public.foxai_chats to authenticated;
