-- Backfill accounts created before the profile trigger existed.
insert into public.profiles (id, display_name, birth_date)
select
  u.id,
  left(coalesce(nullif(u.raw_user_meta_data->>'display_name', ''), split_part(u.email, '@', 1)), 40),
  coalesce(nullif(u.raw_user_meta_data->>'birth_date', '')::date, current_date - interval '18 years')
from auth.users u
on conflict (id) do nothing;

-- Original starter content for local MVP testing.
insert into public.editions (id, title, description, category, age_rating, status)
values (
  '11111111-1111-4111-8111-111111111111',
  'Casos Improváveis',
  'Mistérios cotidianos com explicações inesperadas.',
  'Mistério', 14, 'published'
)
on conflict (id) do update set status = 'published';

insert into public.cards (id, edition_id, card_number, title, prompt, solution, sort_order, active)
values
  ('21111111-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111',1,'A luz da varanda','Todas as noites, Lia apagava todas as luzes antes de dormir, menos a da varanda. Naquela noite, apagou também a varanda e salvou uma vida. O que aconteceu?','A luz atraía mariposas que serviam de alimento para um morcego preso na tela. Ao apagar a luz, Lia percebeu o animal debatendo-se no escuro e conseguiu libertá-lo.',1,true),
  ('21111111-1111-4111-8111-111111111112','11111111-1111-4111-8111-111111111111',2,'O café intacto','Caio pediu um café, esperou dez minutos sem tocá-lo, agradeceu ao garçom e foi embora satisfeito. Por quê?','Caio era técnico de manutenção. Ele aguardava para confirmar se a mesa recém-consertada permanecia estável com uma xícara cheia sobre ela.',2,true),
  ('21111111-1111-4111-8111-111111111113','11111111-1111-4111-8111-111111111111',3,'Três passos','Ao entrar em casa, Joana deu exatamente três passos, parou e chamou a polícia. Nada parecia fora do lugar. O que ela percebeu?','Joana era cega e sempre deixava um tapete-guia até a parede. No terceiro passo, o tapete terminava antes do habitual: alguém o havia deslocado ao entrar.',3,true),
  ('21111111-1111-4111-8111-111111111114','11111111-1111-4111-8111-111111111111',4,'A fotografia vazia','Uma fotógrafa passou a tarde esperando uma praça ficar vazia. Quando finalmente todos foram embora, ela desistiu da foto. Por quê?','Ela fotografaria a sombra coletiva durante um eclipse parcial. Quando a praça esvaziou, o fenômeno já havia terminado.',4,true),
  ('21111111-1111-4111-8111-111111111115','11111111-1111-4111-8111-111111111111',5,'O bilhete molhado','Um bilhete completamente molhado provou que Renato dizia a verdade, embora nenhuma palavra pudesse ser lida. Como?','O bilhete era uma senha de papel hidrossensível entregue seco na entrada de uma piscina. Estar molhado comprovava que Renato havia passado pela área aquática.',5,true)
on conflict (id) do nothing;

-- Card solutions must never be selectable directly by regular players.
drop policy if exists "cards readable without solution restriction via view" on public.cards;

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
    v_code := upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
    exit when not exists(select 1 from rooms where code=v_code);
  end loop;
  insert into rooms(code,host_id,edition_id,narrator_mode,fixed_narrator_id,status,adult_confirmed)
  values(v_code,auth.uid(),p_edition_id,p_mode,case when p_mode='fixed' then auth.uid() end,'playing',v_age<18 or true)
  returning * into v_room;
  insert into room_members(room_id,user_id) values(v_room.id,auth.uid());
  select id into v_card from cards where edition_id=p_edition_id and active order by sort_order,card_number limit 1;
  if v_card is null then raise exception 'edition_empty'; end if;
  insert into rounds(room_id,card_id,narrator_id) values(v_room.id,v_card,auth.uid());
  return jsonb_build_object('id',v_room.id,'code',v_room.code);
end $$;

create or replace function public.join_game_room(p_code text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_room public.rooms;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_room from rooms where code=upper(trim(p_code)) and status<>'closed';
  if v_room.id is null then raise exception 'room_not_found'; end if;
  if exists(select 1 from editions where id=v_room.edition_id and age_rating=18)
     and not exists(select 1 from profiles where id=auth.uid() and birth_date <= current_date-interval '18 years') then
    raise exception 'age_restricted';
  end if;
  insert into room_members(room_id,user_id) values(v_room.id,auth.uid())
  on conflict(room_id,user_id) do update set left_at=null,joined_at=now();
  return v_room.id;
end $$;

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
    'round',case when v_round.id is null then null else jsonb_build_object('id',v_round.id,'status',v_round.status,'narratorId',v_round.narrator_id,'card',jsonb_build_object('id',v_card.id,'number',v_card.card_number,'title',v_card.title,'prompt',v_card.prompt,'solution',case when v_round.narrator_id=auth.uid() or v_round.status='revealed' then v_card.solution else null end)) end
  );
end $$;

grant execute on function public.create_game_room(uuid,public.narrator_mode) to authenticated;
grant execute on function public.join_game_room(text) to authenticated;
grant execute on function public.get_game_room(uuid) to authenticated;
