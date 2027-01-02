-- Le pouls, les pas et la variabilité, envoyés par un raccourci de l'iPhone (fonction `receive-activity`).
-- Comme `scan_links` : la base ne garde que l'empreinte de la clé, et un compte peut avoir plusieurs adresses.
create table if not exists public.activity_links (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  last_received_at timestamptz,
  last_message text check (char_length(last_message) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists idx_activity_links_user on public.activity_links(user_id);

alter table public.activity_links enable row level security;
revoke all on public.activity_links from anon;

drop policy if exists "Users manage own activity links" on public.activity_links;
create policy "Users manage own activity links" on public.activity_links
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
