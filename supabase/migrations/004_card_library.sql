create or replace function public.list_library_cards(p_edition_id uuid)
returns table(id uuid, card_number integer, title text, prompt text, completed boolean)
language sql stable security definer set search_path=public as $$
  select c.id, c.card_number, c.title, c.prompt,
    exists(select 1 from user_card_progress p where p.user_id=auth.uid() and p.card_id=c.id) as completed
  from cards c
  join editions e on e.id=c.edition_id
  where auth.uid() is not null and c.edition_id=p_edition_id and c.active and e.status='published'
    and (e.age_rating<18 or exists(select 1 from profiles pr where pr.id=auth.uid() and pr.birth_date<=current_date-interval '18 years'))
  order by c.sort_order,c.card_number
$$;

create or replace function public.reveal_library_card(p_card_id uuid)
returns text language plpgsql security definer set search_path=public as $$
declare v_solution text; v_age smallint;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select c.solution,e.age_rating into v_solution,v_age from cards c join editions e on e.id=c.edition_id
    where c.id=p_card_id and c.active and e.status='published';
  if v_solution is null then raise exception 'card_unavailable'; end if;
  if v_age=18 and not exists(select 1 from profiles where id=auth.uid() and birth_date<=current_date-interval '18 years') then
    raise exception 'age_restricted';
  end if;
  insert into user_card_progress(user_id,card_id,reason) values(auth.uid(),p_card_id,'solved')
    on conflict(user_id,card_id) do nothing;
  return v_solution;
end $$;

grant execute on function public.list_library_cards(uuid) to authenticated;
grant execute on function public.reveal_library_card(uuid) to authenticated;
notify pgrst, 'reload schema';
