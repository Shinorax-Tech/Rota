-- Audit fixes (December 2026). Safe to run again.
--
-- 1. Only admins can change who is an admin. Before this, any member could make
--    themselves admin through the API (the app never offered it, but the rule allowed it).
-- 2. Only the apartment's creator can hand the apartment to someone else.
-- 3. Members can't move a membership row to another flat or person.
-- Database functions (delete account, delete apartment) run as the owner and are not affected.

create or replace function public.guard_member_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then
    if new.apartment_id is distinct from old.apartment_id or new.user_id is distinct from old.user_id then
      raise exception 'Memberships can''t be moved';
    end if;
    if new.role is distinct from old.role and not is_flat_admin(old.apartment_id) then
      raise exception 'Only admins can change who is admin';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_member_update on public.apartment_members;
create trigger guard_member_update before update on public.apartment_members
  for each row execute function public.guard_member_update();

create or replace function public.guard_apartment_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and new.admin_id is distinct from old.admin_id and old.admin_id is distinct from rota_uid() then
    raise exception 'Only the creator can hand the apartment over';
  end if;
  return new;
end $$;

drop trigger if exists guard_apartment_update on public.apartments;
create trigger guard_apartment_update before update on public.apartments
  for each row execute function public.guard_apartment_update();

-- The API never needs these; TRUNCATE in particular ignores row rules
revoke truncate, references, trigger on public.users, public.apartments, public.apartment_members,
  public.join_requests, public.flat_items, public.flat_extras from anon, authenticated;
