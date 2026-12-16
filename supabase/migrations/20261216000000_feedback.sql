-- Opiniones: cualquier cuenta manda, solo quien administra las lee todas.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  email text default (auth.jwt() ->> 'email'),
  kind text not null check (kind in ('idea', 'problem', 'other')),
  message text not null check (char_length(btrim(message)) between 3 and 2000),
  page text not null default '' check (char_length(page) <= 200),
  app_version text not null default '' check (char_length(app_version) <= 80),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.feedback (user_id);

alter table public.feedback enable row level security;
create policy "mandar mi opinión" on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "ver las mías o administrar" on public.feedback for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "administrar" on public.feedback for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- El autor, el correo y la fecha los pone la base: no se pueden mandar desde la app.
revoke all on public.feedback from public, anon, authenticated;
grant select on public.feedback to authenticated;
grant insert (kind, message, page, app_version) on public.feedback to authenticated;
grant update (done) on public.feedback to authenticated;
