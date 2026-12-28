-- Only for a database that was already set up with an earlier schema.sql. Safe to run more than once.
alter table public.appointments add column if not exists stage text not null default 'first' check (stage in ('first','during','finished'));
grant update (stage) on public.appointments to authenticated;
alter table public.doctors add column if not exists busy boolean not null default false;
grant update (busy) on public.doctors to authenticated;
update public.doctors set days = '{0,1,2,3,4,5,6}', start_time = '08:00', end_time = '23:59' where days = '{1,2,3,4,5,6}' and (start_time, end_time) in (('10:00', '17:00'), ('14:00', '21:00'));
create table if not exists public.busy_times (doctor_id text references public.doctors, date date, time time, primary key (doctor_id, date, time));
alter table public.busy_times enable row level security;
revoke all on public.busy_times from anon, authenticated;
grant select on public.busy_times to anon, authenticated;
grant insert, update, delete on public.busy_times to authenticated;
drop policy if exists a on public.busy_times; drop policy if exists b on public.busy_times;
create policy a on public.busy_times for select using (true);
create policy b on public.busy_times for all to authenticated using (doctor_id = public.my_doctor()) with check (doctor_id = public.my_doctor());

create or replace function public.check_free(p_doctor text, p_date date, p_time time, p_minutes int, p_skip uuid) returns void language plpgsql security definer set search_path = '' as $$
declare d public.doctors; n timestamp := now() at time zone 'Asia/Karachi'; s int := extract(epoch from p_time)::int / 60; o int; begin
  perform pg_advisory_xact_lock(hashtext(p_doctor || p_date::text));
  select * into d from public.doctors where id = p_doctor; if not found then raise exception 'Choose a doctor.'; end if; o := extract(epoch from d.start_time)::int / 60;
  if p_date + p_time < n or p_date > n::date + 90 or not extract(dow from p_date)::int = any(d.days) or s < o or s + p_minutes > extract(epoch from d.end_time)::int / 60 or (s - o) % d.slot_minutes <> 0
    or exists (select 1 from public.days_off f where f.doctor_id = p_doctor and f.date = p_date) then raise exception 'The doctor is not available at that time. Choose another one.'; end if;
  if exists (select 1 from public.busy_times b where b.doctor_id = p_doctor and b.date = p_date
    and s < extract(epoch from b.time)::int / 60 + d.slot_minutes and s + p_minutes > extract(epoch from b.time)::int / 60) then raise exception 'The doctor is busy at that time. Choose another one.'; end if; end $$;

create or replace function public.taken_times(p_doctor text, p_date date) returns table ("time" time, minutes int) language sql stable security definer set search_path = '' as $$ select b.time, d.slot_minutes from public.busy_times b join public.doctors d on d.id = b.doctor_id where b.doctor_id = p_doctor and b.date = p_date $$;

create or replace function public.book_visit(p_treatment uuid, p_doctor text, p_date date, p_time time, p_name text, p_phone text, p_email text, p_note text) returns public.appointments language plpgsql security definer set search_path = '' as $$
declare t public.treatments; a public.appointments; begin
  if length(trim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'Enter your full name.'; end if;
  if length(public.last10(p_phone)) < 10 or length(p_phone) > 20 then raise exception 'Enter a mobile number with at least 10 digits.'; end if;
  select * into t from public.treatments where id = p_treatment and published; if not found then raise exception 'That treatment is no longer offered.'; end if;
  select slot_minutes into t.minutes from public.doctors where id = p_doctor;
  if exists (select 1 from public.doctors where id = p_doctor and busy) then raise exception 'This doctor is not taking bookings right now. Choose the other doctor or call the clinic.'; end if;
  perform public.check_free(p_doctor, p_date, p_time, t.minutes, null);
  if exists (select 1 from public.appointments x where public.last10(x.phone) = public.last10(p_phone) and lower(x.name) = lower(trim(p_name)) and x.doctor_id = p_doctor and x.date = p_date and x.time = p_time and x.status <> 'cancelled') then raise exception 'You have already booked this time.'; end if;
  insert into public.appointments (patient_id, name, phone, email, doctor_id, treatment_id, treatment, price, date, time, minutes, note)
  values (case when public.is_doctor() then null else auth.uid() end, trim(p_name), trim(p_phone), left(coalesce(p_email, ''), 120), p_doctor, t.id, t.title, (select price from public.prices where treatment_id = t.id and doctor_id = p_doctor), p_date, p_time, t.minutes, left(coalesce(p_note, ''), 600)) returning * into a; return a; end $$;

update public.doctors set bio = replace(bio, 'the plan, the cost and the number', 'the plan and the number');
