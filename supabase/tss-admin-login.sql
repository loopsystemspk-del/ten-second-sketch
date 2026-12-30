-- Atomic admin login throttling for the tss schema only.
create or replace function tss.begin_admin_login(p_ip text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  now_ts timestamptz := clock_timestamp();
  now_ms double precision := extract(epoch from clock_timestamp()) * 1000;
  g jsonb;
  failures jsonb;
  locked double precision;
  ip tss.rate_limits%rowtype;
  ticket text := gen_random_uuid()::text;
begin
  perform pg_advisory_xact_lock(hashtext('tss_admin_login'));

  insert into tss.config(key, value)
  values ('admin_login_guard', '{"failures":[],"locked_until":null}'::jsonb)
  on conflict (key) do nothing;

  select value into g from tss.config where key = 'admin_login_guard' for update;
  locked := nullif(g->>'locked_until', '')::double precision;

  if locked is not null then
    if now_ms < locked then
      return jsonb_build_object('allowed', false, 'reason', 'global');
    end if;
    g := '{"failures":[],"locked_until":null}'::jsonb;
  end if;

  select coalesce(jsonb_agg(f), '[]'::jsonb) into failures
  from jsonb_array_elements(coalesce(g->'failures', '[]'::jsonb)) f
  where (f->>'t')::double precision > now_ms - 3600000;

  if jsonb_array_length(failures) >= 20 then
    -- Pending in-flight attempts reached the cap; reject without granting more guesses.
    return jsonb_build_object('allowed', false, 'reason', 'global');
  end if;

  select * into ip from tss.rate_limits where bucket = p_ip;
  if not found or ip.window_start <= now_ts - interval '15 minutes' then
    insert into tss.rate_limits(bucket, count, window_start)
    values (p_ip, 1, now_ts)
    on conflict (bucket) do update set count = 1, window_start = excluded.window_start;
  else
    if ip.count >= 5 then
      return jsonb_build_object('allowed', false, 'reason', 'ip');
    end if;
    update tss.rate_limits set count = count + 1 where bucket = p_ip;
  end if;

  -- Reserve every attempt as a potential failure until it is verified.
  failures := failures || jsonb_build_array(jsonb_build_object('id', ticket, 't', now_ms));
  update tss.config
     set value = jsonb_build_object('failures', failures, 'locked_until', null),
         updated_at = now_ts
   where key = 'admin_login_guard';

  return jsonb_build_object('allowed', true, 'ticket', ticket);
end;
$$;

create or replace function tss.finish_admin_login(p_ip text, p_ticket text, p_success boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  now_ts timestamptz := clock_timestamp();
  now_ms double precision := extract(epoch from clock_timestamp()) * 1000;
  g jsonb;
  failures jsonb;
  locked double precision;
begin
  perform pg_advisory_xact_lock(hashtext('tss_admin_login'));

  select value into g from tss.config where key = 'admin_login_guard' for update;
  if g is null then
    raise exception 'login guard missing';
  end if;

  locked := nullif(g->>'locked_until', '')::double precision;
  failures := coalesce(g->'failures', '[]'::jsonb);

  if p_success then
    select coalesce(jsonb_agg(f), '[]'::jsonb) into failures
    from jsonb_array_elements(failures) f
    where f->>'id' <> p_ticket;
    delete from tss.rate_limits where bucket = p_ip;
  else
    if locked is null then
      select coalesce(jsonb_agg(f), '[]'::jsonb) into failures
      from jsonb_array_elements(failures) f
      where (f->>'t')::double precision > now_ms - 3600000;
      if jsonb_array_length(failures) >= 20 then
        locked := now_ms + 3600000;
      end if;
    end if;
  end if;

  update tss.config
     set value = jsonb_build_object('failures', failures, 'locked_until', locked),
         updated_at = now_ts
   where key = 'admin_login_guard';

  return jsonb_build_object('locked', locked is not null);
end;
$$;

revoke all on function tss.begin_admin_login(text) from public, anon, authenticated;
revoke all on function tss.finish_admin_login(text, text, boolean) from public, anon, authenticated;
grant execute on function tss.begin_admin_login(text) to service_role;
grant execute on function tss.finish_admin_login(text, text, boolean) to service_role;
notify pgrst, 'reload schema';
