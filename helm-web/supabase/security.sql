-- Do not run this again after workspaces.sql: it would bring back rules that let
-- people see other workspaces. If you did, run workspaces.sql once more.
-- Helm: database access rules (row-level security).
-- Run once in the Supabase SQL Editor, AFTER deploying the matching app code.
-- Safe to re-run. Changes permissions only; no rows are changed or deleted.
--
-- Before this file, the public browser key could read every user, message and
-- transcript. After it:
--   not signed in     -> nothing
--   signed-in member  -> workspace data, own DMs/private channels, can move task status
--   team lead         -> also edits tasks, roles and workspace, sees the approval queue
--   server (service)  -> unchanged, bypasses these rules
begin;

-- 1. Helper functions ---------------------------------------------------------
create or replace function public.is_lead() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.users u
    where u.id = auth.uid() and u.role in ('manager', 'vp', 'admin')
  );
$$;

create or replace function public.can_access_channel(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.channel_members m where m.channel_id = cid and m.user_id = auth.uid())
      or exists (
        select 1 from public.channels c
        where c.id = cid and coalesce(c.is_dm, false) = false
          and not exists (select 1 from public.channel_members m where m.channel_id = cid)
      );
$$;

revoke all on function public.is_lead() from public, anon;
revoke all on function public.can_access_channel(uuid) from public, anon;
grant execute on function public.is_lead() to authenticated, service_role;
grant execute on function public.can_access_channel(uuid) to authenticated, service_role;

-- 2. Turn RLS on everywhere and drop old policies, so nothing permissive is left
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
    execute format('revoke all on public.%I from anon', r.tablename);
  end loop;
  for r in select tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- 3. Rules for signed-in users. Tables not named here are server-only. ---------
create policy members_read on public.items          for select to authenticated using (true);
create policy members_read on public.meetings       for select to authenticated using (true);
create policy members_read on public.contradictions for select to authenticated using (true);
create policy members_read on public.projects       for select to authenticated using (true);
create policy members_read on public.users          for select to authenticated using (true);
create policy members_read on public.rooms          for select to authenticated using (true);

create policy members_update on public.items for update to authenticated using (true) with check (true);

create policy visible_channels on public.channels        for select to authenticated using (public.can_access_channel(id));
create policy visible_members  on public.channel_members for select to authenticated using (public.can_access_channel(channel_id));
create policy visible_messages on public.messages        for select to authenticated using (public.can_access_channel(channel_id));
create policy leads_delete     on public.channels        for delete to authenticated
  using (public.is_lead() and public.can_access_channel(id));

create policy leads_read   on public.escalation_logs for select to authenticated using (public.is_lead());
create policy leads_update on public.projects        for update to authenticated using (public.is_lead()) with check (public.is_lead());
create policy leads_update on public.users           for update to authenticated using (public.is_lead()) with check (public.is_lead());
create policy leads_delete on public.users           for delete to authenticated using (public.is_lead() and id <> auth.uid());

-- 4. Column rules RLS cannot express ------------------------------------------
-- Members may only move a task's status. Nobody can edit the evidence
-- (quote, trust score, review state) from the browser, not even a lead.
create or replace function public.guard_item_update() returns trigger
language plpgsql set search_path = '' as $$
declare allowed text[] := array['status'];
begin
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;
  if public.is_lead() then
    allowed := allowed || array['text', 'owner', 'deadline_raw', 'deadline_iso'];
  end if;
  if (to_jsonb(new) - allowed) is distinct from (to_jsonb(old) - allowed) then
    raise exception 'You do not have permission to change these fields' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists guard_item_update on public.items;
create trigger guard_item_update before update on public.items
  for each row execute function public.guard_item_update();

commit;

-- 5. Check: every row should say rls_on = true
select tablename, rowsecurity as rls_on from pg_tables where schemaname = 'public' order by 1;
