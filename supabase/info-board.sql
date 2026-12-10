-- Rota flat info board: Wi-Fi, landlord and Hausmeister contacts, quiet hours and other notes.
-- Entries live in flat_extras under col = 'info', so they get the same members-only rules
-- as shopping and money (lockdown.sql), live updates, and move with the flat if its ID changes.
-- This only lets flat_extras accept 'info'. It keeps every other allowed value, including any
-- that another feature added. Safe to run again.

do $$
declare
  c record;
  cols text[] := array['swaps', 'reactions', 'shopping', 'expenses', 'prefs'];
begin
  -- Collect the values the current col check allows, then drop that check
  for c in
    select conname, pg_get_constraintdef(oid) as def
    from pg_constraint
    where conrelid = 'public.flat_extras'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ~ '\mcol\M' and pg_get_constraintdef(oid) !~ 'pg_column_size'
  loop
    cols := cols || array(select m[1] from regexp_matches(c.def, '''([^'']+)''', 'g') m);
    execute format('alter table public.flat_extras drop constraint %I', c.conname);
  end loop;
  execute format('alter table public.flat_extras add constraint flat_extras_col_check check (col in (%s))',
    (select string_agg(quote_literal(v), ', ' order by v) from (select distinct unnest(cols || array['info']) v) x));
end $$;
