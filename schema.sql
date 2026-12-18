-- ÉLAN booking demo: выполнить целиком в Supabase → SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin'))
);
create table if not exists public.masters (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text default 'Мастер маникюра',
  bio text default '',
  rating numeric(2,1) not null default 5.0 check (rating between 0 and 5),
  review_count integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  master_id uuid not null references public.masters(id),
  client_name text not null,
  client_phone text not null,
  booking_date date not null,
  booking_time time not null,
  service text not null,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled')),
  created_at timestamptz not null default now(),
  constraint no_double_booking unique(master_id,booking_date,booking_time)
);
create index if not exists bookings_date_master_idx on public.bookings(master_id,booking_date);

alter table public.profiles enable row level security;
alter table public.masters enable row level security;
alter table public.bookings enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;

create policy "Public can read active masters" on public.masters for select using (active=true or public.is_admin());
create policy "Admins manage masters" on public.masters for all using (public.is_admin()) with check (public.is_admin());
create policy "Admins read bookings" on public.bookings for select using (public.is_admin());
create policy "Admins update bookings" on public.bookings for update using (public.is_admin()) with check (public.is_admin());

create or replace function public.create_booking(
 p_master_id uuid,p_date date,p_time time,p_client_name text,p_client_phone text,p_service text
) returns uuid language plpgsql security definer set search_path=public
as $$
declare new_id uuid;
begin
 if length(trim(p_client_name)) < 2 or length(trim(p_client_phone)) < 5 then
   raise exception 'invalid_client_details';
 end if;
 if p_date < current_date or p_time < time '10:00' or p_time > time '19:00' then
   raise exception 'invalid_slot';
 end if;
 if not exists(select 1 from public.masters where id=p_master_id and active=true) then
   raise exception 'master_unavailable';
 end if;
 insert into public.bookings(master_id,client_name,client_phone,booking_date,booking_time,service)
 values(p_master_id,trim(p_client_name),trim(p_client_phone),p_date,p_time,trim(p_service))
 returning id into new_id;
 return new_id;
exception when unique_violation then
 raise exception 'slot_taken';
end;
$$;
grant execute on function public.create_booking(uuid,date,time,text,text,text) to anon, authenticated;
grant select on public.masters to anon, authenticated;
grant select,update on public.bookings to authenticated;
grant insert,update,delete on public.masters to authenticated;

-- Демо-мастера
insert into public.masters(name,role,bio,rating,review_count) values
('Анна Морозова','Топ-мастер · 5 лет опыта','Любит чистый маникюр, нюдовые оттенки и тонкие дизайны.',4.9,128),
('София Kim','Мастер маникюра · 3 года опыта','Специализируется на стойком покрытии и аккуратном френче.',4.8,94),
('Мария Белова','Nail-дизайнер · 6 лет опыта','Создаёт необычные дизайны и помогает подобрать образ.',5.0,156)
on conflict do nothing;

-- После создания пользователя через Authentication → Users вставьте его UUID сюда:
-- insert into public.profiles(id,role) values ('UUID_ПОЛЬЗОВАТЕЛЯ', 'admin');
