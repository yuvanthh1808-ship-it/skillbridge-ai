-- Run after schema.sql: billing, usage limits, internships
alter table public.profiles add column stripe_customer_id text;

create table public.ai_usage (user_id uuid references auth.users on delete cascade, month text, kind text, count int not null default 0, primary key (user_id, month, kind));
alter table public.ai_usage enable row level security;
create policy "read own usage" on public.ai_usage for select using (auth.uid() = user_id);

create function public.bump_usage(p_user uuid, p_kind text, p_limit int) returns boolean language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into ai_usage (user_id, month, kind, count) values (p_user, to_char(now(), 'YYYY-MM'), p_kind, 1)
  on conflict (user_id, month, kind) do update set count = ai_usage.count + 1 where ai_usage.count < p_limit
  returning count into c;
  return c is not null;
end $$;
revoke execute on function public.bump_usage from public, anon, authenticated;

create function public.my_college() returns text language sql security definer stable set search_path = public as $$
  select college from profiles where id = auth.uid()
$$;

create table public.internships (
  id uuid primary key default gen_random_uuid(), title text not null, company text not null, location text, role text,
  skills text[] default '{}', pay text, eligibility text, description text, url text check (url ~ '^https://'),
  college text, created_by uuid references auth.users, active boolean default true, created_at timestamptz default now()
);
alter table public.internships enable row level security;
create policy "read visible" on internships for select using (active and (college is null or lower(college) = lower(public.my_college())));
create policy "admin insert" on internships for insert with check (public.my_admin_college() is not null and created_by = auth.uid() and lower(college) = lower(public.my_admin_college()));
create policy "admin update own" on internships for update using (created_by = auth.uid() and public.my_admin_college() is not null);

insert into public.internships (title, company, location, role, skills, pay, eligibility, description, url) values
('Data Science Intern','Northwind Analytics','Remote','Data Analyst','{Python,SQL,Statistics}','₹25k/mo','3rd year+ any engineering branch, CGPA 7+','Clean datasets, build dashboards and support A/B tests.','https://www.linkedin.com/jobs/search/?keywords=Data%20Science%20Intern'),
('ML Research Intern','NeuralForge Labs','Bengaluru','Machine Learning Engineer','{Python,PyTorch,"Linear Algebra"}','₹40k/mo','AI/ML or CS students, strong math','Train and evaluate vision models with senior researchers.','https://www.linkedin.com/jobs/search/?keywords=ML%20Intern'),
('Frontend Intern','PixelCraft','Remote','Web Developer','{HTML,CSS,JavaScript,React}','₹20k/mo','Any branch, portfolio required','Build responsive UI components for a SaaS product.','https://www.linkedin.com/jobs/search/?keywords=Frontend%20Intern'),
('Backend Intern','CloudNest','Hyderabad','Software Engineer','{Python,SQL,Git,"REST APIs"}','₹30k/mo','CS/IT, 2nd year+','Design APIs and write tested services.','https://www.linkedin.com/jobs/search/?keywords=Backend%20Intern'),
('Bio-Data Intern','GenomeWorks','Pune','Bioinformatics Analyst','{Python,R,Genomics}','₹22k/mo','Biology/Biotech/CS students','Analyse sequencing data and automate pipelines.','https://www.linkedin.com/jobs/search/?keywords=Bioinformatics%20Intern'),
('Embedded C Intern','SiliconBay','Chennai','Software Engineer','{C,"Data Structures",Git}','₹18k/mo','ECE/CSE/AI, 1st-2nd year welcome','Write firmware modules in C for IoT devices.','https://www.linkedin.com/jobs/search/?keywords=Embedded%20C%20Intern'),
('BI Analyst Intern','Finlytics','Mumbai','Data Analyst','{SQL,Excel,"Power BI"}','₹24k/mo','Any final-year stream','Build KPI dashboards for finance teams.','https://www.linkedin.com/jobs/search/?keywords=BI%20Analyst%20Intern'),
('AI Product Intern','PromptLoop','Remote','Machine Learning Engineer','{Python,TensorFlow,Git}','₹28k/mo','AI/ML interest, prompt engineering a plus','Prototype LLM features and evaluate quality.','https://www.linkedin.com/jobs/search/?keywords=AI%20Intern');
