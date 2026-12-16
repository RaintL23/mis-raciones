-- Prueba de permisos en un Postgres vacío (ver scripts/test-db.sh). No ejecutar en producción.
\set ON_ERROR_STOP on
create function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'FALLA: %', msg; end if; raise notice 'ok: %', msg; end $$;
create function pg_temp.fails(q text, msg text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok: % (%)', msg, sqlerrm; return; end;
  raise exception 'FALLA: % no dio error', msg;
end $$;
create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', uid::text, false) $$;

\set a '''00000000-0000-0000-0000-00000000000a'''
\set b '''00000000-0000-0000-0000-00000000000b'''
\set c '''00000000-0000-0000-0000-00000000000c'''
\set p '''10000000-0000-0000-0000-000000000001'''

select pg_temp.fails($$insert into auth.users (id, raw_user_meta_data) values (gen_random_uuid(), '{}')$$, 'sin invitación no hay cuenta');
select pg_temp.ok((select count(*) = 0 from auth.users), 'la cuenta rechazada no quedó creada');

select private.first_invitation() as code \gset
insert into auth.users (id, raw_user_meta_data) values (:a, jsonb_build_object('invite_code', :'code'));
select pg_temp.fails(format($$insert into auth.users (id, raw_user_meta_data) values (gen_random_uuid(), '{"invite_code":"%s"}')$$, :'code'), 'la invitación no se reutiliza');

select pg_temp.login(:a);
set role authenticated;
insert into public.people (id, name, color, sex, birth_date, height_cm, start_kg, goal_kg, activity, goal, plan_mode)
  values (:p, 'Ana', '#257de0', 'F', '1990-01-01', 165, 70, 62, 'light', 'lose', 'auto');
insert into public.weight_logs (person_id, date, kg) values (:p, '2026-01-01', 70);
insert into public.weight_logs (person_id, date, kg) values (:p, '2026-01-01', 69.5)
  on conflict (person_id, date) do update set kg = excluded.kg;
insert into public.meal_logs (date, meal, data, snapshot) values ('2026-01-01', 'des', '{}', '{}');
select public.create_invitation('household') as code_b \gset
select public.create_invitation('new') as code_c \gset
reset role;

set role anon;
select pg_temp.ok(public.check_invitation(:'code_b') = 'household', 'anon puede validar un código');
select pg_temp.ok(public.check_invitation('nada') is null, 'código inventado no vale');
select pg_temp.fails('select * from public.people', 'anon no lee personas');
select pg_temp.fails('select * from public.invitations', 'anon no lee invitaciones');
select pg_temp.fails($$select public.create_invitation('new')$$, 'anon no invita');
reset role;

insert into auth.users (id, raw_user_meta_data) values
  (:b, jsonb_build_object('invite_code', :'code_b')), (:c, jsonb_build_object('invite_code', :'code_c'));

select pg_temp.login(:b);
set role authenticated;
select pg_temp.ok((select count(*) = 1 from public.people), 'misma casa: ve a las personas');
select pg_temp.ok((select kg = 69.5 from public.weight_logs), 'misma casa: ve el peso');
select pg_temp.fails($$select public.create_invitation('household')$$, 'quien no es dueño no invita');
select pg_temp.fails($$select public.create_invitation('new')$$, 'quien no administra no abre hogares');
select pg_temp.fails($$insert into public.app_admins values (auth.uid())$$, 'nadie se nombra administrador');
select pg_temp.fails($$update public.household_members set role = 'owner'$$, 'nadie se cambia el rol');
select pg_temp.fails($$select private.first_invitation()$$, 'la primera invitación no se expone');
reset role;

select pg_temp.login(:c);
set role authenticated;
select pg_temp.ok((select count(*) = 0 from public.people), 'otra casa: no ve personas');
select pg_temp.ok((select count(*) = 0 from public.weight_logs), 'otra casa: no ve pesos');
select pg_temp.ok((select count(*) = 0 from public.meal_logs), 'otra casa: no ve comidas');
select pg_temp.ok((select count(*) = 1 from public.households), 'otra casa: solo ve su hogar');
select pg_temp.fails(format($$insert into public.weight_logs (person_id, date, kg) values ('%s', '2026-02-01', 50)$$, :p), 'otra casa: no escribe pesos ajenos');
with x as (update public.people set name = 'X' returning 1) select pg_temp.ok((select count(*) = 0 from x), 'otra casa: no modifica');
with x as (delete from public.people returning 1) select pg_temp.ok((select count(*) = 0 from x), 'otra casa: no borra');
reset role;

-- opiniones: :a administra, :b es de su hogar y :c de otro
select pg_temp.login(:b);
set role authenticated;
insert into public.feedback (kind, message, page) values ('idea', 'Quiero una lista de compras', '/');
select pg_temp.ok((select user_id = :b and email = :b || '@ejemplo.test' and not done from public.feedback), 'la opinión queda a nombre de quien la manda');
select pg_temp.fails(format($$insert into public.feedback (kind, message, user_id) values ('idea', 'hola', '%s')$$, :a), 'nadie opina a nombre de otro');
select pg_temp.fails($$insert into public.feedback (kind, message, email) values ('idea', 'hola', 'x@x.x')$$, 'el correo no se inventa');
select pg_temp.fails($$insert into public.feedback (kind, message) values ('idea', '   ')$$, 'no se mandan vacías');
with x as (update public.feedback set done = true returning 1) select pg_temp.ok((select count(*) = 0 from x), 'sin administrar no se marcan');
select pg_temp.fails('delete from public.feedback', 'no se borran desde la app');
reset role;
select pg_temp.login(:c);
set role authenticated;
select pg_temp.ok((select count(*) = 0 from public.feedback), 'no se ven las de otras cuentas');
reset role;
set role anon;
select pg_temp.fails($$insert into public.feedback (kind, message) values ('idea', 'spam')$$, 'sin cuenta no se opina');
select pg_temp.fails('select * from public.feedback', 'sin cuenta no se leen');
reset role;
select pg_temp.login(:a);
set role authenticated;
with x as (update public.feedback set done = true returning 1) select pg_temp.ok((select count(*) = 1 from x), 'quien administra las ve y las marca');
select pg_temp.fails($$update public.feedback set message = 'otra'$$, 'ni administrando se cambia el texto');
reset role;
\echo TODO OK
