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
  values(v_code,auth.uid(),p_edition_id,p_mode,case when p_mode='fixed' then auth.uid() end,'playing',true)
  returning * into v_room;

  insert into room_members(room_id,user_id) values(v_room.id,auth.uid());
  select id into v_card from cards where edition_id=p_edition_id and active order by sort_order,card_number limit 1;
  if v_card is null then raise exception 'edition_empty'; end if;
  insert into rounds(room_id,card_id,narrator_id) values(v_room.id,v_card,auth.uid());

  return jsonb_build_object('id',v_room.id,'code',v_room.code);
end $$;

grant execute on function public.create_game_room(uuid,public.narrator_mode) to authenticated;
notify pgrst, 'reload schema';
