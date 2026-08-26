alter table public.cards add column if not exists front_color text not null default '#e9e1d3' check(front_color ~ '^#[0-9A-Fa-f]{6}$');
alter table public.cards add column if not exists back_color text not null default '#a9362d' check(back_color ~ '^#[0-9A-Fa-f]{6}$');

drop function if exists public.list_editor_cards(uuid);
create function public.list_editor_cards(p_edition_id uuid)
returns table(id uuid, edition_id uuid, card_number integer, title text, prompt text, solution text, sort_order integer, active boolean, front_color text, back_color text)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  return query select c.id,c.edition_id,c.card_number,c.title,c.prompt,c.solution,c.sort_order,c.active,c.front_color,c.back_color
    from cards c where c.edition_id=p_edition_id order by c.sort_order,c.card_number;
end $$;

drop function if exists public.list_library_cards(uuid);
create function public.list_library_cards(p_edition_id uuid)
returns table(id uuid, card_number integer, title text, prompt text, completed boolean, front_color text, back_color text)
language sql stable security definer set search_path=public as $$
  select c.id,c.card_number,c.title,c.prompt,
    exists(select 1 from user_card_progress p where p.user_id=auth.uid() and p.card_id=c.id),c.front_color,c.back_color
  from cards c join editions e on e.id=c.edition_id
  where auth.uid() is not null and c.edition_id=p_edition_id and c.active and e.status='published'
    and (e.age_rating<18 or exists(select 1 from profiles pr where pr.id=auth.uid() and pr.birth_date<=current_date-interval '18 years'))
  order by c.sort_order,c.card_number
$$;

grant execute on function public.list_editor_cards(uuid) to authenticated;
grant execute on function public.list_library_cards(uuid) to authenticated;

create or replace function public.get_game_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_room public.rooms; v_round public.rounds; v_card public.cards; v_members jsonb;
begin
  if not public.is_room_member(p_room_id) then raise exception 'not_allowed'; end if;
  select * into v_room from rooms where id=p_room_id;
  select * into v_round from rounds where room_id=p_room_id and ended_at is null order by started_at desc limit 1;
  select * into v_card from cards where id=v_round.card_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'avatarUrl',p.avatar_url,'joinedAt',m.joined_at,'isHost',p.id=v_room.host_id) order by m.joined_at),'[]'::jsonb)
    into v_members from room_members m join profiles p on p.id=m.user_id where m.room_id=p_room_id and m.left_at is null;
  return jsonb_build_object(
    'id',v_room.id,'code',v_room.code,'mode',v_room.narrator_mode,'hostId',v_room.host_id,
    'edition',(select jsonb_build_object('id',e.id,'title',e.title,'ageRating',e.age_rating) from editions e where e.id=v_room.edition_id),
    'members',v_members,
    'round',case when v_round.id is null then null else jsonb_build_object('id',v_round.id,'status',v_round.status,'narratorId',v_round.narrator_id,'card',jsonb_build_object('id',v_card.id,'number',v_card.card_number,'title',v_card.title,'prompt',v_card.prompt,'frontColor',v_card.front_color,'backColor',v_card.back_color,'solution',case when v_round.narrator_id=auth.uid() or v_round.status='revealed' then v_card.solution else null end)) end
  );
end $$;

grant execute on function public.get_game_room(uuid) to authenticated;
notify pgrst, 'reload schema';
