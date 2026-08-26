create or replace function public.list_editor_cards(p_edition_id uuid)
returns table(id uuid, edition_id uuid, card_number integer, title text, prompt text, solution text, sort_order integer, active boolean)
language plpgsql stable security definer set search_path=public as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  return query select c.id,c.edition_id,c.card_number,c.title,c.prompt,c.solution,c.sort_order,c.active
    from cards c where c.edition_id=p_edition_id order by c.sort_order,c.card_number;
end $$;
grant execute on function public.list_editor_cards(uuid) to authenticated;
notify pgrst, 'reload schema';
