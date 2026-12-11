-- Run after schema.sql and schema_2.sql.
-- Stores college enquiries and Premium waitlist signups.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  lead_type text not null check (lead_type in ('college','premium')),
  contact_name text not null,
  email text not null,
  organization text,
  student_count text,
  message text,
  created_at timestamptz not null default now()
);

alter table public.leads enable row level security;
revoke all on table public.leads from anon, authenticated;
grant insert on table public.leads to service_role;
