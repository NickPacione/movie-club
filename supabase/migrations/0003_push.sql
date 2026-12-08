-- Push notifications
create table if not exists public.push_subscriptions (
  endpoint    text primary key,
  member_id   uuid not null references public.members(id) on delete cascade,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_member_idx on public.push_subscriptions (member_id);

-- Small key/value store (holds the app's own push keys, created automatically)
create table if not exists public.app_settings (
  key    text primary key,
  value  text not null
);

-- Makes sure each "window started" / "reveal ready" notification goes out only once
create table if not exists public.notification_log (
  key      text primary key,
  sent_at  timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.app_settings       enable row level security;
alter table public.notification_log   enable row level security;
