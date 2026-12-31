-- Helm: every table the app needs, for a brand-new Supabase project.
-- Run this first in the Supabase SQL Editor, then pgvector.sql, integrations.sql,
-- security.sql and workspaces.sql, in that order. Safe to re-run: it only adds.
begin;

create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  description text,
  created_at  timestamptz default now()
);

create table if not exists public.users (
  id           uuid primary key default gen_random_uuid(),   -- same id as auth.users
  name         text not null,
  email        text not null unique,
  slack_handle text,
  role         text default 'employee',                      -- employee, manager or vp
  manager_id   uuid references public.users(id) on delete set null,
  created_at   timestamptz default now()
);

create table if not exists public.meetings (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  date            timestamptz default now(),
  source_type     text default 'upload',
  recording_url   text,
  transcript_text text,
  summary         text,
  project_id      uuid references public.projects(id),
  created_at      timestamptz default now()
);

create table if not exists public.items (
  id                       uuid primary key default gen_random_uuid(),
  meeting_id               uuid not null references public.meetings(id) on delete cascade,
  project_id               uuid not null references public.projects(id),
  type                     text not null,                    -- action_item or decision
  text                     text not null,
  owner                    text,
  owner_id                 uuid references public.users(id) on delete set null,
  owner_email              text,
  deadline_raw             text,
  deadline_iso             date,
  status                   text default 'open',              -- open, in_progress, at_risk, blocked, done
  depends_on               uuid[],
  dependency_hints         text[],
  supersedes_id            uuid references public.items(id) on delete set null,
  supersedes_hint          text,
  trust_score              real,
  review_state             text default 'auto',              -- auto, pending_review or quarantined
  review_reason            text,
  source_quote             text,
  source_timestamp         real,
  enkrypt_checks           jsonb,                            -- result of every check on this item
  followup_sent_at         timestamptz,
  completed_after_followup boolean default false,
  created_at               timestamptz default now()
);
create index if not exists items_project_idx on public.items (project_id);
create index if not exists items_meeting_idx on public.items (meeting_id);

create table if not exists public.contradictions (
  id          uuid primary key default gen_random_uuid(),
  item_a_id   uuid not null references public.items(id) on delete cascade,
  item_b_id   uuid not null references public.items(id) on delete cascade,
  description text,
  detected_at timestamptz default now()
);

create table if not exists public.escalation_logs (          -- follow-ups waiting for a yes
  id              uuid primary key default gen_random_uuid(),
  item_id         uuid not null references public.items(id) on delete cascade,
  tier            integer default 1,
  drafted_text    text not null,
  status          text default 'pending',
  policy_passed   boolean default true,
  run_id          text,
  workflow_run_id text,
  created_at      timestamptz default now(),
  resolved_at     timestamptz
);

create table if not exists public.rooms (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid references public.projects(id),
  jitsi_room_name text not null,
  title           text,
  scheduled_time  timestamptz,
  status          text default 'scheduled' check (status in ('scheduled', 'live', 'ended')),
  meeting_id      uuid references public.meetings(id) on delete set null,
  created_by      uuid references public.users(id) on delete set null,
  created_at      timestamptz default now()
);

create table if not exists public.channels (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id),
  name       text not null,
  is_dm      boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.channel_members (
  channel_id uuid references public.channels(id) on delete cascade,
  user_id    uuid references public.users(id) on delete cascade,
  primary key (channel_id, user_id)
);

create table if not exists public.messages (
  id         uuid primary key default gen_random_uuid(),
  channel_id uuid references public.channels(id) on delete cascade,
  sender_id  uuid references public.users(id) on delete set null,
  text       text not null,
  created_at timestamptz default now()
);
-- Live chat: send new messages to open browsers.
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object or undefined_object then null;
end $$;

create table if not exists public.documents (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid references public.projects(id),
  name        text not null,
  file_url    text,
  uploaded_by uuid references public.users(id) on delete set null,
  uploaded_at timestamptz default now()
);

create table if not exists public.reports (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid references public.projects(id),
  week_start         date not null,
  week_end           date not null,
  meetings_count     integer default 0,
  tasks_completed    integer default 0,
  tasks_pending      integer default 0,
  major_decisions    jsonb default '[]',
  meeting_roi_scores jsonb default '[]',
  created_at         timestamptz default now()
);

create table if not exists public.project_briefs (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid references public.projects(id),
  brief_text    text not null,
  generated_at  timestamptz default now(),
  sources_count integer default 0
);

create table if not exists public.reminders (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid references public.items(id) on delete cascade,
  user_id    uuid references public.users(id) on delete cascade,
  remind_at  timestamptz not null,
  message    text,
  sent       boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.owner_profiles (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid unique references public.users(id) on delete cascade,
  avg_close_time_tier1 double precision,
  preferred_channel    text,
  false_atrisk_rate    double precision,
  needs_tier2_rate     double precision,
  updated_at           timestamptz default now()
);

create table if not exists public.adaptive_thresholds (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid references public.users(id) on delete cascade,
  item_type    text,
  at_risk_days integer default 3,
  silence_days integer default 5,
  locked       boolean default false,
  updated_at   timestamptz default now()
);

create table if not exists public.audit_logs (
  id             uuid primary key default gen_random_uuid(),
  change_type    text not null,
  entity         text not null,
  old_value      jsonb,
  new_value      jsonb,
  driving_signal text,
  triggered_by   text default 'system',
  created_at     timestamptz default now()
);

commit;
