alter table public.editions
  add column if not exists card_front_color text not null default '#e9e1d3'
  check (card_front_color ~ '^#[0-9A-Fa-f]{6}$');

alter table public.editions
  add column if not exists card_back_color text not null default '#a9362d'
  check (card_back_color ~ '^#[0-9A-Fa-f]{6}$');

update public.editions e
set card_front_color = coalesce((
      select c.front_color from public.cards c
      where c.edition_id=e.id order by c.sort_order,c.card_number limit 1
    ), e.card_front_color),
    card_back_color = coalesce((
      select c.back_color from public.cards c
      where c.edition_id=e.id order by c.sort_order,c.card_number limit 1
    ), e.card_back_color);

drop function if exists public.list_library_cards(uuid);
create function public.list_library_cards(p_edition_id uuid)
returns table(id uuid, card_number integer, title text, prompt text, completed boolean, front_color text, back_color text)
language sql stable security definer set search_path=public as $$
  select c.id,c.card_number,c.title,c.prompt,
    exists(select 1 from user_card_progress p where p.user_id=auth.uid() and p.card_id=c.id),
    e.card_front_color,e.card_back_color
  from cards c join editions e on e.id=c.edition_id
  where auth.uid() is not null and c.edition_id=p_edition_id and c.active and e.status='published'
    and (e.age_rating<18 or exists(select 1 from profiles pr where pr.id=auth.uid() and pr.birth_date<=current_date-interval '18 years'))
  order by c.sort_order,c.card_number
$$;

grant execute on function public.list_library_cards(uuid) to authenticated;

create or replace function public.get_game_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_room public.rooms; v_round public.rounds; v_card public.cards; v_members jsonb; v_edition public.editions;
begin
  if not public.is_room_member(p_room_id) then raise exception 'not_allowed'; end if;
  select * into v_room from rooms where id=p_room_id;
  select * into v_edition from editions where id=v_room.edition_id;
  select * into v_round from rounds where room_id=p_room_id and ended_at is null order by started_at desc limit 1;
  select * into v_card from cards where id=v_round.card_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'avatarUrl',p.avatar_url,'joinedAt',m.joined_at,'isHost',p.id=v_room.host_id) order by m.joined_at),'[]'::jsonb)
    into v_members from room_members m join profiles p on p.id=m.user_id where m.room_id=p_room_id and m.left_at is null;
  return jsonb_build_object(
    'id',v_room.id,'code',v_room.code,'mode',v_room.narrator_mode,'hostId',v_room.host_id,
    'edition',jsonb_build_object('id',v_edition.id,'title',v_edition.title,'ageRating',v_edition.age_rating),
    'members',v_members,
    'round',case when v_round.id is null then null else jsonb_build_object('id',v_round.id,'status',v_round.status,'narratorId',v_round.narrator_id,'card',jsonb_build_object('id',v_card.id,'number',v_card.card_number,'title',v_card.title,'prompt',v_card.prompt,'frontColor',v_edition.card_front_color,'backColor',v_edition.card_back_color,'solution',case when v_round.narrator_id=auth.uid() or v_round.status='revealed' then v_card.solution else null end)) end
  );
end $$;

grant execute on function public.get_game_room(uuid) to authenticated;
notify pgrst, 'reload schema';
