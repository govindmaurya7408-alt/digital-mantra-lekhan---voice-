create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null check (length(btrim(first_name)) between 1 and 80),
  middle_name text check (middle_name is null or length(btrim(middle_name)) <= 80),
  last_name text not null check (length(btrim(last_name)) between 1 and 80),
  mobile_number text not null check (mobile_number ~ '^\+?[0-9]{7,15}$'),
  gender text not null check (gender in ('Male', 'Female', 'Other', 'Prefer not to say')),
  date_of_birth date not null check (date_of_birth <= current_date),
  leaderboard_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists leaderboard_opt_in boolean not null default false;

alter table public.profiles
  add column if not exists preferred_timezone text;

create or replace function public.validate_profile_preferred_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.preferred_timezone is not null and not exists (
    select 1
    from pg_catalog.pg_timezone_names as timezones
    where timezones.name = new.preferred_timezone
  ) then
    raise exception 'preferred_timezone must be a valid IANA timezone'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_validate_preferred_timezone on public.profiles;
create trigger profiles_validate_preferred_timezone
  before insert or update of preferred_timezone on public.profiles
  for each row execute function public.validate_profile_preferred_timezone();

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

alter table public.mantra_pages
  add column if not exists local_timezone text;

create or replace function public.validate_mantra_page_local_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.local_timezone is not null and not exists (
    select 1
    from pg_catalog.pg_timezone_names as timezones
    where timezones.name = new.local_timezone
  ) then
    raise exception 'local_timezone must be a valid IANA timezone'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists mantra_pages_validate_local_timezone on public.mantra_pages;
create trigger mantra_pages_validate_local_timezone
  before insert or update of local_timezone on public.mantra_pages
  for each row execute function public.validate_mantra_page_local_timezone();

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

create table if not exists public.leaderboard_seeded_totals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  total_mantras bigint not null check (total_mantras >= 0),
  created_at timestamptz not null default now()
);

insert into public.leaderboard_seeded_totals (user_id, total_mantras)
select
  profile.id,
  count(*) filter (
    where jsonb_typeof(line.value) = 'string'
      and length(btrim(line.value #>> '{}')) > 0
  )
from public.profiles as profile
left join public.mantra_pages as pages on pages.user_id = profile.id
left join lateral jsonb_array_elements(pages.lines) as line(value) on true
group by profile.id
on conflict (user_id) do nothing;

create or replace function public.initialize_leaderboard_total()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.leaderboard_seeded_totals (user_id, total_mantras)
  values (new.id, 0)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.initialize_leaderboard_total() from public, anon, authenticated;

drop trigger if exists initialize_leaderboard_total on public.profiles;
create trigger initialize_leaderboard_total
  after insert on public.profiles
  for each row execute function public.initialize_leaderboard_total();

create table if not exists public.leaderboard_line_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_date date not null,
  page_id text not null,
  line_index integer not null check (line_index between 0 and 29),
  created_at timestamptz not null default now(),
  primary key (user_id, event_date, page_id, line_index)
);

create table if not exists public.leaderboard_daily_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  event_date date not null,
  line_count integer not null check (line_count > 0),
  completed boolean not null default false,
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= current_streak),
  primary key (user_id, event_date)
);

create table if not exists public.leaderboard_coin_rewards (
  user_id uuid not null references auth.users (id) on delete cascade,
  reward_id text not null check (reward_id in ('streak-3', 'streak-7', 'streak-14', 'streak-30')),
  coins integer not null check (coins > 0),
  awarded_at timestamptz not null default now(),
  primary key (user_id, reward_id)
);

alter table public.leaderboard_seeded_totals enable row level security;
alter table public.leaderboard_line_events enable row level security;
alter table public.leaderboard_daily_progress enable row level security;
alter table public.leaderboard_coin_rewards enable row level security;

revoke all on table public.leaderboard_seeded_totals from public, anon, authenticated;
revoke all on table public.leaderboard_line_events from public, anon, authenticated;
revoke all on table public.leaderboard_daily_progress from public, anon, authenticated;
revoke all on table public.leaderboard_coin_rewards from public, anon, authenticated;

create or replace function public.record_leaderboard_line_event(
  p_user_id uuid,
  p_page_id text,
  p_line_index integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_date date := current_date;
  v_timezone text;
  v_inserted integer;
  v_line_count integer;
  v_completed boolean;
  v_streak integer;
  v_reward_id text;
  v_coins integer;
begin
  select coalesce(profile.preferred_timezone, page.local_timezone)
  into v_timezone
  from public.profiles as profile
  left join public.mantra_pages as page
    on page.user_id = profile.id
   and page.id = p_page_id
  where profile.id = p_user_id;
  if v_timezone is not null then
    v_event_date := pg_catalog.timezone(v_timezone, pg_catalog.now())::date;
  end if;

  insert into public.leaderboard_line_events (user_id, event_date, page_id, line_index)
  values (p_user_id, v_event_date, p_page_id, p_line_index)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return;
  end if;

  insert into public.leaderboard_daily_progress (user_id, event_date, line_count)
  values (p_user_id, v_event_date, 1)
  on conflict (user_id, event_date) do update
    set line_count = public.leaderboard_daily_progress.line_count + 1
  returning line_count, completed into v_line_count, v_completed;

  if v_line_count < 5 or v_completed then
    return;
  end if;

  with recursive previous_streak(event_date, streak_length) as (
    select progress.event_date, 1
    from public.leaderboard_daily_progress as progress
    where progress.user_id = p_user_id
      and progress.event_date = v_event_date - 1
      and progress.completed
    union all
    select progress.event_date, previous_streak.streak_length + 1
    from previous_streak
    join public.leaderboard_daily_progress as progress
      on progress.user_id = p_user_id
     and progress.event_date = previous_streak.event_date - 1
     and progress.completed
  )
  select coalesce(max(streak_length), 0) + 1
  into v_streak
  from previous_streak;

  update public.leaderboard_daily_progress
  set completed = true,
      current_streak = v_streak,
      longest_streak = greatest(longest_streak, v_streak)
  where user_id = p_user_id
    and event_date = v_event_date
    and not completed;

  v_reward_id := case v_streak
    when 3 then 'streak-3'
    when 7 then 'streak-7'
    when 14 then 'streak-14'
    when 30 then 'streak-30'
    else null
  end;
  v_coins := case v_reward_id
    when 'streak-3' then 10
    when 'streak-7' then 30
    when 'streak-14' then 60
    when 'streak-30' then 150
    else null
  end;
  if v_reward_id is not null then
    insert into public.leaderboard_coin_rewards (user_id, reward_id, coins)
    values (p_user_id, v_reward_id, v_coins)
    on conflict (user_id, reward_id) do nothing;
  end if;
end;
$$;

with qualifying_days as (
  select
    user_id,
    event_date,
    event_date - row_number() over (partition by user_id order by event_date)::integer as streak_group
  from public.leaderboard_daily_progress
  where line_count >= 5
),
streak_runs as (
  select
    user_id,
    event_date,
    row_number() over (partition by user_id, streak_group order by event_date)::integer as current_streak
  from qualifying_days
),
streak_history as (
  select
    user_id,
    event_date,
    current_streak,
    max(current_streak) over (
      partition by user_id
      order by event_date
      rows between unbounded preceding and current row
    )::integer as longest_streak
  from streak_runs
),
reconciled_progress as (
  select
    progress.user_id,
    progress.event_date,
    coalesce(history.current_streak, 0) as current_streak,
    greatest(progress.longest_streak, coalesce(history.longest_streak, 0)) as longest_streak
  from public.leaderboard_daily_progress as progress
  left join streak_history as history
    on history.user_id = progress.user_id
   and history.event_date = progress.event_date
)
update public.leaderboard_daily_progress as progress
set completed = progress.line_count >= 5,
    current_streak = reconciled.current_streak,
    longest_streak = reconciled.longest_streak
from reconciled_progress as reconciled
where reconciled.user_id = progress.user_id
  and reconciled.event_date = progress.event_date;

with qualifying_days as (
  select
    user_id,
    event_date,
    event_date - row_number() over (partition by user_id order by event_date)::integer as streak_group
  from public.leaderboard_daily_progress
  where completed
),
streak_runs as (
  select
    user_id,
    event_date,
    row_number() over (partition by user_id, streak_group order by event_date)::integer as current_streak
  from qualifying_days
)
insert into public.leaderboard_coin_rewards (user_id, reward_id, coins)
select distinct on (streaks.user_id, milestones.reward_id)
  streaks.user_id,
  milestones.reward_id,
  milestones.coins
from streak_runs as streaks
join (
  values
    (3, 'streak-3', 10),
    (7, 'streak-7', 30),
    (14, 'streak-14', 60),
    (30, 'streak-30', 150)
) as milestones(days, reward_id, coins)
  on milestones.days = streaks.current_streak
order by streaks.user_id, milestones.reward_id, streaks.event_date
on conflict (user_id, reward_id) do nothing;

revoke all on function public.record_leaderboard_line_event(uuid, text, integer) from public, anon, authenticated;

create or replace function public.track_saved_mantra_lines()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_index integer;
  v_new_line text;
  v_old_line text;
begin
  for v_index in 0..29 loop
    if jsonb_typeof(new.lines -> v_index) = 'string' then
      v_new_line := new.lines ->> v_index;
    else
      v_new_line := '';
    end if;

    if tg_op = 'INSERT' then
      v_old_line := '';
    elsif jsonb_typeof(old.lines -> v_index) = 'string' then
      v_old_line := old.lines ->> v_index;
    else
      v_old_line := '';
    end if;

    if length(btrim(v_new_line)) > 0 and v_new_line is distinct from v_old_line then
      perform public.record_leaderboard_line_event(new.user_id, new.id, v_index);
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function public.track_saved_mantra_lines() from public, anon, authenticated;

drop trigger if exists track_saved_mantra_lines on public.mantra_pages;
create trigger track_saved_mantra_lines
  after insert or update of lines on public.mantra_pages
  for each row execute function public.track_saved_mantra_lines();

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

create or replace function public.get_leaderboard_snapshot(
  p_search text default '',
  p_offset integer default 0,
  p_limit integer default 25
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with totals as (
    select
      profile.id as user_id,
      btrim(concat_ws(' ', nullif(btrim(profile.first_name), ''), nullif(btrim(profile.last_name), ''))) as display_name,
      coalesce(seeded.total_mantras, 0)
        + coalesce(line_totals.total_mantras, 0) as total_mantras,
      coalesce(reward_totals.total_coins, 0) as total_coins
    from public.profiles as profile
    left join public.leaderboard_seeded_totals as seeded
      on seeded.user_id = profile.id
    left join (
      select user_id, count(*) as total_mantras
      from public.leaderboard_line_events
      group by user_id
    ) as line_totals on line_totals.user_id = profile.id
    left join (
      select user_id, sum(coins) as total_coins
      from public.leaderboard_coin_rewards
      group by user_id
    ) as reward_totals on reward_totals.user_id = profile.id
    where profile.leaderboard_opt_in
  ),
  ranked as (
    select
      row_number() over (
        order by total_coins desc, total_mantras desc, display_name collate "C", user_id
      ) as rank,
      totals.*
    from totals
  ),
  public_entries as (
    select
      rank,
      display_name,
      total_mantras,
      total_coins,
      case rank when 1 then 'Gold' when 2 then 'Silver' when 3 then 'Bronze' else 'Participant' end as badge,
      coalesce(user_id = (select auth.uid()), false) as is_you
    from ranked
  ),
  search_matches as (
    select *
    from public_entries
    where coalesce(btrim(p_search), '') = ''
      or display_name ilike '%' || left(btrim(p_search), 100) || '%'
  ),
  page_entries as (
    select *
    from search_matches
    order by rank
    offset greatest(coalesce(p_offset, 0), 0)
    limit greatest(1, least(coalesce(p_limit, 25), 50))
  ),
  top_entries as (
    select *
    from public_entries
    order by rank
    limit 3
  )
  select jsonb_build_object(
    'entries',
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', rank,
        'display_name', display_name,
        'total_mantras', total_mantras,
        'total_coins', total_coins,
        'badge', badge,
        'is_you', is_you
      ) order by rank)
      from page_entries
    ), '[]'::jsonb),
    'total',
    (select count(*) from search_matches),
    'top',
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', rank,
        'display_name', display_name,
        'total_mantras', total_mantras,
        'total_coins', total_coins,
        'badge', badge,
        'is_you', is_you
      ) order by rank)
      from top_entries
    ), '[]'::jsonb),
    'you',
    (
      select jsonb_build_object(
        'rank', rank,
        'display_name', display_name,
        'total_mantras', total_mantras,
        'total_coins', total_coins,
        'badge', badge,
        'is_you', is_you
      )
      from public_entries
      where is_you
      limit 1
    ),
    'viewer_opted_in',
    coalesce((
      select profile.leaderboard_opt_in
      from public.profiles as profile
      where profile.id = (select auth.uid())
    ), false),
    'you_matches_search',
    coalesce((
      select coalesce(btrim(p_search), '') = ''
        or display_name ilike '%' || left(btrim(p_search), 100) || '%'
      from public_entries
      where is_you
      limit 1
    ), false)
  );
$$;

revoke all on function public.get_leaderboard_snapshot(text, integer, integer) from public;
grant execute on function public.get_leaderboard_snapshot(text, integer, integer) to anon, authenticated;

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
