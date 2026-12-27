-- ห้องเรียน: นักเรียนหนึ่งคนอยู่ได้หนึ่งห้อง เข้าห้องด้วยรหัส และมีแต่ครูที่ย้ายได้
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 60),
  code text not null unique check (code ~ '^[A-Z0-9]{6,12}$'),
  created_at timestamptz not null default now()
);
alter table public.rooms enable row level security;

alter table public.profiles add column room_id uuid references public.rooms (id) on delete set null;
create index profiles_room on public.profiles (room_id);

create function private.my_room() returns uuid
language sql stable security definer set search_path = '' as $$
  select room_id from public.profiles where id = (select auth.uid())
$$;
revoke all on function private.my_room() from public, anon;
grant execute on function private.my_room() to authenticated;

revoke all on public.rooms from anon, authenticated;
grant select, insert, update, delete on public.rooms to authenticated;
create policy "read own room or teacher" on public.rooms for select to authenticated
  using (id = (select private.my_room()) or (select private.is_teacher()));
create policy "teacher insert" on public.rooms for insert to authenticated with check ((select private.is_teacher()));
create policy "teacher update" on public.rooms for update to authenticated
  using ((select private.is_teacher())) with check ((select private.is_teacher()));
create policy "teacher delete" on public.rooms for delete to authenticated using ((select private.is_teacher()));

-- นักเรียนเข้าห้องได้เฉพาะตอนที่ยังไม่มีห้อง
create function public.join_room(room_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare target public.rooms;
begin
  select * into target from public.rooms where code = upper(regexp_replace(room_code, '\s', '', 'g'));
  if not found then raise exception 'bad_code' using errcode = 'P0001'; end if;
  update public.profiles set room_id = target.id
    where id = (select auth.uid()) and role = 'student' and room_id is null;
  if not found then raise exception 'has_room' using errcode = 'P0001'; end if;
  return target.name;
end $$;
revoke all on function public.join_room(text) from public, anon;
grant execute on function public.join_room(text) to authenticated;

create function public.move_student(student uuid, room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_teacher() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.profiles set room_id = room where id = student and role = 'student';
end $$;
revoke all on function public.move_student(uuid, uuid) from public, anon;
grant execute on function public.move_student(uuid, uuid) to authenticated;

-- ต้องมีห้องก่อนจึงจะเห็นโจทย์และส่งงานได้
alter policy "read published or teacher" on public.problems
  using ((published and (select private.my_room()) is not null) or (select private.is_teacher()));
alter policy "insert own" on public.submissions
  with check (user_id = (select auth.uid()) and ((select private.my_room()) is not null or (select private.is_teacher())));
