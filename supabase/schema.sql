create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null, name text, college text,
  role text not null default 'student' check (role in ('student','admin')),
  plan text not null default 'free' check (plan in ('free','premium','college')),
  state jsonb not null default '{}', updated_at timestamptz default now()
);
alter table public.profiles enable row level security;

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, name, college)
  values (new.id, new.email, new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'college');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.my_admin_college() returns text language sql security definer stable set search_path = public as $$
  select college from profiles where id = auth.uid() and role = 'admin'
$$;

create policy "read own" on profiles for select using (auth.uid() = id);
create policy "admin reads own college students" on profiles for select
  using (role = 'student' and lower(college) = lower(public.my_admin_college()));
create policy "update own" on profiles for update using (auth.uid() = id);

-- users may change only name and state; role/plan/college stay server-controlled
revoke update on public.profiles from authenticated, anon;
grant update (name, state) on public.profiles to authenticated;
