-- Cedi Ledger Pro: private encrypted cloud ledger storage.
-- Run this file once in Supabase SQL Editor as the project owner.
-- The browser never receives a service-role key. RLS binds every row to auth.uid().

create table if not exists public.cedi_user_ledgers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_payload jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.cedi_user_ledgers enable row level security;
revoke all on table public.cedi_user_ledgers from anon, authenticated;
grant select, insert, update on table public.cedi_user_ledgers to authenticated;

drop policy if exists "read own encrypted ledger" on public.cedi_user_ledgers;
create policy "read own encrypted ledger"
  on public.cedi_user_ledgers for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "insert own encrypted ledger" on public.cedi_user_ledgers;
create policy "insert own encrypted ledger"
  on public.cedi_user_ledgers for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "update own encrypted ledger" on public.cedi_user_ledgers;
create policy "update own encrypted ledger"
  on public.cedi_user_ledgers for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Atomic compare-and-swap prevents an older device snapshot silently replacing
-- a newer one. Payload encryption is performed client-side before this RPC.
create or replace function public.cedi_save_my_ledger(
  p_encrypted_payload jsonb,
  p_expected_revision bigint
) returns table(revision bigint, updated_at timestamptz)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_revision bigint;
  v_updated timestamptz;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_encrypted_payload is null or jsonb_typeof(p_encrypted_payload) <> 'object' then
    raise exception 'Encrypted payload must be a JSON object' using errcode = '22023';
  end if;
  if p_expected_revision = 0 then
    insert into public.cedi_user_ledgers(user_id, encrypted_payload, revision)
      values (v_user, p_encrypted_payload, 1)
      on conflict (user_id) do nothing
      returning cedi_user_ledgers.revision, cedi_user_ledgers.updated_at
        into v_revision, v_updated;
    if v_revision is null then
      raise exception 'Cloud ledger already exists; pull before saving' using errcode = '40001';
    end if;
  else
    update public.cedi_user_ledgers
       set encrypted_payload = p_encrypted_payload,
           revision = cedi_user_ledgers.revision + 1,
           updated_at = now()
     where user_id = v_user and cedi_user_ledgers.revision = p_expected_revision
     returning cedi_user_ledgers.revision, cedi_user_ledgers.updated_at
       into v_revision, v_updated;
    if v_revision is null then
      raise exception 'Cloud ledger changed on another device; pull and resolve before saving' using errcode = '40001';
    end if;
  end if;
  return query select v_revision, v_updated;
end;
$$;

revoke all on function public.cedi_save_my_ledger(jsonb, bigint) from public, anon;
grant execute on function public.cedi_save_my_ledger(jsonb, bigint) to authenticated;
