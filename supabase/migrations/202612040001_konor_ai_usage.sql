-- Atomic daily quota for KONOR AI. Apply only after a database backup.
create table if not exists public.konor_ai_usage (
  user_id bigint not null,
  usage_day date not null default (timezone('utc', now())::date),
  user_count integer not null default 0 check (user_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_day)
);
create table if not exists public.konor_ai_global_usage (
  usage_day date primary key default (timezone('utc', now())::date),
  global_count integer not null default 0 check (global_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.konor_ai_usage enable row level security;
alter table public.konor_ai_global_usage enable row level security;

create or replace function public.consume_konor_ai_quota(
  p_user_id bigint, p_user_limit integer default 20, p_global_limit integer default 1000
) returns table (allowed boolean, user_count integer, global_count integer)
language plpgsql security definer set search_path = public
as $$
declare v_day date := timezone('utc', now())::date; v_user integer; v_global integer;
begin
  if p_user_id is null or p_user_limit < 1 or p_global_limit < 1 then
    return query select false, 0, 0; return;
  end if;
  -- One lock per UTC day makes check-and-increment atomic across instances.
  perform pg_advisory_xact_lock(hashtext('konor-ai-quota:' || v_day::text));
  insert into public.konor_ai_usage(user_id, usage_day, user_count, updated_at)
    values (p_user_id, v_day, 1, now()) on conflict (user_id, usage_day) do update
      set user_count = public.konor_ai_usage.user_count + 1, updated_at = now();
  insert into public.konor_ai_global_usage(usage_day, global_count, updated_at)
    values (v_day, 1, now()) on conflict (usage_day) do update
      set global_count = public.konor_ai_global_usage.global_count + 1, updated_at = now();
  select u.user_count into v_user from public.konor_ai_usage u where u.user_id = p_user_id and u.usage_day = v_day;
  select g.global_count into v_global from public.konor_ai_global_usage g where g.usage_day = v_day;
  if v_user > p_user_limit or v_global > p_global_limit then
    update public.konor_ai_usage as ku set user_count = greatest(ku.user_count - 1, 0), updated_at = now() where ku.user_id = p_user_id and ku.usage_day = v_day;
    update public.konor_ai_global_usage as kg set global_count = greatest(kg.global_count - 1, 0), updated_at = now() where kg.usage_day = v_day;
    return query select false, v_user - 1, v_global - 1;
  end if;
  return query select true, v_user, v_global;
end; $$;
revoke all on function public.consume_konor_ai_quota(bigint, integer, integer) from public;
