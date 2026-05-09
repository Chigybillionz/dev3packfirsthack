create extension if not exists pgcrypto;

create table if not exists public.profiles (
  wallet_address text primary key,
  display_name text,
  bio text not null default '',
  skills text[] not null default '{}',
  portfolio_links text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_wallet_lowercase check (wallet_address = lower(wallet_address)),
  constraint profiles_wallet_format check (wallet_address ~ '^0x[a-f0-9]{40}$')
);

create table if not exists public.bounties (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'bountycaster',
  external_id text not null,
  title text not null,
  description text not null,
  reward_amount numeric(12, 2),
  reward_token text not null default 'USD',
  platform text not null default 'Bountycaster',
  url text,
  status text not null default 'open',
  skills text[] not null default '{}',
  tags text[] not null default '{}',
  due_at timestamptz,
  raw jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bounties_source_external_unique unique (source, external_id)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  profile_wallet_address text not null references public.profiles(wallet_address) on delete cascade,
  bounty_id uuid not null references public.bounties(id) on delete cascade,
  ai_match_score integer not null check (ai_match_score between 1 and 100),
  vibe_check text not null default 'AI Fit',
  ai_pitch text not null,
  reasoning text,
  status text not null default 'ready',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint matches_profile_bounty_unique unique (profile_wallet_address, bounty_id)
);

create index if not exists bounties_status_reward_idx
  on public.bounties (status, reward_amount desc nulls last);

create index if not exists bounties_tags_gin_idx
  on public.bounties using gin (tags);

create index if not exists profiles_skills_gin_idx
  on public.profiles using gin (skills);

create index if not exists matches_score_idx
  on public.matches (ai_match_score desc, created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_profiles_updated_at on public.profiles;
create trigger touch_profiles_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

drop trigger if exists touch_bounties_updated_at on public.bounties;
create trigger touch_bounties_updated_at
before update on public.bounties
for each row execute function public.touch_updated_at();

drop trigger if exists touch_matches_updated_at on public.matches;
create trigger touch_matches_updated_at
before update on public.matches
for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.bounties enable row level security;
alter table public.matches enable row level security;

drop policy if exists "Hackathon profiles are readable" on public.profiles;
create policy "Hackathon profiles are readable"
on public.profiles for select
using (true);

drop policy if exists "Hackathon profiles can be inserted" on public.profiles;
create policy "Hackathon profiles can be inserted"
on public.profiles for insert
with check (true);

drop policy if exists "Hackathon profiles can be updated" on public.profiles;
create policy "Hackathon profiles can be updated"
on public.profiles for update
using (true)
with check (true);

drop policy if exists "Bounties are readable" on public.bounties;
create policy "Bounties are readable"
on public.bounties for select
using (true);

drop policy if exists "Matches are readable" on public.matches;
create policy "Matches are readable"
on public.matches for select
using (true);

create or replace view public.matched_bounties as
select
  m.id as match_id,
  m.profile_wallet_address,
  m.ai_match_score,
  m.vibe_check,
  m.ai_pitch,
  m.reasoning,
  m.status as match_status,
  m.created_at as matched_at,
  b.id as bounty_id,
  b.title,
  b.description,
  b.reward_amount,
  b.reward_token,
  b.platform,
  b.url,
  b.tags,
  b.skills,
  b.status as bounty_status
from public.matches m
join public.bounties b on b.id = m.bounty_id;

