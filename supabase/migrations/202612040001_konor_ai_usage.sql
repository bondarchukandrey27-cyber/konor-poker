-- Prepared migration; apply manually after review. It is intentionally not run by this change.
create table if not exists public.konor_ai_usage (
  user_id bigint not null,
  usage_day date not null default (timezone('utc', now())::date),
  user_count integer not null default 0 check (user_count >= 0),
  global_count integer not null default 0 check (global_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_day)
);

alter table public.konor_ai_usage enable row level security;

create or replace function public.consume_konor_ai_quota(
  p_user_id bigint,
  p_user_limit integer default 20,
  p_global_limit integer default 1000
) returns table (allowed boolean, user_count integer, global_count integer)
language plpgsql security definer set search_path = public
as $$
declare
  v_day date := timezone('utc', now())::date;
  v_global integer;
  v_user integer;
begin
  insert into public.konor_ai_usage(user_id, usage_day, user_count, global_count)
  values (p_user_id, v_day, 1, 1)
  on conflict (user_id, usage_day) do update
    set user_count = public.konor_ai_usage.user_count + 1,
        global_count = public.konor_ai_usage.global_count + 1,
        updated_at = now();
  select k.user_count, k.global_count into v_user, v_global
    from public.konor_ai_usage k where k.user_id = p_user_id and k.usage_day = v_day;
  if v_user > p_user_limit or v_global > p_global_limit then
    update public.konor_ai_usage set user_count = greatest(user_count - 1, 0), global_count = greatest(global_count - 1, 0)
      where user_id = p_user_id and usage_day = v_day;
    return query select false, v_user - 1, v_global - 1;
  end if;
  return query select true, v_user, v_global;
end;
$$;

revoke all on function public.consume_konor_ai_quota(bigint, integer, integer) from public;
