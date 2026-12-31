-- Helm: separate workspaces, the demo workspace and connected tools.
-- Run once in the Supabase SQL Editor, AFTER deploying the matching app code
-- and after security.sql. Safe to re-run. Nothing is deleted: every existing
-- person, meeting and task stays in the workspace it is in today.
begin;

-- 1. Workspaces ----------------------------------------------------------------
alter table public.projects
  add column if not exists invite_code   text,
  add column if not exists is_demo       boolean not null default false,
  add column if not exists demo_reset_at timestamptz,
  add column if not exists demo_ai_points int not null default 0,
  add column if not exists created_by    uuid;
update public.projects set invite_code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) where invite_code is null;
alter table public.projects alter column invite_code set default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
alter table public.projects alter column invite_code set not null;
create unique index if not exists projects_invite_code_idx on public.projects (invite_code);

-- 2. Every row knows its workspace ---------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['users', 'escalation_logs', 'contradictions', 'item_embeddings', 'reminders', 'audit_logs',
                           'adaptive_thresholds', 'owner_profiles', 'channel_members', 'messages'] loop
    execute format('alter table public.%I add column if not exists project_id uuid references public.projects(id) on delete cascade', t);
    execute format('create index if not exists %I on public.%I (project_id)', t || '_project_idx', t);
  end loop;
end $$;

-- Rows from before workspaces belong to the first one.
do $$
declare
  first_ws uuid := (select id from public.projects where not is_demo order by created_at limit 1);
  t text;
begin
  update public.escalation_logs x set project_id = i.project_id from public.items i where x.project_id is null and i.id = x.item_id;
  update public.contradictions  x set project_id = i.project_id from public.items i where x.project_id is null and i.id = x.item_a_id;
  update public.item_embeddings x set project_id = i.project_id from public.items i where x.project_id is null and i.id = x.item_id;
  update public.reminders       x set project_id = i.project_id from public.items i where x.project_id is null and i.id = x.item_id;
  update public.channels set project_id = first_ws where project_id is null;
  update public.meetings set project_id = first_ws where project_id is null;
  update public.rooms    set project_id = first_ws where project_id is null;
  update public.channel_members x set project_id = c.project_id from public.channels c where x.project_id is null and c.id = x.channel_id;
  update public.messages        x set project_id = c.project_id from public.channels c where x.project_id is null and c.id = x.channel_id;
  foreach t in array array['users', 'audit_logs', 'adaptive_thresholds', 'owner_profiles'] loop
    execute format('update public.%I set project_id = $1 where project_id is null', t) using first_ws;
  end loop;
end $$;

-- A child row always takes the workspace of its parent, whatever was sent.
create or replace function public.inherit_workspace() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  if tg_table_name in ('escalation_logs', 'item_embeddings', 'reminders') then
    select project_id into p from public.items where id = new.item_id;
  elsif tg_table_name = 'contradictions' then
    select project_id into p from public.items where id = new.item_a_id;
  else
    select project_id into p from public.channels where id = new.channel_id;
  end if;
  new.project_id := coalesce(p, new.project_id);
  return new;
end $$;
revoke all on function public.inherit_workspace() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['escalation_logs', 'item_embeddings', 'reminders', 'contradictions', 'channel_members', 'messages'] loop
    execute format('drop trigger if exists inherit_workspace on public.%I', t);
    execute format('create trigger inherit_workspace before insert on public.%I for each row execute function public.inherit_workspace()', t);
  end loop;
end $$;

-- 3. Connected tools -----------------------------------------------------------
alter table public.integration_configs
  add column if not exists secret   text,
  add column if not exists settings jsonb not null default '{}'::jsonb;
create unique index if not exists integration_configs_one_per_tool on public.integration_configs (workspace_id, lower(tool));
alter table public.items add column if not exists external_links jsonb not null default '{}'::jsonb;

-- 4. Who is asking -------------------------------------------------------------
create or replace function public.my_workspace() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.project_id from public.users u where u.id = auth.uid();
$$;

create or replace function public.in_demo() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_demo from public.users u join public.projects p on p.id = u.project_id where u.id = auth.uid()), false);
$$;

create or replace function public.can_access_channel(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.channels c
    where c.id = cid and c.project_id = public.my_workspace()
      and (
        exists (select 1 from public.channel_members m where m.channel_id = cid and m.user_id = auth.uid())
        or (coalesce(c.is_dm, false) = false and not exists (select 1 from public.channel_members m where m.channel_id = cid))
      )
  );
$$;

-- Counts what the shared demo spends on AI. False when a round is used up.
create or replace function public.spend_demo_points(points int, cap int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.projects set demo_ai_points = demo_ai_points + points
  where is_demo and demo_ai_points + points <= cap;
  return found;
end $$;
revoke all on function public.spend_demo_points(int, int) from public, anon, authenticated;
grant execute on function public.spend_demo_points(int, int) to service_role;

revoke all on function public.my_workspace() from public, anon;
revoke all on function public.in_demo() from public, anon;
grant execute on function public.my_workspace() to authenticated, service_role;
grant execute on function public.in_demo() to authenticated, service_role;

-- 5. Rules: signed-in people only ever see their own workspace -----------------
do $$
declare t text;
begin
  foreach t in array array['items', 'meetings', 'contradictions', 'users', 'rooms'] loop
    execute format('drop policy if exists members_read on public.%I', t);
    execute format('create policy members_read on public.%I for select to authenticated using (project_id = (select public.my_workspace()))', t);
  end loop;
end $$;
drop policy if exists members_read on public.projects;
create policy members_read on public.projects for select to authenticated using (id = (select public.my_workspace()));

drop policy if exists members_update on public.items;
create policy members_update on public.items for update to authenticated
  using (project_id = (select public.my_workspace())) with check (project_id = (select public.my_workspace()));

drop policy if exists leads_read on public.escalation_logs;
create policy leads_read on public.escalation_logs for select to authenticated
  using (public.is_lead() and project_id = (select public.my_workspace()));

drop policy if exists leads_delete on public.channels;
create policy leads_delete on public.channels for delete to authenticated
  using (public.is_lead() and public.can_access_channel(id) and not public.in_demo());

drop policy if exists leads_update on public.projects;
create policy leads_update on public.projects for update to authenticated
  using (public.is_lead() and id = (select public.my_workspace()) and not public.in_demo())
  with check (id = (select public.my_workspace()));

drop policy if exists leads_update on public.users;
create policy leads_update on public.users for update to authenticated
  using (public.is_lead() and project_id = (select public.my_workspace()) and not public.in_demo())
  with check (project_id = (select public.my_workspace()));
drop policy if exists leads_delete on public.users;
create policy leads_delete on public.users for delete to authenticated
  using (public.is_lead() and id <> auth.uid() and project_id = (select public.my_workspace()) and not public.in_demo());

-- Leads may rename the workspace and change roles, nothing else on these tables.
revoke insert, update on public.projects from authenticated;
grant update (name, description) on public.projects to authenticated;
revoke insert, update on public.users from authenticated;
grant update (role, manager_id) on public.users to authenticated;

commit;

-- 6. Check: should show no people without a workspace.
select p.name, p.is_demo, (select count(*) from public.users u where u.project_id = p.id) as people,
       (select count(*) from public.items i where i.project_id = p.id) as items
from public.projects p
union all
select 'NO WORKSPACE', null, count(*), 0 from public.users where project_id is null;
