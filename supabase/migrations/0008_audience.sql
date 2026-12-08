-- Audience demographics: verified Instagram insights, vendor estimates, and the benchmark that
-- measures how far each estimate source is from verified numbers. Safe to run more than once.
--
-- Shares are fractions (0–1). Breakdowns are stored as totals only, never per-follower records.
--   gender: {"female": 0.62, "male": 0.38}
--   age:    {"13-17": 0.05, "18-24": 0.48, "25-34": 0.31, "35-44": 0.11, "45+": 0.05}
--   cities / states / countries: [{"name": "Mumbai", "share": 0.31}, ...]

create table if not exists audience_demographics (
  id uuid primary key default gen_random_uuid(),
  talent_id uuid not null references talent_profiles (id) on delete cascade,
  account_id uuid references social_accounts (id) on delete cascade,
  -- instagram_insights: the creator's own follower_demographics through Instagram Login
  -- vendor: a bought estimate (vendor names it)
  source text not null check (source in ('instagram_insights', 'vendor')),
  vendor text,
  -- people behind the numbers: followers for insights, sampled profiles for a vendor
  sample_size int,
  gender jsonb not null default '{}',
  age jsonb not null default '{}',
  cities jsonb not null default '[]',
  states jsonb not null default '[]',
  countries jsonb not null default '[]',
  captured_at timestamptz not null default now(),
  check (source <> 'vendor' or vendor is not null),
  -- one row per creator, source and vendor (Postgres 15+)
  unique nulls not distinct (talent_id, source, vendor)
);

alter table audience_demographics enable row level security;

-- Creators read their own; staff who can see the talent read theirs. Writes come from the server
-- (service role) only: the insights sync and the vendor import.
drop policy if exists audience_read on audience_demographics;
create policy audience_read on audience_demographics for select to authenticated using (can_see_talent(talent_id));

-- One row per benchmark run and source: the model scored leave-one-out against verified creators,
-- or a vendor scored against the same creators. The estimator reads the latest row per source to
-- size its margins of error.
create table if not exists audience_benchmarks (
  id bigint generated always as identity primary key,
  run_at timestamptz not null default now(),
  source text not null check (source in ('model', 'vendor')),
  vendor text,
  model_version text,
  n int not null,               -- verified creators scored
  coverage numeric(5, 4),       -- share of verified creators the source returned
  gender_pp numeric(6, 2),      -- mean gap in the female share, percentage points
  age_pp numeric(6, 2),         -- mean gap per age bucket, percentage points
  city_top5 numeric(5, 4),      -- share of the true top 5 cities named in the estimate's top 5
  details jsonb not null default '{}'
);
create index if not exists audience_benchmarks_latest on audience_benchmarks (source, vendor, run_at desc);

alter table audience_benchmarks enable row level security;
drop policy if exists audience_benchmarks_read on audience_benchmarks;
create policy audience_benchmarks_read on audience_benchmarks for select to authenticated using (has_platform_perm('talent.view'));
