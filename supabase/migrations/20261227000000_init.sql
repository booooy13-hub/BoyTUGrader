-- BoyTUGrader: บัญชี โจทย์ และคะแนน
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 100),
  email text not null default '',
  role text not null default 'student' check (role in ('student', 'teacher')),
  created_at timestamptz not null default now()
);

create table public.problems (
  id text primary key default gen_random_uuid()::text check (length(id) between 1 and 60),
  position integer not null default 0,
  title text not null check (length(title) between 1 and 150),
  body text not null default '' check (length(body) <= 20000),
  input text not null default '' check (length(input) <= 5000),
  output text not null default '' check (length(output) <= 5000),
  samples jsonb not null default '[]' check (jsonb_typeof(samples) = 'array'),
  tests jsonb not null default '[]' check (jsonb_typeof(tests) = 'array'),
  time_python real not null default 4 check (time_python between 0.5 and 30),
  time_c real not null default 2 check (time_c between 0.5 and 30),
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  check (pg_column_size(samples) + pg_column_size(tests) <= 2000000)
);

create table public.submissions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  problem_id text not null references public.problems (id) on delete cascade,
  lang text not null check (lang in ('python', 'c')),
  code text not null check (length(code) <= 100000),
  passed integer not null check (passed >= 0),
  total integer not null check (total > 0),
  score integer not null check (score between 0 and 100),
  submitted_at timestamptz not null default now(),
  received_at timestamptz not null default now(),
  check (passed <= total)
);
create index submissions_best on public.submissions (user_id, problem_id, score desc, submitted_at);
create index submissions_problem on public.submissions (problem_id);

-- security definer เพื่อไม่ให้ policy ของ profiles เรียกตัวเองวน
create function private.is_teacher() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'teacher')
$$;
revoke all on function private.is_teacher() from public, anon;
grant execute on function private.is_teacher() to authenticated;

-- สร้างโปรไฟล์เมื่อล็อกอินครั้งแรก ทุกคนเริ่มเป็นนักเรียนเสมอ
create function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email) values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 100),
    coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;
revoke all on function private.new_user() from public, anon, authenticated;
create trigger boytugrader_new_user after insert on auth.users for each row execute function private.new_user();

-- คะแนนดีที่สุดของแต่ละคนในแต่ละข้อ สิทธิ์อ่านเป็นไปตามตาราง submissions
create view public.best_scores with (security_invoker = true) as
select distinct on (user_id, problem_id) user_id, problem_id, score, lang, submitted_at,
  count(*) over (partition by user_id, problem_id) as attempts
from public.submissions order by user_id, problem_id, score desc, submitted_at;

create function public.delete_student(student uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_teacher() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from auth.users u using public.profiles p where u.id = student and p.id = u.id and p.role = 'student';
end $$;
revoke all on function public.delete_student(uuid) from public, anon;
grant execute on function public.delete_student(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.problems enable row level security;
alter table public.submissions enable row level security;

revoke all on public.profiles, public.problems, public.submissions, public.best_scores from anon, authenticated;
grant select on public.profiles, public.best_scores to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.problems to authenticated;
grant select on public.submissions to authenticated;
grant insert (id, problem_id, lang, code, passed, total, score, submitted_at) on public.submissions to authenticated;

create policy "read own or teacher" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_teacher()));
create policy "update own name" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "read published or teacher" on public.problems for select to authenticated
  using (published or (select private.is_teacher()));
create policy "teacher insert" on public.problems for insert to authenticated with check ((select private.is_teacher()));
create policy "teacher update" on public.problems for update to authenticated
  using ((select private.is_teacher())) with check ((select private.is_teacher()));
create policy "teacher delete" on public.problems for delete to authenticated using ((select private.is_teacher()));

create policy "read own or teacher" on public.submissions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_teacher()));
create policy "insert own" on public.submissions for insert to authenticated
  with check (user_id = (select auth.uid()));
