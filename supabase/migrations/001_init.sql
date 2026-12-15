create table profiles(
 id uuid primary key references auth.users on delete cascade,
 email text, display_name text,
 timezone text not null default 'UTC',
 daily_target numeric not null default 4 check(daily_target between 1 and 24),
 study_min int not null default 60 check(study_min between 1 and 240),
 break_min int not null default 5 check(break_min between 1 and 60),
 theme text not null default 'dark' check(theme in('dark','light')),
 sound boolean not null default true,
 reports_enabled boolean not null default true,
 created_at timestamptz not null default now());
create table timer_state(
 user_id uuid primary key references auth.users on delete cascade,
 mode text not null default 'study', status text not null default 'idle',
 ends_at timestamptz, remaining_ms int);
create table study_sessions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users on delete cascade,
 kind text not null check(kind in('pomodoro','partial','manual')),
 started_at timestamptz not null, ended_at timestamptz not null,
 seconds int not null check(seconds>0), local_date date not null,
 unique(user_id,started_at));
create index on study_sessions(user_id,local_date);
create table report_log(user_id uuid references auth.users on delete cascade, report_date date, sent_at timestamptz default now(), primary key(user_id,report_date));
alter table profiles enable row level security;
alter table timer_state enable row level security;
alter table study_sessions enable row level security;
alter table report_log enable row level security; -- no policies: service role only
create policy p_sel on profiles for select using(id=auth.uid());
create policy p_upd on profiles for update using(id=auth.uid()) with check(id=auth.uid());
create policy t_all on timer_state for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy s_sel on study_sessions for select using(user_id=auth.uid());
create policy s_ins on study_sessions for insert with check(user_id=auth.uid());
create policy s_del on study_sessions for delete using(user_id=auth.uid());
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,email,display_name) values(new.id,new.email,split_part(new.email,'@',1));
insert into timer_state(user_id) values(new.id); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
