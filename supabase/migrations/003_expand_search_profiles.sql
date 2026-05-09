alter table public.profiles
add column if not exists expand_search boolean not null default false;

