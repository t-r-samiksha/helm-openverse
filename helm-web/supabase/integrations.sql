-- Helm: settings for the Integrations page.
-- Run once in the Supabase SQL Editor. Safe to re-run; changes no existing data.
begin;

create table if not exists public.integration_configs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.projects(id) on delete cascade,
  tool text not null,
  project_key text,
  type_map jsonb not null default '{}'::jsonb,
  priority_map jsonb not null default '{}'::jsonb,
  field_map jsonb not null default '{}'::jsonb,
  health_status text,
  last_sync_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists integration_configs_workspace on public.integration_configs (workspace_id);

-- Only Helm's server may read or write it; browsers go through the lead-only API.
alter table public.integration_configs enable row level security;
revoke all on public.integration_configs from anon, authenticated;
grant all on public.integration_configs to service_role;

commit;

-- Lets Helm see the new table straight away.
notify pgrst, 'reload schema';
