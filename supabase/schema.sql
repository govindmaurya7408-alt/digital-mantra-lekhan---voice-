create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null check (length(btrim(first_name)) between 1 and 80),
  middle_name text check (middle_name is null or length(btrim(middle_name)) <= 80),
  last_name text not null check (length(btrim(last_name)) between 1 and 80),
  mobile_number text not null check (mobile_number ~ '^\+?[0-9]{7,15}$'),
  gender text not null check (gender in ('Male', 'Female', 'Other', 'Prefer not to say')),
  date_of_birth date not null check (date_of_birth <= current_date),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

grant select, update on public.profiles to authenticated;

create table if not exists public.mantra_pages (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  title text not null check (length(btrim(title)) between 1 and 80),
  page_number integer not null check (page_number > 0),
  mantra_id text not null check (length(mantra_id) between 1 and 80),
  custom_mantra text not null default '' check (length(custom_mantra) <= 500),
  language text not null check (length(language) between 1 and 20),
  lines jsonb not null check (
    jsonb_typeof(lines) = 'array'
    and jsonb_array_length(lines) = 30
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.mantra_pages enable row level security;

drop policy if exists "Users can read their own mantra pages" on public.mantra_pages;
create policy "Users can read their own mantra pages"
  on public.mantra_pages for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own mantra pages" on public.mantra_pages;
create policy "Users can create their own mantra pages"
  on public.mantra_pages for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own mantra pages" on public.mantra_pages;
create policy "Users can update their own mantra pages"
  on public.mantra_pages for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own mantra pages" on public.mantra_pages;
create policy "Users can delete their own mantra pages"
  on public.mantra_pages for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.mantra_pages to authenticated;

create table if not exists public.custom_mantras (
  user_id uuid not null references auth.users (id) on delete cascade,
  mantra text not null check (length(btrim(mantra)) between 1 and 500),
  created_at timestamptz not null default now(),
  primary key (user_id, mantra)
);

alter table public.custom_mantras enable row level security;

drop policy if exists "Users can read their own custom mantras" on public.custom_mantras;
create policy "Users can read their own custom mantras"
  on public.custom_mantras for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own custom mantras" on public.custom_mantras;
create policy "Users can create their own custom mantras"
  on public.custom_mantras for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

grant select, insert on public.custom_mantras to authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    id,
    first_name,
    middle_name,
    last_name,
    mobile_number,
    gender,
    date_of_birth
  )
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'first_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'middle_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'last_name'), ''),
    nullif(new.raw_user_meta_data ->> 'mobile_number', ''),
    nullif(new.raw_user_meta_data ->> 'gender', ''),
    nullif(new.raw_user_meta_data ->> 'date_of_birth', '')::date
  )
  on conflict (id) do update set
    first_name = excluded.first_name,
    middle_name = excluded.middle_name,
    last_name = excluded.last_name,
    mobile_number = excluded.mobile_number,
    gender = excluded.gender,
    date_of_birth = excluded.date_of_birth,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists create_profile_after_signup on auth.users;
create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();
