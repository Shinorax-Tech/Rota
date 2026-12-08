-- Invite links need approval too (December 2026). Safe to run again.
-- Before: anyone with the apartment ID could add themselves as a member.
-- After:  only the creator adds themselves (when creating the flat), and admins add
--         people who have a pending join request. Run AFTER the app update is live.
drop policy if exists "members add" on public.apartment_members;
create policy "members add" on public.apartment_members for insert to authenticated with check (
  -- is_flat_admin reads apartments past the read rule, so the creator can add themselves
  -- before they are a member (a plain subquery here broke Create apartment once)
  (user_id = rota_uid() and role = 'admin' and is_flat_admin(apartment_id))
  or (is_flat_admin(apartment_id) and exists (
        select 1 from join_requests r
        where r.apartment_id = apartment_members.apartment_id and r.user_id = apartment_members.user_id and r.status = 'pending'))
);
