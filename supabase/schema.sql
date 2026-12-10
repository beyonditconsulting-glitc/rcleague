-- RC League leaderboard schema.
-- Run this once in your Supabase project's SQL editor (Project > SQL Editor > New query),
-- then paste your project URL + anon key into js/supabase-config.js.

create table if not exists public.leaderboard (
  id uuid primary key default gen_random_uuid(),
  player_name text not null check (char_length(player_name) between 1 and 20),
  score integer not null check (score >= 0 and score <= 999),
  opponent_score integer not null default 0 check (opponent_score >= 0 and opponent_score <= 999),
  car_id text not null,
  car_brand text not null,
  car_model text not null,
  photo_url text,
  created_at timestamptz not null default now()
);

create index if not exists leaderboard_score_idx on public.leaderboard (score desc, created_at asc);

alter table public.leaderboard enable row level security;

-- Anyone (anon key) may read the leaderboard.
create policy "Public read access" on public.leaderboard
  for select using (true);

-- Anyone (anon key) may insert their own result. No update/delete policy exists,
-- so rows can never be edited or removed through the anon key once posted.
create policy "Public insert access" on public.leaderboard
  for insert with check (
    char_length(player_name) between 1 and 20
    and score between 0 and 999
  );

-- Storage bucket for leaderboard profile photos (public read, 1MB cap, images only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set
  file_size_limit = 1048576,
  allowed_mime_types = array['image/png','image/jpeg','image/webp'];

create policy "Public read avatars" on storage.objects
  for select using (bucket_id = 'avatars');

create policy "Public upload avatars" on storage.objects
  for insert with check (bucket_id = 'avatars');
