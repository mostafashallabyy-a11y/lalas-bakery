-- ============================================================
-- Lala's Bakery — 0042: security hardening
-- ============================================================
-- Closes four issues found in the security audit:
--   1) A staff member could change their own profiles.branch_id and then read
--      another branch's orders. The profile guard now locks branch_id.
--   2) promote_first_manager() was executable by anon/authenticated. It is now
--      callable only from a direct DB/SQL-editor session (no JWT), as intended
--      for first-time bootstrap.
--   3) brand_whatsapp_number was meant to be public but anon could only read
--      instapay_number, so fetchBrandWhatsapp() always returned "".
--   4) The legacy anon INSERT policy on the private payment-proofs bucket is no
--      longer used by the app (no client uploads proofs any more). Removed.
--
-- Idempotent. RLS stays on. No service_role. New migration only.
-- ============================================================
begin;

-- ---- 1) profiles: branch assignment is manager-controlled ----
create or replace function public.enforce_profile_guard() returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  if auth.uid() is not null then
    if coalesce(is_manager(), false) then
      new.email := old.email; -- email is managed by auth
      return new;
    end if;
    -- self-edit: only full_name may change; role/branch/active are admin-only
    new.role := old.role;
    new.is_active := old.is_active;
    new.email := old.email;
    new.branch_id := old.branch_id;
    return new;
  end if;
  return new; -- no JWT == direct DB/definer context
end $fn$;

-- ---- 2) bootstrap RPC is not reachable from the public API ----
revoke execute on function public.promote_first_manager(citext) from public;
revoke execute on function public.promote_first_manager(citext) from anon, authenticated;

-- ---- 3) public settings: instapay number + brand WhatsApp ----
drop policy if exists settings_read_public on public.settings;
create policy settings_read_public on public.settings for select
  to anon, authenticated
  using (key in ('instapay_number', 'brand_whatsapp_number'));

-- ---- 4) retire the unused anon upload policy on payment-proofs ----
drop policy if exists storage_payment_proofs_insert on storage.objects;

commit;
