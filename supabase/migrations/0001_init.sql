-- Movie Club schema
-- All reads and writes go through the Next.js server using the service-role key.
-- Row Level Security is ON with no policies, so the public anon key can't read or write anything directly.

create extension if not exists pgcrypto;

-- People ---------------------------------------------------------------
create table public.members (
  id              uuid primary key default gen_random_uuid(),
  auth_user_id    uuid unique references auth.users(id) on delete set null,
  email           text unique check (email = lower(email)),   -- always stored lowercase; matched exactly
  display_name    text not null,
  role            text not null default 'friend' check (role in ('founder', 'friend')),
  is_admin        boolean not null default false,
  color           text,               -- founders get a fixed accent colour
  rotation_order  int,                -- founders only: 1, 2, 3 (pick order)
  created_at      timestamptz not null default now()
);

create table public.invite_codes (
  code        text primary key,
  created_by  uuid references public.members(id) on delete set null,
  max_uses    int not null default 25,
  uses        int not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Movies & schedule ----------------------------------------------------
create table public.movies (
  id               uuid primary key default gen_random_uuid(),
  title            text not null,
  release_date     date,
  runtime_minutes  int,
  genre            text,
  tmdb_id          int,
  poster_path      text,
  wikipedia_url    text,
  picked_by        uuid references public.members(id) on delete set null,
  starts_on        date not null unique,
  ends_on          date not null,
  slate_year       int not null,
  revealed_at      timestamptz,
  reveal_reason    text check (reveal_reason in ('all_founders', 'window_closed')),
  created_at       timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index movies_slate_year_idx on public.movies (slate_year);

-- Scores ---------------------------------------------------------------
-- A row is created when someone marks a movie watched; the category columns fill in when they score.
create table public.scores (
  id             uuid primary key default gen_random_uuid(),
  movie_id       uuid not null references public.movies(id) on delete cascade,
  member_id      uuid not null references public.members(id) on delete cascade,
  story          numeric(3,1) check (story between 0 and 10),
  acting         numeric(3,1) check (acting between 0 and 10),
  cinematography numeric(3,1) check (cinematography between 0 and 10),
  direction      numeric(3,1) check (direction between 0 and 10),
  script         numeric(3,1) check (script between 0 and 10),
  pacing         numeric(3,1) check (pacing between 0 and 10),
  sound          numeric(3,1) check (sound between 0 and 10),
  character      numeric(3,1) check (character between 0 and 10),
  entertainment  numeric(3,1) check (entertainment between 0 and 10),
  weighted numeric(5,2) generated always as (
    round((story * 0.20 + acting * 0.15 + cinematography * 0.10 + direction * 0.20 + script * 0.10
         + pacing * 0.05 + sound * 0.05 + character * 0.10 + entertainment * 0.05) * 10, 2)
  ) stored,
  writeup        text check (char_length(writeup) <= 500),
  watched_at     timestamptz,
  submitted_at   timestamptz,          -- null until "Lock in"
  is_late        boolean not null default false,   -- submitted after the movie was revealed
  is_historical  boolean not null default false,   -- imported from the old spreadsheet
  updated_at     timestamptz not null default now(),
  unique (movie_id, member_id)
);
create index scores_movie_idx on public.scores (movie_id);

-- Who has seen which reveal animation (so it plays once per person)
create table public.reveal_views (
  member_id  uuid not null references public.members(id) on delete cascade,
  movie_id   uuid not null references public.movies(id) on delete cascade,
  seen_at    timestamptz not null default now(),
  primary key (member_id, movie_id)
);

-- Yearly picks -----------------------------------------------------------
create table public.slates (
  slate_year   int primary key,
  revealed_at  timestamptz
);

create table public.picks (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null references public.members(id) on delete cascade,
  slate_year       int not null,
  slot             int not null check (slot between 1 and 8),
  title            text not null default '',
  genre            text,
  runtime_minutes  int,
  release_date     date,
  wikipedia_url    text,
  tmdb_id          int,
  poster_path      text,
  updated_at       timestamptz not null default now(),
  unique (member_id, slate_year, slot)
);

create table public.slate_submissions (
  slate_year    int not null,
  member_id     uuid not null references public.members(id) on delete cascade,
  submitted_at  timestamptz not null default now(),
  primary key (slate_year, member_id)
);

create table public.slate_views (
  member_id   uuid not null references public.members(id) on delete cascade,
  slate_year  int not null,
  seen_at     timestamptz not null default now(),
  primary key (member_id, slate_year)
);

-- Lock everything down: only the service role (used by the server) can touch these tables.
alter table public.members           enable row level security;
alter table public.invite_codes      enable row level security;
alter table public.movies            enable row level security;
alter table public.scores            enable row level security;
alter table public.reveal_views      enable row level security;
alter table public.slates            enable row level security;
alter table public.picks             enable row level security;
alter table public.slate_submissions enable row level security;
alter table public.slate_views       enable row level security;
