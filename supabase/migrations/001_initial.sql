create extension if not exists pgcrypto;

create type public.narrator_mode as enum ('rotation','host','fixed','winner');
create type public.round_status as enum ('playing','revealed','paused','exhausted');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  avatar_url text,
  birth_date date not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.editions (
  id uuid primary key default gen_random_uuid(), title text not null, description text not null,
  cover_url text, category text not null, age_rating smallint not null default 0 check(age_rating between 0 and 18),
  status text not null default 'draft' check(status in ('draft','published','archived')), created_at timestamptz not null default now()
);
create table public.cards (
  id uuid primary key default gen_random_uuid(), edition_id uuid not null references public.editions on delete cascade,
  card_number integer not null, title text not null, prompt text not null, solution text not null,
  sort_order integer not null default 0, active boolean not null default true, unique(edition_id,card_number)
);
create table public.rooms (
  id uuid primary key default gen_random_uuid(), code text not null unique check(code ~ '^[A-Z0-9]{6}$'),
  host_id uuid not null references public.profiles, edition_id uuid not null references public.editions,
  narrator_mode public.narrator_mode not null, fixed_narrator_id uuid references public.profiles,
  status text not null default 'lobby' check(status in ('lobby','playing','closed')), adult_confirmed boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.room_members (
  room_id uuid references public.rooms on delete cascade, user_id uuid references public.profiles on delete cascade,
  joined_at timestamptz not null default now(), left_at timestamptz, primary key(room_id,user_id)
);
create table public.rounds (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references public.rooms on delete cascade,
  card_id uuid not null references public.cards, narrator_id uuid not null references public.profiles,
  status public.round_status not null default 'playing', winner_id uuid references public.profiles,
  version integer not null default 1, started_at timestamptz not null default now(), ended_at timestamptz
);
create unique index one_open_round_per_room on public.rounds(room_id) where ended_at is null;
create table public.messages (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references public.rooms on delete cascade,
  user_id uuid not null references public.profiles, body text not null check(char_length(body) between 1 and 1000), created_at timestamptz not null default now()
);
create table public.notes (
  room_id uuid references public.rooms on delete cascade, user_id uuid references public.profiles on delete cascade,
  card_id uuid references public.cards on delete cascade, body text not null default '', updated_at timestamptz not null default now(),
  primary key(room_id,user_id,card_id)
);
create table public.user_card_progress (
  user_id uuid references public.profiles on delete cascade, card_id uuid references public.cards on delete cascade,
  reason text not null check(reason in ('solved','narrated_skip')), completed_at timestamptz not null default now(),
  room_id uuid references public.rooms on delete set null, primary key(user_id,card_id)
);

create or replace function public.is_room_member(wanted_room uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from room_members where room_id=wanted_room and user_id=auth.uid() and left_at is null)
$$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select is_admin from profiles where id=auth.uid()),false)
$$;

alter table profiles enable row level security; alter table editions enable row level security; alter table cards enable row level security;
alter table rooms enable row level security; alter table room_members enable row level security; alter table rounds enable row level security;
alter table messages enable row level security; alter table notes enable row level security; alter table user_card_progress enable row level security;
create policy "profiles readable authenticated" on profiles for select to authenticated using(true);
create policy "profile owns update" on profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid() and is_admin=(select p.is_admin from profiles p where p.id=auth.uid()));
create policy "published editions readable" on editions for select to authenticated using(status='published' or is_admin());
create policy "admins manage editions" on editions for all to authenticated using(is_admin()) with check(is_admin());
create policy "cards readable without solution restriction via view" on cards for select to authenticated using(active and exists(select 1 from editions e where e.id=edition_id and (e.status='published' or is_admin())));
create policy "admins manage cards" on cards for all to authenticated using(is_admin()) with check(is_admin());
create policy "members read rooms" on rooms for select to authenticated using(is_room_member(id) or host_id=auth.uid());
create policy "users create rooms" on rooms for insert to authenticated with check(host_id=auth.uid());
create policy "host updates rooms" on rooms for update to authenticated using(host_id=auth.uid());
create policy "members read membership" on room_members for select to authenticated using(is_room_member(room_id));
create policy "self joins" on room_members for insert to authenticated with check(user_id=auth.uid());
create policy "self leaves" on room_members for update to authenticated using(user_id=auth.uid());
create policy "members read rounds" on rounds for select to authenticated using(is_room_member(room_id));
create policy "members read chat" on messages for select to authenticated using(is_room_member(room_id));
create policy "members send chat" on messages for insert to authenticated with check(user_id=auth.uid() and is_room_member(room_id));
create policy "private notes" on notes for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and is_room_member(room_id));
create policy "own progress read" on user_card_progress for select to authenticated using(user_id=auth.uid());

create or replace function public.finish_round(target_round uuid, action text, selected_winner uuid default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare r rounds; rm rooms; next_card uuid; next_narrator uuid;
begin
  select * into r from rounds where id=target_round and ended_at is null for update;
  if r.id is null or r.narrator_id <> auth.uid() then raise exception 'not_allowed'; end if;
  select * into rm from rooms where id=r.room_id for update;
  if action='solved' then
    insert into user_card_progress(user_id,card_id,reason,room_id)
      select user_id,r.card_id,'solved',r.room_id from room_members where room_id=r.room_id and left_at is null on conflict do nothing;
  elsif action='skip' then
    insert into user_card_progress values(auth.uid(),r.card_id,'narrated_skip',now(),r.room_id) on conflict do nothing;
  else raise exception 'invalid_action'; end if;
  update rounds set status=case when action='solved' then 'revealed'::round_status else status end,
    winner_id=selected_winner, ended_at=now(), version=version+1 where id=r.id;
  next_narrator := case rm.narrator_mode when 'host' then rm.host_id when 'fixed' then coalesce(rm.fixed_narrator_id,rm.host_id)
    when 'winner' then coalesce(selected_winner,r.narrator_id) else coalesce((select user_id from room_members where room_id=rm.id and left_at is null and joined_at>(select joined_at from room_members where room_id=rm.id and user_id=r.narrator_id) order by joined_at limit 1),(select user_id from room_members where room_id=rm.id and left_at is null order by joined_at limit 1)) end;
  select c.id into next_card from cards c where c.edition_id=rm.edition_id and c.active and not exists(
    select 1 from room_members m join user_card_progress p on p.user_id=m.user_id and p.card_id=c.id where m.room_id=rm.id and m.left_at is null
  ) order by random() limit 1;
  if next_card is null then return null; end if;
  insert into rounds(room_id,card_id,narrator_id) values(rm.id,next_card,next_narrator) returning id into target_round;
  update rooms set status='playing',updated_at=now() where id=rm.id; return target_round;
end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,display_name,birth_date) values(new.id,coalesce(new.raw_user_meta_data->>'display_name',split_part(new.email,'@',1)),coalesce((new.raw_user_meta_data->>'birth_date')::date,current_date-interval '18 years')); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

insert into storage.buckets(id,name,public) values('edition-covers','edition-covers',true) on conflict do nothing;
create policy "public covers" on storage.objects for select using(bucket_id='edition-covers');
create policy "admins upload covers" on storage.objects for all to authenticated using(bucket_id='edition-covers' and public.is_admin()) with check(bucket_id='edition-covers' and public.is_admin());

alter publication supabase_realtime add table rooms,room_members,rounds,messages;
