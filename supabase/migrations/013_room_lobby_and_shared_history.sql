-- Select the first card only after the host has gathered the group.
-- Apply after 012_o_ultimo_detalhe.sql and before deploying the updated client.
begin;
alter table public.rooms add column exhausted boolean not null default false;
alter table public.rooms add column allow_seen boolean not null default false;

-- Fix projects where pgcrypto functions live outside the restricted function search_path.
create or replace function public.create_game_room(p_edition_id uuid, p_mode public.narrator_mode)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_room public.rooms; v_card uuid; v_code text; v_age smallint;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists(select 1 from profiles where id=auth.uid()) then raise exception 'profile_missing'; end if;
  select age_rating into v_age from editions where id=p_edition_id and status='published';
  if v_age is null then raise exception 'edition_unavailable'; end if;
  if v_age=18 and not exists(select 1 from profiles where id=auth.uid() and birth_date <= current_date - interval '18 years') then raise exception 'age_restricted'; end if;

  loop
    -- gen_random_uuid is available natively on current PostgreSQL versions.
    v_code := upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
    exit when not exists(select 1 from rooms where code=v_code);
  end loop;

  insert into rooms(code,host_id,edition_id,narrator_mode,fixed_narrator_id,status,adult_confirmed)
  values(v_code,auth.uid(),p_edition_id,p_mode,case when p_mode='fixed' then auth.uid() end,'lobby',true)
  returning * into v_room;

  insert into room_members(room_id,user_id) values(v_room.id,auth.uid());
  select id into v_card from cards where edition_id=p_edition_id and active order by sort_order,card_number limit 1;
  if v_card is null then raise exception 'edition_empty'; end if;


  return jsonb_build_object('id',v_room.id,'code',v_room.code);
end $$;


create or replace function public.get_game_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_room public.rooms; v_round public.rounds; v_card public.cards; v_members jsonb;
begin
  if not public.is_room_member(p_room_id) then raise exception 'not_allowed'; end if;
  select * into v_room from rooms where id=p_room_id;
  select * into v_round from rounds where room_id=p_room_id and ended_at is null order by started_at desc limit 1;
  select * into v_card from cards where id=v_round.card_id;
  if v_round.id is not null and (v_round.narrator_id=auth.uid() or v_round.status='revealed') then
    insert into user_card_progress(user_id,card_id,reason,room_id) values(auth.uid(),v_round.card_id,'narrated_skip',p_room_id) on conflict do nothing;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'avatarUrl',p.avatar_url,'joinedAt',m.joined_at,'isHost',p.id=v_room.host_id) order by m.joined_at),'[]'::jsonb)
    into v_members from room_members m join profiles p on p.id=m.user_id where m.room_id=p_room_id and m.left_at is null;
  return jsonb_build_object(
    'id',v_room.id,'code',v_room.code,'mode',v_room.narrator_mode,'hostId',v_room.host_id,'status',v_room.status,'exhausted',v_room.exhausted,'allowSeen',v_room.allow_seen,
    'edition',(select jsonb_build_object('id',e.id,'title',e.title,'ageRating',e.age_rating) from editions e where e.id=v_room.edition_id),
    'members',v_members,
    'round',case when v_round.id is null then null else jsonb_build_object('id',v_round.id,'status',v_round.status,'narratorId',v_round.narrator_id,'card',jsonb_build_object('id',v_card.id,'number',v_card.card_number,'title',v_card.title,'prompt',v_card.prompt,'frontColor',v_card.front_color,'backColor',v_card.back_color,'solution',case when v_round.narrator_id=auth.uid() or v_round.status='revealed' then v_card.solution else null end)) end
  );
end $$;


create or replace function public.finish_round(target_round uuid, action text, selected_winner uuid default null)
returns uuid language plpgsql security definer set search_path=public as $$
declare r rounds; rm rooms; next_card uuid; next_narrator uuid;
begin
  select * into rm from rooms where id=(select room_id from rounds where id=target_round) for update;
  select * into r from rounds where id=target_round and ended_at is null for update;
  if auth.uid() is null or r.id is null or r.narrator_id <> auth.uid() or not is_room_member(r.room_id) then raise exception 'not_allowed'; end if;
  select * into rm from rooms where id=r.room_id for update;
  if selected_winner is not null and not exists(select 1 from room_members where room_id=rm.id and user_id=selected_winner and left_at is null) then raise exception 'invalid_winner'; end if;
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
  select c.id into next_card from cards c where c.edition_id=rm.edition_id and c.active and not exists(select 1 from rounds played where played.room_id=rm.id and played.card_id=c.id) and (rm.allow_seen or not exists(
    select 1 from room_members m join user_card_progress p on p.user_id=m.user_id and p.card_id=c.id where m.room_id=rm.id and m.left_at is null
  )) order by random() limit 1;
  if next_card is null then
    update rooms set status='lobby',exhausted=true,allow_seen=false,updated_at=now() where id=rm.id;
    return null;
  end if;
  insert into rounds(room_id,card_id,narrator_id) values(rm.id,next_card,next_narrator) returning id into target_round;
  update rooms set status='playing',updated_at=now() where id=rm.id; return target_round;
end $$;


create or replace function public.join_game_room(p_code text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_room public.rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_room from rooms where code=upper(trim(p_code)) and status<>'closed' for update;
  if v_room.id is null then raise exception 'room_not_found'; end if;
  if exists(select 1 from editions where id=v_room.edition_id and age_rating=18)
     and not exists(select 1 from profiles where id=auth.uid() and birth_date <= current_date-interval '18 years') then
    raise exception 'age_restricted';
  end if;
  if v_room.status='playing' then
    if exists(select 1 from room_members where room_id=v_room.id and user_id=auth.uid() and left_at is null) then return v_room.id; end if;
    raise exception 'room_already_started';
  end if;
  insert into room_members(room_id,user_id) values(v_room.id,auth.uid())
  on conflict(room_id,user_id) do update set left_at=null,joined_at=now();
  return v_room.id;
end $$;


create or replace function public.start_game_room(p_room_id uuid, p_members uuid[], p_allow_seen boolean default false)
returns jsonb language plpgsql security definer set search_path=public as $$
declare rm rooms; next_card uuid; current_members uuid[];
begin
  select * into rm from rooms where id=p_room_id for update;
  if auth.uid() is null or rm.id is null or rm.host_id<>auth.uid() or not is_room_member(p_room_id) then raise exception 'not_allowed'; end if;
  if rm.status<>'lobby' then raise exception 'room_already_started'; end if;
  select array_agg(user_id order by user_id) into current_members from room_members where room_id=rm.id and left_at is null;
  if cardinality(current_members)<2 then raise exception 'waiting_for_players'; end if;
  if p_members is null or current_members is distinct from (select array_agg(id order by id) from unnest(p_members) id) then raise exception 'members_changed'; end if;
  if not exists(select 1 from cards where edition_id=rm.edition_id and active) then raise exception 'edition_empty'; end if;
  select c.id into next_card from cards c
  where c.edition_id=rm.edition_id and c.active
    and not exists(select 1 from rounds r where r.room_id=rm.id and r.card_id=c.id)
    and not exists(select 1 from user_card_progress p where p.user_id=any(current_members) and p.card_id=c.id)
  order by random() limit 1;
  if next_card is null and not coalesce(p_allow_seen,false) then
    update rooms set exhausted=true,updated_at=now() where id=rm.id;
    return jsonb_build_object('status','exhausted');
  end if;
  if next_card is null then
    -- Prefer cards not yet played in this room; repeats require explicit host consent.
    select c.id into next_card from cards c where c.edition_id=rm.edition_id and c.active
    order by exists(select 1 from rounds r where r.room_id=rm.id and r.card_id=c.id),random() limit 1;
  end if;
  insert into rounds(room_id,card_id,narrator_id) values(rm.id,next_card,rm.host_id);
  update rooms set status='playing',exhausted=false,allow_seen=coalesce(p_allow_seen,false),updated_at=now() where id=rm.id;
  return jsonb_build_object('status','playing');
end $$;

-- Preserve knowledge from previous rounds whose narrators already received solutions.
insert into user_card_progress(user_id,card_id,reason,room_id)
select distinct on (narrator_id,card_id) narrator_id,card_id,'narrated_skip',room_id
from rounds order by narrator_id,card_id,started_at
on conflict(user_id,card_id) do nothing;

-- Membership and room transitions must go through the serialized RPCs.
drop policy if exists "self joins" on public.room_members;
drop policy if exists "self leaves" on public.room_members;
drop policy if exists "host updates rooms" on public.rooms;
drop policy if exists "users create rooms" on public.rooms;
revoke all on function public.start_game_room(uuid,uuid[],boolean) from public,anon;
grant execute on function public.start_game_room(uuid,uuid[],boolean) to authenticated;
notify pgrst, 'reload schema';
commit;
