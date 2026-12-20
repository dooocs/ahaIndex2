-- 西湖飞车 · 收紧成绩写入权限：关闭浏览器角色（anon / authenticated）对 race_scores 的直接 INSERT，
-- 改为仅由 Edge Function（meet-api/race，使用 service_role）在完成来源检查、昵称校验、人机验证（可选）后
-- 调用 public.race_submit_score(...) 写入；同时在数据库层补充单玩家 / 单 IP / 全局防刷限流。
-- 保留 anon / authenticated 对 race_leaderboard 和公开列的只读权限，不影响查看总榜与个人最佳。
-- 一次执行，可重复执行；依赖 001_race_scores.sql 与 002_reset_for_real_physics.sql。

begin;

alter table public.race_scores add column if not exists ip_hash text;

create index if not exists race_scores_ip_recent
  on public.race_scores (ip_hash, created_at desc)
  where ip_hash is not null;

create index if not exists race_scores_created_recent
  on public.race_scores (created_at desc);

-- 撤销浏览器直接写入权限，仅保留公开列只读（player_key 与 ip_hash 不可读）
drop policy if exists race_scores_insert on public.race_scores;
drop policy if exists race_scores_read on public.race_scores;
create policy race_scores_read on public.race_scores
  for select to anon, authenticated using (true);

revoke all on public.race_scores from public, anon, authenticated;
grant select (id, player_id, nickname, laps, lap_ms, total_ms, best_lap_ms, version, created_at)
  on public.race_scores to anon, authenticated;
grant select on public.race_leaderboard to anon, authenticated;

-- 仅允许 service_role 调用的成绩提交入口（SECURITY INVOKER，兼容阿里云镜像限制）
create or replace function public.race_submit_score(
  p_player_key text,
  p_nickname text,
  p_lap_ms integer[],
  p_total_ms integer,
  p_best_lap_ms integer,
  p_version text default '2',
  p_ip_hash text default null
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_nick text;
  v_player_id text;
  v_best record;
begin
  if p_player_key is null or char_length(p_player_key) not between 32 and 128 then
    raise exception 'race: bad player key' using errcode = '22023';
  end if;

  if p_nickname is null then
    raise exception 'race: bad nickname' using errcode = '22023';
  end if;
  v_nick := btrim(p_nickname);
  if char_length(v_nick) not between 1 and 12 then
    raise exception 'race: bad nickname' using errcode = '22023';
  end if;

  if p_lap_ms is null or array_length(p_lap_ms, 1) <> 2 or p_version is distinct from '2' then
    raise exception 'race: bad score' using errcode = '22023';
  end if;

  if p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'race: bad ip hash' using errcode = '22023';
  end if;

  v_player_id := encode(pg_catalog.sha256(pg_catalog.convert_to(p_player_key, 'UTF8')), 'hex');

  -- 串行化写入判定，避免并发绕过单玩家 / 单 IP / 全局限流
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('race:submit', 0));

  if exists (
    select 1 from public.race_scores r
    where r.player_id = v_player_id and r.created_at > now() - interval '100 seconds'
  ) then
    raise exception 'race: too many submissions' using errcode = '54000';
  end if;

  if p_ip_hash is not null then
    if (select count(*) from public.race_scores r where r.ip_hash = p_ip_hash and r.created_at > now() - interval '10 minutes') >= 3
       or (select count(*) from public.race_scores r where r.ip_hash = p_ip_hash and r.created_at > now() - interval '1 hour') >= 10 then
      raise exception 'race: ip rate limited' using errcode = '54000';
    end if;
  end if;

  if (select count(*) from public.race_scores r where r.created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'race: global rate limited' using errcode = '54000';
  end if;

  insert into public.race_scores (player_key, nickname, laps, lap_ms, total_ms, best_lap_ms, version, ip_hash)
  values (p_player_key, v_nick, 2, p_lap_ms, p_total_ms, p_best_lap_ms, p_version, p_ip_hash);

  select rank, nickname, total_ms, best_lap_ms, created_at
    into v_best
    from public.race_leaderboard
   where player_id = v_player_id;

  return jsonb_build_object(
    'best', case when v_best.rank is null then null else jsonb_build_object(
      'rank', v_best.rank,
      'nickname', v_best.nickname,
      'total_ms', v_best.total_ms,
      'best_lap_ms', v_best.best_lap_ms,
      'created_at', v_best.created_at
    ) end
  );
end;
$$;

revoke all on function public.race_submit_score(text, text, integer[], integer, integer, text, text) from public, anon, authenticated;
grant execute on function public.race_submit_score(text, text, integer[], integer, integer, text, text) to service_role;

notify pgrst, 'reload schema';

commit;
