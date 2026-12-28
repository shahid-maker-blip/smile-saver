-- Smile Saver: run this whole file once in Supabase (SQL Editor > New query > Run).

create table public.profiles (id uuid primary key references auth.users on delete cascade, role text not null default 'patient' check (role in ('patient','doctor')), doctor_id text, full_name text not null default '', phone text not null default '');
create table public.doctors (id text primary key, sort int not null, name text not null, title text not null default '', bio text not null default '', quals text[] not null default '{}', photo text not null default '', days int[] not null, start_time time not null, end_time time not null, slot_minutes int not null default 30 check (slot_minutes between 10 and 120), busy boolean not null default false, check (end_time > start_time));
alter table public.profiles add foreign key (doctor_id) references public.doctors;
create table public.treatments (id uuid primary key default gen_random_uuid(), title text not null, summary text not null default '', minutes int not null default 30 check (minutes between 10 and 240), image text not null default '', published boolean not null default true, sort int not null default 100, created_at timestamptz not null default now());
create table public.prices (treatment_id uuid references public.treatments on delete cascade, doctor_id text references public.doctors, price int not null check (price >= 0), primary key (treatment_id, doctor_id));
create table public.appointments (id uuid primary key default gen_random_uuid(), ref text not null unique default 'SS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), patient_id uuid references auth.users on delete set null, name text not null, phone text not null, email text not null default '', doctor_id text not null references public.doctors, treatment_id uuid references public.treatments on delete set null, treatment text not null, price int, date date not null, time time not null, minutes int not null, note text not null default '', doctor_note text not null default '', status text not null default 'pending' check (status in ('pending','confirmed','completed','cancelled')), stage text not null default 'first' check (stage in ('first','during','finished')), created_at timestamptz not null default now());
create index on public.appointments (doctor_id, date);
create index on public.appointments (patient_id);
create table public.days_off (doctor_id text references public.doctors, date date, primary key (doctor_id, date));
-- Times a doctor marks as busy. Any number of patients can book a time that is not listed here.
create table public.busy_times (doctor_id text references public.doctors, date date, time time, primary key (doctor_id, date, time));
create table public.site (key text primary key, value text);
create table public.gallery (id uuid primary key default gen_random_uuid(), url text not null, caption text not null default '', created_at timestamptz not null default now());
create table public.reviews (id uuid primary key default gen_random_uuid(), appointment_id uuid unique references public.appointments on delete cascade, name text not null, treatment text not null default '', rating int not null check (rating between 1 and 5), text text not null, published boolean not null default false, created_at timestamptz not null default now());

-- Who is logged in
create function public.my_doctor() returns text language sql stable security definer set search_path = '' as $$ select doctor_id from public.profiles where id = auth.uid() and role = 'doctor' $$;
create function public.is_doctor() returns boolean language sql stable security definer set search_path = '' as $$ select public.my_doctor() is not null $$;

-- Every new sign-up is a patient
create function public.new_user() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  insert into public.profiles (id, full_name, phone) values (new.id, coalesce(left(new.raw_user_meta_data->>'full_name', 80), ''), coalesce(left(new.raw_user_meta_data->>'phone', 20), '')); return new; end $$;
create trigger on_signup after insert on auth.users for each row execute function public.new_user();

-- Turns an existing account into a doctor account. Only you can run it, from the SQL Editor.
create function public.make_doctor(p_email text, p_doctor text) returns text language plpgsql security definer set search_path = '' as $$ declare u uuid; begin
  select id into u from auth.users where lower(email) = lower(p_email); if u is null then raise exception 'No account with that email. Sign up on the website first.'; end if;
  update public.profiles set role = 'doctor', doctor_id = p_doctor where id = u; return 'Done'; end $$;
revoke execute on function public.make_doctor(text, text) from public, anon, authenticated;

-- Booking
create function public.last10(p text) returns text language sql immutable set search_path = '' as $$ select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10) $$;
create function public.check_free(p_doctor text, p_date date, p_time time, p_minutes int, p_skip uuid) returns void language plpgsql security definer set search_path = '' as $$
declare d public.doctors; n timestamp := now() at time zone 'Asia/Karachi'; s int := extract(epoch from p_time)::int / 60; o int; begin
  perform pg_advisory_xact_lock(hashtext(p_doctor || p_date::text));
  select * into d from public.doctors where id = p_doctor; if not found then raise exception 'Choose a doctor.'; end if; o := extract(epoch from d.start_time)::int / 60;
  if p_date + p_time < n or p_date > n::date + 90 or not extract(dow from p_date)::int = any(d.days) or s < o or s + p_minutes > extract(epoch from d.end_time)::int / 60 or (s - o) % d.slot_minutes <> 0
    or exists (select 1 from public.days_off f where f.doctor_id = p_doctor and f.date = p_date) then raise exception 'The doctor is not available at that time. Choose another one.'; end if;
  if exists (select 1 from public.busy_times b where b.doctor_id = p_doctor and b.date = p_date
    and s < extract(epoch from b.time)::int / 60 + d.slot_minutes and s + p_minutes > extract(epoch from b.time)::int / 60) then raise exception 'The doctor is busy at that time. Choose another one.'; end if; end $$;
revoke execute on function public.check_free(text, date, time, int, uuid) from public, anon, authenticated;

create function public.taken_times(p_doctor text, p_date date) returns table ("time" time, minutes int) language sql stable security definer set search_path = '' as $$ select b.time, d.slot_minutes from public.busy_times b join public.doctors d on d.id = b.doctor_id where b.doctor_id = p_doctor and b.date = p_date $$;

create function public.book_visit(p_treatment uuid, p_doctor text, p_date date, p_time time, p_name text, p_phone text, p_email text, p_note text) returns public.appointments language plpgsql security definer set search_path = '' as $$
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

create function public.find_visit(p_ref text, p_phone text) returns public.appointments language plpgsql stable security definer set search_path = '' as $$ declare a public.appointments; begin
  select * into a from public.appointments where ref = upper(trim(p_ref)) and public.last10(phone) = public.last10(p_phone); if not found then raise exception 'No booking matches that number and mobile. Check both and try again.'; end if; return a; end $$;
create function public.cancel_visit(p_ref text, p_phone text) returns void language plpgsql security definer set search_path = '' as $$ declare a public.appointments := public.find_visit(p_ref, p_phone); begin
  if a.status not in ('pending', 'confirmed') then raise exception 'This visit can no longer be cancelled.'; end if; update public.appointments set status = 'cancelled' where id = a.id; end $$;
create function public.claim_visit(p_ref text, p_phone text) returns void language plpgsql security definer set search_path = '' as $$ declare a public.appointments := public.find_visit(p_ref, p_phone); begin
  if auth.uid() is null then raise exception 'Log in first.'; end if; if a.patient_id is not null and a.patient_id <> auth.uid() then raise exception 'This booking belongs to another account.'; end if; update public.appointments set patient_id = auth.uid() where id = a.id; end $$;
create function public.move_visit(p_id uuid, p_date date, p_time time) returns void language plpgsql security definer set search_path = '' as $$ declare a public.appointments; begin
  if not public.is_doctor() then raise exception 'Log in as a doctor to do this.'; end if; select * into a from public.appointments where id = p_id and status in ('pending', 'confirmed'); if not found then raise exception 'This visit can no longer be moved.'; end if;
  perform public.check_free(a.doctor_id, p_date, p_time, a.minutes, a.id); update public.appointments set date = p_date, time = p_time where id = p_id; end $$;
create function public.add_review(p_appointment uuid, p_rating int, p_text text) returns void language plpgsql security definer set search_path = '' as $$ declare a public.appointments; begin
  select * into a from public.appointments where id = p_appointment and patient_id = auth.uid() and status = 'completed'; if not found then raise exception 'You can review a visit once it is done.'; end if;
  if exists (select 1 from public.reviews where appointment_id = a.id) then raise exception 'You have already reviewed this visit.'; end if;
  insert into public.reviews (appointment_id, name, treatment, rating, text) values (a.id, split_part(a.name, ' ', 1), a.treatment, p_rating, left(trim(p_text), 400)); end $$;

-- Access rules
alter table public.profiles enable row level security; alter table public.doctors enable row level security; alter table public.treatments enable row level security; alter table public.prices enable row level security; alter table public.appointments enable row level security; alter table public.days_off enable row level security; alter table public.busy_times enable row level security; alter table public.site enable row level security; alter table public.gallery enable row level security; alter table public.reviews enable row level security;
revoke all on public.profiles, public.doctors, public.treatments, public.prices, public.appointments, public.days_off, public.busy_times, public.site, public.gallery, public.reviews from anon, authenticated;
grant select on public.doctors, public.treatments, public.prices, public.days_off, public.busy_times, public.site, public.gallery, public.reviews to anon, authenticated;
grant select on public.profiles, public.appointments to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant update (title, bio, quals, photo, days, start_time, end_time, slot_minutes, busy) on public.doctors to authenticated;
grant update (status, stage, doctor_note) on public.appointments to authenticated;
grant insert, update, delete on public.treatments, public.prices, public.days_off, public.busy_times, public.site, public.gallery to authenticated;
grant update (published), delete on public.reviews to authenticated;
create policy a on public.profiles for select to authenticated using (id = auth.uid());
create policy b on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy a on public.doctors for select using (true);
create policy b on public.doctors for update to authenticated using (id = public.my_doctor()) with check (id = public.my_doctor());
create policy a on public.treatments for select using (published or public.is_doctor());
create policy b on public.treatments for all to authenticated using (public.is_doctor()) with check (public.is_doctor());
create policy a on public.prices for select using (true);
create policy b on public.prices for all to authenticated using (doctor_id = public.my_doctor()) with check (doctor_id = public.my_doctor());
create policy a on public.appointments for select to authenticated using (patient_id = auth.uid() or public.is_doctor());
create policy b on public.appointments for update to authenticated using (public.is_doctor() and status <> 'cancelled') with check (public.is_doctor());
create policy a on public.days_off for select using (true);
create policy b on public.days_off for all to authenticated using (doctor_id = public.my_doctor()) with check (doctor_id = public.my_doctor());
create policy a on public.busy_times for select using (true);
create policy b on public.busy_times for all to authenticated using (doctor_id = public.my_doctor()) with check (doctor_id = public.my_doctor());
create policy a on public.site for select using (true);
create policy b on public.site for all to authenticated using (public.is_doctor()) with check (public.is_doctor());
create policy a on public.gallery for select using (true);
create policy b on public.gallery for all to authenticated using (public.is_doctor()) with check (public.is_doctor());
create policy a on public.reviews for select using (published or public.is_doctor());
create policy b on public.reviews for update to authenticated using (public.is_doctor()) with check (public.is_doctor());
create policy c on public.reviews for delete to authenticated using (public.is_doctor());

-- Picture uploads: anyone can see them, only doctors can add them
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('media', 'media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png']) on conflict do nothing;
create policy "doctors add pictures" on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_doctor());

-- Starting content
insert into public.doctors (id, sort, name, title, bio, days, start_time, end_time) values
('ali', 1, 'Dr. Syed Ali Raza', 'Dental surgeon', 'Dr. Syed Ali Raza takes time to explain what he sees and what your choices are before any treatment begins. You will know the plan and the number of visits first.', '{0,1,2,3,4,5,6}', '08:00', '23:59'),
('sami', 2, 'Dr. Samiullah', 'Dental surgeon', 'Dr. Samiullah looks after patients of every age, from a child’s first check-up to larger treatment. He works at your pace, and you can ask him to stop at any point.', '{0,1,2,3,4,5,6}', '08:00', '23:59');
insert into public.treatments (title, summary, minutes, image, sort) values
('Check-up and cleaning', 'A full look at your teeth and gums, then scaling and polishing to remove plaque and stains.', 30, 'assets/checkup.webp', 1),
('Teeth whitening', 'Lifts stains from tea, coffee and smoking to bring back a brighter shade.', 60, 'assets/whitening.webp', 2),
('Dental implants', 'A lasting replacement for a missing tooth: a small post in the jaw with a crown on top.', 60, 'assets/implants.webp', 3),
('Braces', 'Straightens crowded or crooked teeth over time, with regular visits to adjust them.', 60, 'assets/braces.webp', 4),
('Root canal', 'Cleans out the infection inside a painful tooth so the tooth itself can be kept.', 60, 'assets/rootcanal.webp', 5),
('Children’s dentistry', 'Gentle check-ups, fillings and advice on brushing for young patients.', 30, 'assets/children.webp', 6);
insert into public.site (key, value) values ('phone', ''), ('whatsapp', ''), ('email', ''), ('address', ''), ('maps_url', '');
