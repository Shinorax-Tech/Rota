-- Rota: when someone leaves the flat (or is removed, or deletes their account), their
-- one-off tasks that aren't done yet are split across the flatmates who stay, in turn by
-- date, so nobody gets them all. People who are home come first; if everyone is away,
-- everyone shares. Chore rotations work as before. Safe to run more than once.
-- Needs membership.sql first. Paste into Supabase > SQL Editor and press Run.

create or replace function public.rota_drop_member(p_flat text, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare heirs uuid[]; t record; i int := 0;
begin
  delete from apartment_members where apartment_id = p_flat and user_id = p_user;

  -- Chore rotations: take them out (the rota already skipped them, so no turn moves)
  update flat_items
     set data = jsonb_set(data, '{rotation}', coalesce(
           (select jsonb_agg(e) from jsonb_array_elements(data->'rotation') e where e #>> '{}' <> p_user::text),
           '[]'::jsonb)),
         updated_at = now()
   where flat = p_flat and col = 'chores' and data->'rotation' ? p_user::text;

  -- One-off tasks not done yet: share them out between the flatmates who stay
  select array_agg(user_id order by away, joined_at) into heirs
    from apartment_members where apartment_id = p_flat
     and (not away or not exists (select 1 from apartment_members where apartment_id = p_flat and not away));
  if heirs is not null then
    for t in select id from flat_items
              where flat = p_flat and col = 'tasks' and data->>'assignee' = p_user::text
                and coalesce((data->>'done')::boolean, false) = false
              order by data->>'date', id loop
      update flat_items
         set data = jsonb_set(data, '{assignee}', to_jsonb(heirs[1 + i % array_length(heirs, 1)]::text)),
             updated_at = now()
       where flat = p_flat and col = 'tasks' and id = t.id;
      i := i + 1;
    end loop;
  end if;

  -- Their open swap requests are cancelled
  update flat_extras
     set data = data || jsonb_build_object('status', 'cancelled', 'answeredAt', (extract(epoch from now()) * 1000)::bigint),
         updated_at = now()
   where flat = p_flat and col = 'swaps' and data->>'status' = 'pending'
     and (data->>'from' = p_user::text or data->>'to' = p_user::text);
end $$;
revoke all on function public.rota_drop_member(text, uuid) from public, anon, authenticated;

-- Check: should say ok
select 'leaving shares out one-off tasks' as check,
  case when pg_get_functiondef('public.rota_drop_member(text,uuid)'::regprocedure) like '%heirs%' then 'ok' else 'MISSING' end as result;
