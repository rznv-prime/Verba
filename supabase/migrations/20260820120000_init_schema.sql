-- Verba — initial schema (see DESIGN.md §3 for the draft data model this mirrors).
create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- ── Roles & rooms ──────────────────────────────────────────────────────────

create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('teacher', 'student')),
  name text not null,
  subscription_tier text not null default 'free' check (subscription_tier in ('free', 'premium')),
  created_at timestamptz not null default now()
);

create table rooms (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references profiles (id) on delete cascade,
  name text not null,
  invite_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  created_at timestamptz not null default now()
);

create table room_members (
  room_id uuid not null references rooms (id) on delete cascade,
  student_id uuid not null references profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, student_id)
);

create table plans (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms (id) on delete cascade,
  title text not null,
  due_date date,
  created_at timestamptz not null default now()
);

-- ── Content (bootstrap-generated once, shared by every room) ───────────────

create table words (
  id uuid primary key default gen_random_uuid(),
  foreign_lang text not null,
  translation text not null,
  transcription text,
  etymology text,
  created_at timestamptz not null default now()
);

create table plan_words (
  plan_id uuid not null references plans (id) on delete cascade,
  word_id uuid not null references words (id) on delete cascade,
  primary key (plan_id, word_id)
);

create table word_content (
  word_id uuid primary key references words (id) on delete cascade,
  mnemonics text,
  tags text[] not null default '{}',
  region text,
  source text
);

create table confusable_groups (
  id uuid primary key default gen_random_uuid(),
  word_ids uuid[] not null
);

create table example_sentences (
  id uuid primary key default gen_random_uuid(),
  word_id uuid not null references words (id) on delete cascade,
  sentence text not null,
  blank_position int,
  source text,
  region text
);

create table synonym_sets (
  id uuid primary key default gen_random_uuid(),
  word_ids uuid[] not null,
  sentences text[] not null default '{}'
);

-- ── Per-user state ───────────────────────────────────────────────────────

create table user_words (
  user_id uuid not null references profiles (id) on delete cascade,
  word_id uuid not null references words (id) on delete cascade,
  ignored boolean not null default false,
  primary key (user_id, word_id)
);

create table progress (
  student_id uuid not null references profiles (id) on delete cascade,
  word_id uuid not null references words (id) on delete cascade,
  interval int not null default 0,
  ease_factor real not null default 2.5,
  next_review_at timestamptz not null default now(),
  correct_count int not null default 0,
  wrong_count int not null default 0,
  last_result text check (last_result in ('correct', 'wrong')),
  primary key (student_id, word_id)
);

create index progress_room_lookup on progress (student_id, next_review_at);

-- ── join_room RPC ────────────────────────────────────────────────────────
-- Called by the client instead of a direct INSERT into room_members (DESIGN.md §4):
-- validates the invite code server-side under the inserting user's own auth context.

create function join_room(p_invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room rooms%rowtype;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  select * into v_room from rooms where invite_code = p_invite_code;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;

  if exists (
    select 1 from room_members where room_id = v_room.id and student_id = v_uid
  ) then
    return jsonb_build_object('status', 'already_member', 'roomId', v_room.id);
  end if;

  insert into room_members (room_id, student_id) values (v_room.id, v_uid);

  return jsonb_build_object('status', 'ok', 'roomId', v_room.id, 'roomName', v_room.name);
end;
$$;

grant execute on function join_room(text) to authenticated;

-- ── Row Level Security ───────────────────────────────────────────────────

alter table profiles enable row level security;
alter table rooms enable row level security;
alter table room_members enable row level security;
alter table plans enable row level security;
alter table plan_words enable row level security;
alter table words enable row level security;
alter table word_content enable row level security;
alter table confusable_groups enable row level security;
alter table example_sentences enable row level security;
alter table synonym_sets enable row level security;
alter table user_words enable row level security;
alter table progress enable row level security;

-- profiles: everyone reads their own row, plus a teacher can read the profiles
-- of students in their rooms (needed to render member names/live stats).
create policy "own profile" on profiles for select using (id = auth.uid());
create policy "update own profile" on profiles for update using (id = auth.uid());
create policy "teacher reads own students' profiles" on profiles for select using (
  exists (
    select 1 from room_members rm
    join rooms r on r.id = rm.room_id
    where rm.student_id = profiles.id and r.teacher_id = auth.uid()
  )
);

-- rooms: teacher manages their own rooms; members can read the rooms they joined.
create policy "teacher manages own rooms" on rooms for all using (teacher_id = auth.uid());
create policy "member reads joined rooms" on rooms for select using (
  exists (select 1 from room_members rm where rm.room_id = rooms.id and rm.student_id = auth.uid())
);

-- room_members: teacher reads their rooms' rosters; a student reads their own
-- membership rows. No direct INSERT policy — joining goes through join_room().
create policy "teacher reads own room roster" on room_members for select using (
  exists (select 1 from rooms r where r.id = room_members.room_id and r.teacher_id = auth.uid())
);
create policy "student reads own membership" on room_members for select using (student_id = auth.uid());

-- plans / plan_words: teacher manages plans for their rooms; members can read them.
create policy "teacher manages own room plans" on plans for all using (
  exists (select 1 from rooms r where r.id = plans.room_id and r.teacher_id = auth.uid())
);
create policy "member reads room plans" on plans for select using (
  exists (select 1 from room_members rm where rm.room_id = plans.room_id and rm.student_id = auth.uid())
);
create policy "teacher manages own plan words" on plan_words for all using (
  exists (
    select 1 from plans p join rooms r on r.id = p.room_id
    where p.id = plan_words.plan_id and r.teacher_id = auth.uid()
  )
);
create policy "member reads plan words" on plan_words for select using (
  exists (
    select 1 from plans p join room_members rm on rm.room_id = p.room_id
    where p.id = plan_words.plan_id and rm.student_id = auth.uid()
  )
);

-- content tables: bootstrap content is readable by every authenticated user
-- (free tier included, see DESIGN.md §6); writes come only from Edge Functions
-- using the service role, which bypasses RLS, so no write policies here.
create policy "content readable by authenticated users" on words for select using (auth.role() = 'authenticated');
create policy "content readable by authenticated users" on word_content for select using (auth.role() = 'authenticated');
create policy "content readable by authenticated users" on confusable_groups for select using (auth.role() = 'authenticated');
create policy "content readable by authenticated users" on example_sentences for select using (auth.role() = 'authenticated');
create policy "content readable by authenticated users" on synonym_sets for select using (auth.role() = 'authenticated');

-- user_words: each user manages their own rows only.
create policy "user manages own word list" on user_words for all using (user_id = auth.uid());

-- progress: student manages their own progress; teacher reads their students'
-- progress for live stats (DESIGN.md §5), never writes it.
create policy "student manages own progress" on progress for all using (student_id = auth.uid());
create policy "teacher reads own students' progress" on progress for select using (
  exists (
    select 1 from room_members rm
    join rooms r on r.id = rm.room_id
    where rm.student_id = progress.student_id and r.teacher_id = auth.uid()
  )
);
