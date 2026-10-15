begin;
alter table public.rounds add column if not exists narrator_left_at timestamptz;

create or replace function public.get_game_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_room rooms; v_round rounds; v_card cards; v_members jsonb;
begin
  if not public.is_room_member(p_room_id) then raise exception 'not_allowed'; end if;
  select * into v_room from rooms where id=p_room_id;
  select * into v_round from rounds where room_id=p_room_id and ended_at is null order by started_at desc limit 1;
  select * into v_card from cards where id=v_round.card_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'avatarUrl',p.avatar_url,'joinedAt',m.joined_at,'isHost',p.id=v_room.host_id) order by m.joined_at),'[]'::jsonb)
    into v_members from room_members m join profiles p on p.id=m.user_id where m.room_id=p_room_id and m.left_at is null;
  return jsonb_build_object('id',v_room.id,'code',v_room.code,'mode',v_room.narrator_mode,'hostId',v_room.host_id,'status',v_room.status,'exhausted',v_room.exhausted,'allowSeen',v_room.allow_seen,
    'edition',(select jsonb_build_object('id',e.id,'title',e.title,'ageRating',e.age_rating) from editions e where e.id=v_room.edition_id),'members',v_members,
    'round',case when v_round.id is null then null else jsonb_build_object('id',v_round.id,'status',v_round.status,'narratorId',v_round.narrator_id,'narratorName',(select display_name from profiles where id=v_round.narrator_id),'narratorLeftAt',v_round.narrator_left_at,
      'card',jsonb_build_object('id',v_card.id,'number',v_card.card_number,'title',v_card.title,'prompt',v_card.prompt,'frontColor',v_card.front_color,'backColor',v_card.back_color,'solution',case when v_round.narrator_id=auth.uid() or v_round.status='revealed' then v_card.solution else null end)) end);
end $$;

create or replace function public.mark_round_solution_seen(p_round_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_round rounds;
begin
  select * into v_round from rounds where id=p_round_id and ended_at is null;
  if auth.uid() is null or v_round.narrator_id<>auth.uid() or not is_room_member(v_round.room_id) then raise exception 'not_allowed'; end if;
  insert into user_card_progress(user_id,card_id,reason,room_id) values(auth.uid(),v_round.card_id,'narrated_skip',v_round.room_id) on conflict(user_id,card_id) do nothing;
end $$;

create or replace function public.leave_game_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_round rounds; v_name text; v_seen boolean := false;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform 1 from rooms where id=p_room_id for update;
  select p.display_name into v_name from room_members m join profiles p on p.id=m.user_id where m.room_id=p_room_id and m.user_id=auth.uid() and m.left_at is null;
  if v_name is null then return jsonb_build_object('left',false); end if;
  select * into v_round from rounds where room_id=p_room_id and ended_at is null for update;
  if v_round.id is not null and v_round.narrator_id=auth.uid() then
    select exists(select 1 from user_card_progress where user_id=auth.uid() and card_id=v_round.card_id) into v_seen;
    update rounds set status='paused',narrator_left_at=now(),version=version+1 where id=v_round.id;
  end if;
  update room_members set left_at=now() where room_id=p_room_id and user_id=auth.uid();
  return jsonb_build_object('left',true,'name',v_name,'wasNarrator',v_round.narrator_id=auth.uid(),'sawSolution',v_seen);
end $$;

create or replace function public.join_game_room(p_code text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_room rooms; v_round rounds;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_room from rooms where code=upper(trim(p_code)) and status<>'closed' for update;
  if v_room.id is null then raise exception 'room_not_found'; end if;
  if exists(select 1 from editions where id=v_room.edition_id and age_rating=18) and not exists(select 1 from profiles where id=auth.uid() and birth_date<=current_date-interval '18 years') then raise exception 'age_restricted'; end if;
  insert into room_members(room_id,user_id) values(v_room.id,auth.uid()) on conflict(room_id,user_id) do update set left_at=null,joined_at=now();
  select * into v_round from rounds where room_id=v_room.id and ended_at is null for update;
  if v_round.narrator_id=auth.uid() and v_round.status='paused' and v_round.narrator_left_at>now()-interval '30 seconds' then
    update rounds set status='playing',narrator_left_at=null,version=version+1 where id=v_round.id;
  end if;
  return v_room.id;
end $$;

create or replace function public.resolve_departed_narrator(p_room_id uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_room rooms; v_round rounds; v_next_narrator uuid; v_next_card uuid; v_result uuid; v_seen boolean;
begin
  if not public.is_room_member(p_room_id) then raise exception 'not_allowed'; end if;
  select * into v_room from rooms where id=p_room_id for update;
  select * into v_round from rounds where room_id=p_room_id and ended_at is null for update;
  if v_round.id is null or v_round.status<>'paused' or v_round.narrator_left_at is null then return v_round.id; end if;
  if v_round.narrator_left_at>now()-interval '30 seconds' then return v_round.id; end if;
  select user_id into v_next_narrator from room_members where room_id=p_room_id and left_at is null and user_id<>v_round.narrator_id order by random() limit 1;
  if v_next_narrator is null then return v_round.id; end if;
  select exists(select 1 from user_card_progress where user_id=v_round.narrator_id and card_id=v_round.card_id) into v_seen;
  if not v_seen then
    update rounds set narrator_id=v_next_narrator,status='playing',narrator_left_at=null,version=version+1 where id=v_round.id;
    return v_round.id;
  end if;
  update rounds set ended_at=now(),version=version+1 where id=v_round.id;
  select c.id into v_next_card from cards c where c.edition_id=v_room.edition_id and c.active and not exists(select 1 from rounds played where played.room_id=p_room_id and played.card_id=c.id)
    and (v_room.allow_seen or not exists(select 1 from room_members m join user_card_progress p on p.user_id=m.user_id and p.card_id=c.id where m.room_id=p_room_id and m.left_at is null)) order by random() limit 1;
  if v_next_card is null then update rooms set status='lobby',exhausted=true,allow_seen=false,updated_at=now() where id=p_room_id; return null; end if;
  insert into rounds(room_id,card_id,narrator_id) values(p_room_id,v_next_card,v_next_narrator) returning id into v_result;
  return v_result;
end $$;

revoke all on function public.mark_round_solution_seen(uuid) from public,anon;
revoke all on function public.leave_game_room(uuid) from public,anon;
revoke all on function public.resolve_departed_narrator(uuid) from public,anon;
grant execute on function public.mark_round_solution_seen(uuid) to authenticated;
grant execute on function public.leave_game_room(uuid) to authenticated;
grant execute on function public.resolve_departed_narrator(uuid) to authenticated;
grant execute on function public.join_game_room(text) to authenticated;
notify pgrst, 'reload schema';
commit;
