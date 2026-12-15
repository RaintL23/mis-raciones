-- Mis Raciones, V1.
-- Una cuenta pertenece a un hogar. Las personas del hogar no necesitan cuenta.
-- Solo se entra con invitación: sin un código válido, el registro se rechaza.

create schema if not exists private;
revoke all on schema private from public;

-- ---------- Tablas ----------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Mi hogar' check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.household_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now()
);
create index on public.household_members (household_id);

create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.invitations (
  code text primary key,
  -- null: quien la use estrena hogar propio
  household_id uuid references public.households (id) on delete cascade,
  makes_admin boolean not null default false,
  created_by uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  check (not (makes_admin and household_id is not null))
);
create index on public.invitations (created_by);

create function private.current_household() returns uuid
language sql stable security definer set search_path = ''
as $$ select household_id from public.household_members where user_id = (select auth.uid()) $$;

create function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.household_members where user_id = (select auth.uid()) and role = 'owner') $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.app_admins where user_id = (select auth.uid())) $$;

create table public.people (
  id uuid primary key,
  household_id uuid not null default private.current_household() references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  sex text not null check (sex in ('F', 'M')),
  birth_date date not null,
  height_cm numeric(4, 1) not null check (height_cm between 50 and 250),
  start_kg numeric(4, 1) not null check (start_kg between 10 and 400),
  goal_kg numeric(4, 1) not null check (goal_kg between 10 and 400),
  activity text not null check (activity in ('sedentary', 'light', 'moderate', 'high')),
  goal text not null check (goal in ('lose', 'maintain')),
  plan_mode text not null check (plan_mode in ('auto', 'manual')),
  manual_plan jsonb,
  training_extra boolean not null default true,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, household_id)
);
create index on public.people (household_id);

create table public.weight_logs (
  household_id uuid not null default private.current_household(),
  person_id uuid not null,
  date date not null,
  kg numeric(4, 1) not null check (kg between 10 and 400),
  primary key (person_id, date),
  foreign key (person_id, household_id) references public.people (id, household_id) on delete cascade
);
create index on public.weight_logs (household_id, date);

create table public.training_days (
  household_id uuid not null default private.current_household(),
  person_id uuid not null,
  date date not null,
  primary key (person_id, date),
  foreign key (person_id, household_id) references public.people (id, household_id) on delete cascade
);
create index on public.training_days (household_id, date);

create table public.foods (
  id uuid primary key,
  household_id uuid not null default private.current_household() references public.households (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000)
);
create index on public.foods (household_id);

create table public.meal_logs (
  household_id uuid not null default private.current_household() references public.households (id) on delete cascade,
  date date not null,
  meal text not null check (meal in ('des', 'alm', 'mer', 'cen')),
  data jsonb not null check (pg_column_size(data) < 60000),
  snapshot jsonb not null check (pg_column_size(snapshot) < 60000),
  updated_at timestamptz not null default now(),
  primary key (household_id, date, meal)
);

-- ---------- Permisos por hogar ----------
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.app_admins enable row level security;
alter table public.invitations enable row level security;
alter table public.people enable row level security;
alter table public.weight_logs enable row level security;
alter table public.training_days enable row level security;
alter table public.foods enable row level security;
alter table public.meal_logs enable row level security;

create policy "ver mi hogar" on public.households for select to authenticated
  using (id = (select private.current_household()));
create policy "renombrar mi hogar" on public.households for update to authenticated
  using (id = (select private.current_household()) and (select private.is_owner()))
  with check (id = (select private.current_household()));

create policy "ver cuentas de mi hogar" on public.household_members for select to authenticated
  using (household_id = (select private.current_household()));
create policy "ver si administro" on public.app_admins for select to authenticated
  using (user_id = (select auth.uid()));

create policy "ver mis invitaciones" on public.invitations for select to authenticated
  using (created_by = (select auth.uid()));
create policy "anular mis invitaciones" on public.invitations for delete to authenticated
  using (created_by = (select auth.uid()) and used_at is null);

create policy "mi hogar" on public.people for all to authenticated
  using (household_id = (select private.current_household()))
  with check (household_id = (select private.current_household()));
create policy "mi hogar" on public.weight_logs for all to authenticated
  using (household_id = (select private.current_household()))
  with check (household_id = (select private.current_household()));
create policy "mi hogar" on public.training_days for all to authenticated
  using (household_id = (select private.current_household()))
  with check (household_id = (select private.current_household()));
create policy "mi hogar" on public.foods for all to authenticated
  using (household_id = (select private.current_household()))
  with check (household_id = (select private.current_household()));
create policy "mi hogar" on public.meal_logs for all to authenticated
  using (household_id = (select private.current_household()))
  with check (household_id = (select private.current_household()));

-- ---------- Invitaciones ----------
create function private.new_code() returns text
language sql volatile set search_path = ''
as $$ select replace(gen_random_uuid()::text, '-', '') $$;

-- kind: 'household' suma una cuenta a mi hogar; 'new' invita a alguien con hogar propio.
create function public.create_invitation(kind text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  new_code text := private.new_code();
  hh uuid := private.current_household();
begin
  if kind = 'household' and hh is not null and private.is_owner() then
    insert into public.invitations (code, household_id, created_by) values (new_code, hh, auth.uid());
  elsif kind = 'new' and private.is_admin() then
    insert into public.invitations (code, created_by) values (new_code, auth.uid());
  else
    raise exception 'No tienes permiso para crear esta invitación' using errcode = '42501';
  end if;
  return new_code;
end $$;

create function public.check_invitation(invite_code text) returns text
language sql stable security definer set search_path = ''
as $$
  select case when household_id is null then 'new' else 'household' end
  from public.invitations
  where code = invite_code and used_at is null and expires_at > now()
$$;

-- Se ejecuta al crear la cuenta, en la misma transacción: si falla, la cuenta no se crea.
create function private.accept_invitation() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  inv public.invitations;
  hh uuid;
begin
  update public.invitations set used_at = now()
  where code = new.raw_user_meta_data ->> 'invite_code' and used_at is null and expires_at > now()
  returning * into inv;
  if not found then
    raise exception 'invitacion_no_valida';
  end if;
  hh := inv.household_id;
  if hh is null then
    insert into public.households default values returning id into hh;
  end if;
  insert into public.household_members (user_id, household_id, role)
  values (new.id, hh, case when inv.household_id is null then 'owner' else 'member' end);
  if inv.makes_admin then
    insert into public.app_admins (user_id) values (new.id);
  end if;
  return new;
end $$;

create trigger accept_invitation after insert on auth.users
  for each row execute function private.accept_invitation();

-- Solo desde el editor SQL de Supabase: crea la invitación de la primera cuenta.
create function private.first_invitation() returns text
language sql volatile security definer set search_path = ''
as $$
  insert into public.invitations (code, makes_admin) values (private.new_code(), true) returning code
$$;

-- ---------- Accesos de la API ----------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public;

grant usage on schema private to authenticated;
grant execute on function private.current_household(), private.is_owner(), private.is_admin() to authenticated;

grant select on public.households, public.household_members, public.app_admins to authenticated;
grant update (name) on public.households to authenticated;
grant select, delete on public.invitations to authenticated;
grant select, insert, update, delete on
  public.people, public.weight_logs, public.training_days, public.foods, public.meal_logs to authenticated;

grant execute on function public.create_invitation(text) to authenticated;
grant execute on function public.check_invitation(text) to anon, authenticated;
